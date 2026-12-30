import type { D1Database, ExecutionContext, Fetcher, KVNamespace, SendEmail } from '@cloudflare/workers-types'
import { checkCode, sendCode, signOut, signedIn } from './auth.ts'
import { Trouble, postsOn } from './compose.ts'
import { getImage, getPage, keepImage, listPages, savePage, sweepImages, trash } from './pages.ts'
import { preview, publish, sendImage, unpublish } from './publish.ts'

export interface Env {
  DB: D1Database; PICTURES: KVNamespace; ASSETS: Fetcher; EMAIL: SendEmail
  SITE_URL: string; FROM_EMAIL: string; GITHUB_REPO: string; GITHUB_BRANCH: string; GITHUB_API: string
  OWNER_EMAIL?: string; GITHUB_TOKEN?: string
}

const ok = (body: unknown = { ok: true }, cookies: string[] = []) => {
  const r = Response.json(body, { headers: { 'cache-control': 'no-store' } })
  cookies.forEach((c) => r.headers.append('set-cookie', c))
  return r
}
const read = async (req: Request) => { try { const b = await req.json(); if (b && typeof b === 'object') return b as Record<string, unknown> } catch { /* below */ } throw new Trouble('Bad request.') }

async function answer(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url), path = url.pathname, m = req.method
  // anything that changes something must come from the desk itself, not from another site
  if (m !== 'GET' && req.headers.get('origin') !== url.origin) throw new Trouble('Not from here.', 403)

  if (path === '/api/login/send' && m === 'POST') return ok(undefined, [await sendCode(req, env)])
  if (path === '/api/login/verify' && m === 'POST') {
    const cookies = await checkCode(req, env, (await read(req)).code)
    ctx.waitUntil(sweepImages(env))
    return ok(undefined, cookies)
  }

  // ---------- from here on, only her ----------
  if (!await signedIn(req, env)) throw new Trouble('Sign in first.', 401)
  if (path === '/api/logout' && m === 'POST') return ok(undefined, [await signOut(env)])
  if (path === '/api/pages' && m === 'GET') return ok(await listPages(env))
  if (path === '/api/images' && m === 'POST') return ok(await keepImage(req, env))
  if (path === '/api/posts' && m === 'GET') { const r = await fetch(`${env.SITE_URL}/blog`); return ok(r.ok ? postsOn(await r.text()) : []) }

  const image = /^\/api\/images\/([a-f0-9]{24}\.(?:png|jpg|gif|webp))(\/send)?$/.exec(path)
  if (image && image[2] && m === 'POST') return ok(await sendImage(env, image[1]))
  if (image && !image[2] && m === 'GET') {
    const { bytes, type } = await getImage(env, image[1])
    return new Response(bytes, { headers: { 'content-type': type, 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } })
  }
  const shown = /^\/preview\/([a-z0-9]{8,40})$/.exec(path)
  if (shown && m === 'GET') return preview(env, shown[1], url.origin + path)

  const page = /^\/api\/pages\/([a-z0-9]{8,40})(?:\/(restore|publish|unpublish))?$/.exec(path)
  if (page) {
    const [, id, act] = page
    if (!act && m === 'GET') return ok(await getPage(env, id))
    if (!act && m === 'PUT') return savePage(env, id, await read(req))
    if (!act && m === 'DELETE') { await trash(env, id, true); return ok() }
    if (act === 'restore' && m === 'POST') { await trash(env, id, false); return ok() }
    if (act === 'publish' && m === 'POST') return ok(await publish(env, id, await read(req)))
    if (act === 'unpublish' && m === 'POST') return ok(await unpublish(env, id))
  }
  throw new Trouble('Nothing here.', 404)
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try { return await answer(req, env, ctx) } catch (e) {
      if (e instanceof Trouble) return Response.json({ error: e.message }, { status: e.status, headers: { 'cache-control': 'no-store' } })
      console.error(e)
      return Response.json({ error: 'Something broke on the desk’s side.' }, { status: 500 })
    }
  },
}
