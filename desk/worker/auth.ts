import { Trouble } from './compose.ts'
import type { Env } from './index.ts'

/* Signing in: a code goes to one address, the one in the OWNER_EMAIL secret. Nobody types an
   address, so nobody can send a code anywhere else. The code only works in the browser that
   asked for it, for ten minutes, for five tries. The database never holds a usable code or
   session, only hashes salted with random ids that live in the browser's cookie. */

const MINUTE = 60_000, DAY = 86_400_000
const CODE_LASTS = 10 * MINUTE, SESSION_LASTS = 30 * DAY
const SESSION = '__Host-desk', TRY = '__Host-desk-try'

const hex = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as Uint8Array).toString('hex')
export const sha256 = async (data: string | ArrayBuffer) => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? new TextEncoder().encode(data) : data))
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)))
const cookie = (name: string, value: string, ms: number) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${Math.floor(ms / 1000)}`
const readCookie = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? ''

/** Eight even digits: no modulo lean towards the low numbers. */
function newCode() {
  const n = new Uint32Array(1)
  do crypto.getRandomValues(n); while (n[0] >= 4_200_000_000)
  return String(n[0] % 100_000_000).padStart(8, '0')
}

export async function sendCode(req: Request, env: Env) {
  if (!env.OWNER_EMAIL) throw new Trouble('The desk doesn’t know where to send codes yet. Set the OWNER_EMAIL secret (desk/README.md).', 500)
  const now = Date.now(), ip = await sha256(req.headers.get('cf-connecting-ip') ?? 'local')
  const seen = await env.DB.prepare('SELECT count(*) AS everyone, coalesce(sum(ip = ?1 AND created_at > ?2), 0) AS you, coalesce(max(CASE WHEN ip = ?1 THEN created_at END), 0) AS last FROM attempts WHERE created_at > ?3')
    .bind(ip, now - 60 * MINUTE, now - DAY).first<{ everyone: number; you: number; last: number }>()
  if (now - seen!.last < 30_000) throw new Trouble('A code is already on its way. Give it half a minute.', 429)
  if (seen!.you >= 6 || seen!.everyone >= 40) throw new Trouble('Too many codes asked for. Try again in an hour.', 429)

  const attempt = random(), code = newCode(), pretty = `${code.slice(0, 4)} ${code.slice(4)}`
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE created_at < ?').bind(now - DAY),
    env.DB.prepare('INSERT INTO attempts (id_hash, code_hash, ip, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind(await sha256(attempt), await sha256(`${attempt}:${code}`), ip, now, now + CODE_LASTS),
  ])
  try {
    await env.EMAIL.send({
      to: env.OWNER_EMAIL, from: { email: env.FROM_EMAIL, name: 'your desk' }, subject: `${pretty} opens your desk`,
      text: `${pretty}\n\nType this where you asked for it. It works for ten minutes, only in that browser.\n\nIf you didn't ask for a code, someone found the desk's address. They can't get in without this, so just ignore it.\n`,
      html: `<div style="font-family:Georgia,serif;font-size:17px;line-height:1.5;color:#1f1b18"><p style="font:700 34px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.06em;background:#f4cf57;display:inline-block;padding:14px 22px;margin:0 0 14px">${pretty}</p><p>Type this where you asked for it. It works for ten minutes, only in that browser.</p><p style="color:#6b625a">If you didn’t ask for a code, someone found the desk’s address. They can’t get in without this, so just ignore it.</p></div>`,
    })
  } catch (e) {
    console.error('login email failed', (e as { code?: string }).code, (e as Error).message)
    await env.DB.prepare('DELETE FROM attempts WHERE id_hash = ?').bind(await sha256(attempt)).run()
    throw new Trouble('The code couldn’t be emailed. Is the address verified in Cloudflare? (desk/README.md)', 502)
  }
  return cookie(TRY, attempt, CODE_LASTS)
}

export async function checkCode(req: Request, env: Env, typed: unknown) {
  const attempt = readCookie(req, TRY), code = String(typed ?? '').replace(/\D/g, ''), now = Date.now()
  const stale = new Trouble('That code has run out. Ask for a new one.', 401)
  if (!/^[a-f0-9]{64}$/.test(attempt)) throw stale
  if (code.length !== 8) throw new Trouble('The code is eight digits.', 400)
  // counting the try and reading the answer is one step, so guesses can't race each other
  const id = await sha256(attempt)
  const row = await env.DB.prepare('UPDATE attempts SET tries = tries + 1 WHERE id_hash = ? AND tries < 5 AND expires_at > ? RETURNING code_hash, tries').bind(id, now).first<{ code_hash: string; tries: number }>()
  if (!row) throw stale
  if (row.code_hash !== await sha256(`${attempt}:${code}`)) throw new Trouble(row.tries < 5 ? `Not that one. ${5 - row.tries} ${row.tries === 4 ? 'try' : 'tries'} left.` : 'Not that one, and that was the last try. Ask for a new code.', 401)
  const token = random()
  await env.DB.batch([
    env.DB.prepare('UPDATE attempts SET tries = 9 WHERE id_hash = ?').bind(id), // each code opens the door once
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), now, now + SESSION_LASTS),
  ])
  return [cookie(SESSION, token, SESSION_LASTS), cookie(TRY, '', 0)]
}

export async function signedIn(req: Request, env: Env) {
  const token = readCookie(req, SESSION)
  if (!/^[a-f0-9]{64}$/.test(token)) return false
  return !!await env.DB.prepare('SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?').bind(await sha256(token), Date.now()).first()
}

/** Signs out every browser, in case one of them was borrowed. */
export async function signOut(env: Env) {
  await env.DB.prepare('DELETE FROM sessions').run()
  return cookie(SESSION, '', 0)
}
