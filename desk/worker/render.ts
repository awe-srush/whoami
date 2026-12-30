import { lowlight, LANGS, langName } from '../shared/langs.ts'
import { LOOKS, MARKERS, PICTURE, SIDES, STICKERS, slugify } from '../shared/types.ts'
import type { DocNode, Mark } from '../shared/types.ts'

/* A page (TipTap JSON) to the HTML of a post. Only the nodes, marks, classes and link
   protocols named here can ever come out; everything else is dropped or escaped. */

export const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function safeHref(raw: unknown): string | null {
  const href = String(raw ?? '').trim()
  if (/^\/(?![/\\])[\w\-/#.]*$/.test(href) || /^#[\w-]+$/.test(href)) return href // somewhere on her own site
  if (/^mailto:[^\s"<>]+$/i.test(href)) return href
  try { const u = new URL(href); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null } catch { return null }
}

export interface Picture { src: string; width: number; height: number }
export interface Rendered { html: string; toc: { id: string; text: string }[] }
type Hast = { type: string; value?: string; properties?: { className?: unknown }; children?: Hast[] }

const TAGS: Record<string, string> = { bold: 'strong', italic: 'em', underline: 'u', strike: 's', code: 'code' }
const NESTING = ['link', 'highlight', 'bold', 'italic', 'underline', 'strike', 'code']

function wrap(inner: string, mark: Mark): string {
  if (TAGS[mark.type]) return `<${TAGS[mark.type]}>${inner}</${TAGS[mark.type]}>`
  if (mark.type === 'highlight') return `<mark class="hl-${MARKERS.includes(mark.attrs?.color as string) ? mark.attrs!.color : 'yellow'}">${inner}</mark>`
  if (mark.type === 'link') {
    const href = safeHref(mark.attrs?.href)
    if (!href) return inner
    return `<a href="${esc(href)}"${/^https?:/i.test(href) ? ' target="_blank" rel="noreferrer"' : ''}>${inner}</a>`
  }
  return inner
}

function paint(code: string, language: string): string {
  if (language === 'plaintext' || code.length > 20_000) return esc(code)
  const out = (n: Hast): string => n.type === 'text' ? esc(n.value) :
    n.type === 'element' ? `<span class="${esc(([] as unknown[]).concat(n.properties?.className ?? []).join(' '))}">${(n.children ?? []).map(out).join('')}</span>` : (n.children ?? []).map(out).join('')
  return out(lowlight.highlight(language, code) as Hast)
}

const plain = (n: DocNode): string => n.type === 'text' ? n.text ?? '' : (n.content ?? []).map(plain).join('')
const blank = (n: DocNode) => n.type === 'paragraph' && !n.content?.length

export function render(doc: DocNode | null, picture: (id: string) => Picture | null): Rendered {
  const toc: Rendered['toc'] = [], used = new Set<string>()

  /** Neighbouring words that share a link or a highlight stay inside one tag. */
  function inline(nodes: DocNode[], depth = 0): string {
    if (depth === NESTING.length) return nodes.map((n) => n.type === 'text' ? esc(n.text) : n.type === 'hardBreak' ? '<br>' :
      n.type === 'sticker' && STICKERS.includes(n.attrs?.name) ? `<img class="sticker" src="assets/stickers/${n.attrs!.name}.svg" alt="">` : '').join('')
    const kind = NESTING[depth]
    let html = ''
    for (let i = 0; i < nodes.length;) {
      const mark = nodes[i].marks?.find((m) => m.type === kind), key = mark && JSON.stringify(mark)
      let j = i + 1
      while (j < nodes.length && JSON.stringify(nodes[j].marks?.find((m) => m.type === kind)) === key) j++
      const inner = inline(nodes.slice(i, j), depth + 1)
      html += mark ? wrap(inner, mark) : inner
      i = j
    }
    return html
  }

  const inside = (n: DocNode) => blocks(n.content ?? []).join('')
  // "<li><p>words</p></li>" reads better as "<li>words</li>"
  const item = (n: DocNode) => { const [first, ...rest] = n.content ?? []; return `<li>${first?.type === 'paragraph' ? inline(first.content ?? []) : first ? block(first) : ''}${blocks(rest).join('')}</li>` }

  function block(n: DocNode): string {
    const a = n.attrs ?? {}
    switch (n.type) {
      case 'paragraph': return blank(n) ? '' : `<p>${inline(n.content ?? [])}</p>` // spacing is the design's job, not empty lines'
      case 'heading': {
        if (!plain(n).trim()) return ''
        if (a.level === 3) return `<h3>${inline(n.content ?? [])}</h3>`
        const base = slugify(plain(n)).slice(0, 60) || 'section'
        let id = base
        for (let i = 2; used.has(id) || ['post-top', 'comments', 'main', 'contact'].includes(id); i++) id = `${base}-${i}`
        used.add(id); toc.push({ id, text: plain(n).trim() })
        return `<h2 id="${id}">${inline(n.content ?? [])}</h2>`
      }
      case 'bulletList': return `<ul>${(n.content ?? []).map(item).join('')}</ul>`
      case 'orderedList': return `<ol${Number.isInteger(a.start) && a.start !== 1 ? ` start="${a.start}"` : ''}>${(n.content ?? []).map(item).join('')}</ol>`
      case 'blockquote': return `<blockquote>${inside(n)}</blockquote>`
      case 'horizontalRule': return '<hr class="wavy">'
      case 'codeBlock': {
        const code = plain(n).replace(/\s+$/, ''), language = LANGS.some(([l]) => l === a.language) ? a.language : 'plaintext'
        if (!code) return ''
        return `<figure class="term"><figcaption><span class="term-name">${esc(a.title || (language === 'bash' ? 'terminal' : langName(language)))}</span></figcaption><pre tabindex="0"><code>${paint(code, language)}</code></pre></figure>`
      }
      case 'photo': {
        const id = PICTURE.exec(a.src ?? '')?.[1], pic = id && picture(id)
        if (!pic) return ''
        const look = LOOKS.includes(a.look) ? a.look : 'plain', side = SIDES.includes(a.side) ? a.side : 'middle'
        const width = Math.min(100, Math.max(15, Math.round(Number(a.width)) || 60))
        return `<figure class="photo" data-look="${look}" data-side="${side}" style="--w: ${width}%"><img src="${esc(pic.src)}" alt="${esc(a.alt || a.caption)}" width="${pic.width}" height="${pic.height}" loading="lazy">${a.caption ? `<figcaption>${esc(a.caption)}</figcaption>` : ''}</figure>`
      }
      default: return inside(n)
    }
  }
  const blocks = (nodes: DocNode[]) => nodes.map(block).filter(Boolean)

  return { html: blocks(doc?.content ?? []).join('\n'), toc }
}
