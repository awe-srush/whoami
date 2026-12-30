export interface Mark { type: string; attrs?: Record<string, unknown> }
export interface DocNode { type?: string; text?: string; attrs?: Record<string, any>; marks?: Mark[]; content?: DocNode[] }

export type Shelf = '' | 'empirical' | 'mindfulness' | 'life'
export const SHELVES: { id: Exclude<Shelf, ''>; name: string }[] = [
  { id: 'empirical', name: 'Empirical Department' },
  { id: 'mindfulness', name: 'Mindfulness' },
  { id: 'life', name: 'How to do Life' },
]

/** What she can change on a page. */
export interface PageFields { title: string; doc: DocNode | null; shelf: Shelf; blurb: string; slug: string; date: string }
/** A page as the server knows it. In lists `doc` is left out. */
export interface ServerPage extends PageFields {
  id: string; rev: number; text: string; createdAt: number; updatedAt: number
  trashedAt: number | null; publishedAt: number | null; publishedRev: number | null; publishedSlug: string | null
}
/** A book already on /blog. */
export interface Post { slug: string; title: string; number: number; date: string }

export const STICKERS = ['heart', 'star', 'sun', 'moon', 'cloud', 'bolt', 'flower', 'leaf', 'mushroom', 'coffee', 'tear', 'broken', 'eye', 'sparkle']
export const MARKERS = ['yellow', 'pink', 'green', 'blue', 'orange', 'lilac']
export const LOOKS = ['polaroid', 'taped', 'plain']
export const SIDES = ['left', 'middle', 'right']
export const PICTURE = /^\/api\/images\/([a-f0-9]{24}\.(?:png|jpg|gif|webp))$/

export function slugify(text: string) {
  return text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/[\s-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/, '')
}

/** The plain words of a page, and the pictures in it. */
export function readDoc(doc: DocNode | null) {
  const images: string[] = []
  let text = '', things = 0
  const walk = (n: DocNode) => {
    if (n.type === 'text') text += n.text ?? ''
    else if (n.type === 'hardBreak') text += '\n'
    else if (n.type === 'photo') { things++; const m = PICTURE.exec(n.attrs?.src ?? ''); if (m) images.push(m[1]); if (n.attrs?.caption) text += `${n.attrs.caption}\n` }
    else if (n.type === 'sticker' || n.type === 'horizontalRule') things++
    n.content?.forEach(walk)
    if (['paragraph', 'heading', 'codeBlock'].includes(n.type ?? '')) text += '\n'
  }
  if (doc) walk(doc)
  return { text: text.replace(/\n{3,}/g, '\n\n').trim(), images: [...new Set(images)], things }
}
