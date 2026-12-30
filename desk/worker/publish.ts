import { GitHub } from './github.ts'
import { Trouble, addBook, composePost, madeFrom, numberFor, postsOn, removeBook } from './compose.ts'
import type { Entry } from './compose.ts'
import { esc, render } from './render.ts'
import type { Picture } from './render.ts'
import { getImage, getPage } from './pages.ts'
import { readDoc, slugify } from '../shared/types.ts'
import type { ServerPage } from '../shared/types.ts'
import type { Env } from './index.ts'

async function sizes(env: Env, ids: string[]) {
  const out = new Map<string, { width: number; height: number }>()
  for (let i = 0; i < ids.length; i += 90) {
    const some = ids.slice(i, i + 90)
    const { results } = await env.DB.prepare(`SELECT id, width, height FROM images WHERE id IN (${some.map(() => '?').join()})`).bind(...some).all<{ id: string; width: number; height: number }>()
    results.forEach((r) => out.set(r.id, r))
  }
  return out
}

function ready(page: ServerPage) {
  const title = page.title.trim(), blurb = page.blurb.trim()
  if (!title) throw new Trouble('It needs a title first.')
  if (!page.shelf) throw new Trouble('Choose a shelf first.')
  if (!blurb) throw new Trouble('Write the one line that goes on the book first.')
  // once a post is out in the world its address never moves
  const slug = page.publishedSlug || page.slug || slugify(title)
  if (!slug) throw new Trouble('Choose a web address first.')
  return { title, blurb, slug }
}

/** The newest post that isn't this one, to copy the design from. */
async function template(gh: GitHub, blog: string, slug: string, at: string) {
  for (const p of postsOn(blog).filter((x) => x.slug !== slug).sort((a, b) => b.number - a.number)) {
    const html = await gh.read(`${p.slug}.html`, at)
    if (html) return html
  }
  throw new Trouble('There is no other post to copy the design from.', 500)
}

/** Hands one picture to GitHub. One per request, so a page full of photos never hits a time limit. */
export async function sendImage(env: Env, id: string) {
  const { bytes } = await getImage(env, id)
  return { sha: await new GitHub(env).blob(Buffer.from(bytes).toString('base64')) }
}

export async function publish(env: Env, id: string, body: { rev?: unknown; blobs?: Record<string, unknown> }) {
  const page = await getPage(env, id)
  if (page.rev !== body.rev) throw new Trouble('This page changed while you were publishing. Try once more.', 409)
  const { title, blurb, slug } = ready(page), gh = new GitHub(env)
  const { images } = readDoc(page.doc), size = await sizes(env, images), dir = `assets/posts/${slug}`
  const missing = images.filter((i) => !size.has(i) || !/^[a-f0-9]{40}$/.test(String(body.blobs?.[i])))
  if (missing.length) throw new Trouble('A picture didn’t make it to GitHub. Try once more.', 409)

  for (let go = 0; go < 3; go++) {
    const on = await gh.head()
    const [names, blog, existing, old] = await Promise.all([gh.names(on.tree), gh.read('blog.html', on.commit), gh.read(`${slug}.html`, on.commit), gh.folder(dir, on.commit)])
    if (!blog) throw new Trouble('blog.html isn’t in the repo.', 500)
    // never write over a page of the site that didn't come from this one
    if (existing !== null ? madeFrom(existing) !== id : names.includes(slug)) throw new Trouble(`There is already something at /${slug}. Choose another address.`, 409)
    const entry: Entry = { id, slug, title, blurb, shelf: page.shelf, date: page.date, number: numberFor(postsOn(blog), slug) }
    const done = render(page.doc, (i): Picture | null => { const s = size.get(i); return s ? { src: `${dir}/${i}`, ...s } : null })
    if (!done.html) throw new Trouble('There is nothing on this page yet.')
    const files: Parameters<GitHub['commit']>[1] = { [`${slug}.html`]: composePost(await template(gh, blog, slug, on.commit), entry, done), 'blog.html': addBook(blog, entry) }
    const wanted = images.map((i) => `${dir}/${i}`)
    images.forEach((i) => { files[`${dir}/${i}`] = { blob: String(body.blobs![i]) } })
    old.filter((f) => !wanted.includes(f)).forEach((f) => { files[f] = null })
    const sha = await gh.commit(on, files, `${existing === null ? 'New post' : 'Update'}: ${title}`)
    if (!sha) continue // something else was pushed at the same moment: read the site again
    const now = Date.now()
    await env.DB.prepare('UPDATE pages SET published_at = coalesce(published_at, ?), published_rev = ?, published_slug = ? WHERE id = ?').bind(now, page.rev, slug, id).run()
    return { slug, number: entry.number, url: `${env.SITE_URL}/${slug}`, publishedAt: page.publishedAt ?? now, publishedRev: page.rev, isNew: existing === null }
  }
  throw new Trouble('The site kept changing underneath. Try again in a moment.', 409)
}

