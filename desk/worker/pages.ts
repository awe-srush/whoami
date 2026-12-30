import { Trouble } from './compose.ts'
import { sha256 } from './auth.ts'
import { SHELVES, readDoc, slugify } from '../shared/types.ts'
import type { DocNode, ServerPage } from '../shared/types.ts'
import type { Env } from './index.ts'

const FIELDS = 'id, rev, title, text, shelf, blurb, slug, date, created_at AS createdAt, updated_at AS updatedAt, trashed_at AS trashedAt, published_at AS publishedAt, published_rev AS publishedRev, published_slug AS publishedSlug'
const DAY = 86_400_000
type Row = Omit<ServerPage, 'doc'> & { doc?: string | null }

export async function listPages(env: Env) {
  await env.DB.prepare('DELETE FROM pages WHERE trashed_at < ? AND published_slug IS NULL').bind(Date.now() - 30 * DAY).run()
  const { results } = await env.DB.prepare(`SELECT ${FIELDS.replace('text,', 'substr(text, 1, 400) AS text,')} FROM pages ORDER BY updated_at DESC`).all<Row>()
  return results
}

export async function getPage(env: Env, id: string): Promise<ServerPage> {
  const row = await env.DB.prepare(`SELECT ${FIELDS}, doc FROM pages WHERE id = ?`).bind(id).first<Row>()
  if (!row) throw new Trouble('That page isn’t here.', 404)
  return { ...row, doc: row.doc ? JSON.parse(row.doc) as DocNode : null }
}

/** Save. `base` is the version the browser started from: if the page has moved on since, nothing is overwritten. */
export async function savePage(env: Env, id: string, body: Record<string, unknown>) {
  const str = (k: string, max: number) => { const v = body[k]; if (typeof v !== 'string' || v.length > max) throw new Trouble(`Bad ${k}.`); return v }
  const base = Number(body.base), title = str('title', 300), blurb = str('blurb', 300), date = str('date', 10), shelf = str('shelf', 20)
  if (!Number.isInteger(base) || base < 0) throw new Trouble('Bad base.')
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)) throw new Trouble('Bad date.')
  if (shelf && !SHELVES.some((s) => s.id === shelf)) throw new Trouble('Bad shelf.')
  const slug = slugify(str('slug', 100)), doc = body.doc as DocNode | null
  if (doc !== null && (typeof doc !== 'object' || doc.type !== 'doc')) throw new Trouble('Bad page.')
  const json = doc && JSON.stringify(doc)
  if (json && json.length > 900_000) throw new Trouble('This page is too long to save. Split it in two?', 413)
  const { text } = readDoc(doc), now = Date.now()
  const saved = base === 0
    ? await env.DB.prepare('INSERT INTO pages (id, rev, title, doc, text, shelf, blurb, slug, date, created_at, updated_at) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING rev')
      .bind(id, title, json, text, shelf, blurb, slug, date, now, now).first<{ rev: number }>()
    : await env.DB.prepare('UPDATE pages SET rev = rev + 1, title = ?, doc = ?, text = ?, shelf = ?, blurb = ?, slug = ?, date = ?, updated_at = ? WHERE id = ? AND rev = ? RETURNING rev')
      .bind(title, json, text, shelf, blurb, slug, date, now, id, base).first<{ rev: number }>()
  if (saved) return Response.json({ rev: saved.rev, updatedAt: now })
  return Response.json({ error: 'This page changed in another window.', page: await getPage(env, id) }, { status: 409 })
}

export async function trash(env: Env, id: string, away: boolean) {
  const r = await env.DB.prepare('UPDATE pages SET trashed_at = ? WHERE id = ? AND (?1 IS NULL OR published_slug IS NULL) RETURNING id').bind(away ? Date.now() : null, id).first()
  if (!r) throw new Trouble('This page is on the website. Take it down from there first.', 409)
}

/** The first bytes say what a file really is, whatever its name claims. Also reads its size in pixels. */
export function sniff(b: Uint8Array): { type: string; ext: string; width: number; height: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), tag = (at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n))
  if (b.length < 30) return null
  if (v.getUint32(0) === 0x89504e47 && tag(12, 4) === 'IHDR') return { type: 'image/png', ext: 'png', width: v.getUint32(16), height: v.getUint32(20) }
  if (tag(0, 6) === 'GIF89a' || tag(0, 6) === 'GIF87a') return { type: 'image/gif', ext: 'gif', width: v.getUint16(6, true), height: v.getUint16(8, true) }
  if (tag(0, 4) === 'RIFF' && tag(8, 4) === 'WEBP') {
    const kind = tag(12, 4), u24 = (at: number) => v.getUint16(at, true) | (b[at + 2] << 16)
    if (kind === 'VP8X') return { type: 'image/webp', ext: 'webp', width: u24(24) + 1, height: u24(27) + 1 }
    if (kind === 'VP8 ') return { type: 'image/webp', ext: 'webp', width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff }
    if (kind === 'VP8L') { const n = v.getUint32(21, true); return { type: 'image/webp', ext: 'webp', width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 } }
  }
  if (v.getUint16(0) === 0xffd8) {
    for (let at = 2; at + 9 < b.length && b[at] === 0xff;) {
      const m = b[at + 1]
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: 'image/jpeg', ext: 'jpg', width: v.getUint16(at + 7), height: v.getUint16(at + 5) }
      at += 2 + v.getUint16(at + 2)
    }
  }
  return null
}

export async function keepImage(req: Request, env: Env) {
  const bytes = await req.arrayBuffer()
  if (bytes.byteLength > 1_900_000) throw new Trouble('That picture is too big (2 MB at most).', 413)
  const is = sniff(new Uint8Array(bytes))
  if (!is || !is.width || !is.height) throw new Trouble('That isn’t a picture the desk can use (JPG, PNG, WebP or GIF).', 415)
  const id = `${(await sha256(bytes)).slice(0, 24)}.${is.ext}`
  await env.PICTURES.put(id, bytes)
  await env.DB.prepare('INSERT INTO images (id, type, width, height, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING').bind(id, is.type, is.width, is.height, Date.now()).run()
  return { src: `/api/images/${id}` }
}

export const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }

export async function getImage(env: Env, id: string) {
  const bytes = await env.PICTURES.get(id, 'arrayBuffer')
  if (!bytes) throw new Trouble('That picture isn’t here.', 404)
  return { bytes, type: TYPES[id.split('.')[1]] }
}

/** Pictures no page uses any more. */
export async function sweepImages(env: Env) {
  const { results } = await env.DB.prepare('DELETE FROM images WHERE id IN (SELECT id FROM images WHERE created_at < ? AND NOT EXISTS (SELECT 1 FROM pages WHERE instr(pages.doc, images.id) > 0) LIMIT 20) RETURNING id').bind(Date.now() - 7 * DAY).all<{ id: string }>()
  await Promise.all(results.map((r) => env.PICTURES.delete(r.id)))
}
