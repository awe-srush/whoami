import { esc } from './render.ts'
import type { Rendered } from './render.ts'
import { SHELVES } from '../shared/types.ts'
import type { Post } from '../shared/types.ts'

/* The same job as tools/publish.py: a post page made from the newest existing post (so it
   always matches the current design), and its book on a shelf of blog.html. Text in, text out. */

const SPINES = ['clay', 'slate', 'olive', 'ink', 'paper']
const unesc = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const month = (date: string, m: 'long' | 'short') => { const [y, mo] = date.split('-').map(Number); return `${new Intl.DateTimeFormat('en-US', { month: m, timeZone: 'UTC' }).format(Date.UTC(y, mo - 1, 1))} ${y}` }

export class Trouble extends Error { status: number; constructor(message: string, status = 400) { super(message); this.status = status } }

export function postsOn(blog: string): Post[] {
  const book = /<a class="book[^"]*" href="\/([\w-]+)"[^>]*>\s*<span class="book-num">No\. (\d+)<\/span>\s*<span class="book-title">([\s\S]*?)<\/span>\s*<span class="book-date">([\s\S]*?)<\/span>/g
  return [...blog.matchAll(book)].map((m) => ({ slug: m[1], number: Number(m[2]), title: unesc(m[3].trim()), date: unesc(m[4].trim()) }))
}
export const numberFor = (posts: Post[], slug: string) => posts.find((p) => p.slug === slug)?.number ?? Math.max(0, ...posts.map((p) => p.number)) + 1

/** Which desk page a post was published from, if any. */
export const madeFrom = (html: string) => /<meta name="desk-page" content="([a-z0-9]+)" \/>/.exec(html)?.[1] ?? null

export interface Entry { id: string; slug: string; title: string; blurb: string; shelf: string; date: string; number: number }

function swap(html: string, what: RegExp, to: string, name: string) {
  if (!what.test(html)) throw new Trouble(`The post design changed and the desk can't find its ${name} any more. Nothing was published.`, 500)
  return html.replace(what, () => to)
}

export function composePost(template: string, e: Entry, body: Rendered): string {
  const t = esc(e.title), shelf = SHELVES.find((s) => s.id === e.shelf)
  if (!shelf) throw new Trouble('Choose a shelf first.')
  let html = template.replace(/ *<meta name="desk-page"[^>]*>\n/, '')
  html = swap(html, /<title>[\s\S]*?<\/title>/, `<title>${t} | Srushti Chaukhande</title>`, 'title')
  html = swap(html, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(e.blurb)}" />\n  <meta name="desk-page" content="${e.id}" />`, 'description')
  const rail = [
    `<a class="toc-link toc-head" href="#post-top"><span class="toc-text">${t}</span><span class="toc-time"></span></a>`,
    ...body.toc.map((h) => `<a class="toc-link" href="#${h.id}" data-section="${h.id}"><span class="toc-text">${esc(h.text)}</span></a>`),
    '<a class="toc-link toc-comments" href="#comments"><span class="toc-text">&darr; Comments</span></a>',
  ].map((l) => `          ${l}`).join('\n')
  html = swap(html, /<nav class="toc-nav">[\s\S]*?<\/nav>/, `<nav class="toc-nav">\n${rail}\n        </nav>`, 'contents list')
  html = swap(html, /<p class="post-meta">[\s\S]*?<\/p>/, `<p class="post-meta"><span class="tag">${shelf.name.toLowerCase()}</span><span>${month(e.date, 'long')}</span><span class="num">Blog #${e.number}</span></p>`, 'date line')
  html = swap(html, /<h1 class="post-title">[\s\S]*?<\/h1>/, `<h1 class="post-title">${t}</h1>`, 'heading')
  html = swap(html, /<p class="post-dek">[\s\S]*?<\/p>/, `<p class="post-dek">${esc(e.blurb)}</p>`, 'summary')
  html = swap(html, /<div class="prose">[\s\S]*?<\/div>\s*(?=<section class="comments-section")/, `<div class="prose">\n${body.html}\n        </div>\n\n        `, 'body')
  return html
}

const bookOf = (slug: string) => new RegExp(`\\s*<li><a class="book[^"]*" href="/${slug}"[\\s\\S]*?</a></li>`, 'g')
export const removeBook = (blog: string, slug: string) => blog.replace(bookOf(slug), '')

export function addBook(blog: string, e: Entry): string {
  const existing = bookOf(e.slug).exec(blog)
  const opener = `<ul class="books" id="posts-${e.shelf}">`
  if (!blog.includes(opener)) throw new Trouble(`There is no "${e.shelf}" shelf on the blog page. Nothing was published.`, 500)
  let h = 0
  for (const ch of e.slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const book = `
                <li><a class="book book--${SPINES[e.number % SPINES.length]}" href="/${e.slug}" style="--h: ${248 + (h % 46)}px; --w: ${68 + ((h >> 8) % 16)}px">
                  <span class="book-num">No. ${e.number}</span>
                  <span class="book-title">${esc(e.title)}</span>
                  <span class="book-date">${month(e.date, 'short')}</span>
                  <span class="book-slip">${esc(e.blurb)}<em>Read &rarr;</em></span>
                </a></li>`
  // editing a post leaves its book where it stands, unless it moved to another shelf
  const shelfNow = existing && [...blog.slice(0, existing.index).matchAll(/<ul class="books" id="posts-(\w+)">/g)].at(-1)?.[1]
  if (shelfNow === e.shelf) return blog.replace(bookOf(e.slug), () => book)
  const out = removeBook(blog, e.slug)
  return out.replace(opener, () => opener + book).replace(`${book}</ul>`, () => `${book}\n              </ul>`)
}