export async function unpublish(env: Env, id: string) {
  const page = await getPage(env, id), slug = page.publishedSlug, gh = new GitHub(env)
  if (!slug) throw new Trouble('This page isn’t on the website.')
  for (let go = 0; go < 3; go++) {
    const on = await gh.head()
    const [blog, existing, old] = await Promise.all([gh.read('blog.html', on.commit), gh.read(`${slug}.html`, on.commit), gh.folder(`assets/posts/${slug}`, on.commit)])
    if (existing !== null && madeFrom(existing) === id && blog) {
      const files: Record<string, string | null> = { [`${slug}.html`]: null, 'blog.html': removeBook(blog, slug) }
      old.forEach((f) => { files[f] = null })
      if (!await gh.commit(on, files, `Take down: ${page.title.trim() || slug}`)) continue
    }
    await env.DB.prepare('UPDATE pages SET published_at = NULL, published_rev = NULL, published_slug = NULL, slug = ? WHERE id = ?').bind(slug, id).run()
    return { slug }
  }
  throw new Trouble('The site kept changing underneath. Try again in a moment.', 409)
}

/** The real post page with today's words in it, before anyone else can see it. */
export async function preview(env: Env, id: string, here: string) {
  const page = await getPage(env, id), site = env.SITE_URL
  const read = async (path: string) => { const r = await fetch(`${site}/${path}`); return r.ok ? r.text() : null }
  const blog = await read('blog'), posts = postsOn(blog ?? '').sort((a, b) => b.number - a.number)
  const slug = page.publishedSlug || page.slug || slugify(page.title)
  const from = posts.find((p) => p.slug !== slug), shape = from && await read(from.slug)
  if (!shape) throw new Trouble('Couldn’t fetch the website to preview against.', 502)
  const { images } = readDoc(page.doc), size = await sizes(env, images), src = new Map<string, string>()
  await Promise.all(images.map(async (i) => { const p = await getImage(env, i).catch(() => null); if (p) src.set(i, `data:${p.type};base64,${Buffer.from(p.bytes).toString('base64')}`) }))
  const done = render(page.doc, (i) => { const s = size.get(i), d = src.get(i); return s && d ? { src: d, ...s } : null })
  const html = composePost(shape, { id, slug: slug || 'preview', title: page.title.trim() || 'Untitled', blurb: page.blurb, shelf: page.shelf || 'empirical', date: page.date, number: numberFor(posts, slug) }, done)
    .replace(/<script[^>]*(?:goatcounter|comments\.js)[^>]*><\/script>/g, '') // previews aren't visits, and have no comments
    .replace(/<head>/, () => `<head>\n  <base href="${esc(site)}/" />`)
    .replace(/href="#/g, () => `href="${esc(here)}#`) // or <base> would send them to the live site
  return new Response(html, { headers: {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex',
    // the site's scripts may run, but as a stranger: they can't reach the desk's cookies or drafts
    'content-security-policy': `sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src ${site}; style-src ${site} 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src ${site} data:; frame-ancestors 'none'`,
  } })
}
