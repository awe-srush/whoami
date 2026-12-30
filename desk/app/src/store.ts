import { create } from 'zustand'
import { readDoc } from '../../shared/types'
import type { PageFields, Post, ServerPage } from '../../shared/types'
import { today } from './lib/dates'

export interface Page extends ServerPage {
  /** the words themselves have arrived, not just the summary */
  loaded: boolean
  /** only in memory: nothing written yet, so nothing saved yet */
  blank?: boolean
}
export type Status = 'kept' | 'keeping' | 'waiting'
interface Toast { id: number; text: string; action?: { label: string; run: () => void } }
interface Desk {
  auth: 'checking' | 'out' | 'in'; ready: boolean
  pages: Record<string, Page>; posts: Post[]
  status: Status
  /** pages someone (she, in another window) saved a newer version of */
  clash: Record<string, ServerPage>
  publishing: string | null
  toast: Toast | null
}
export const useDesk = create<Desk>(() => ({ auth: 'checking', ready: false, pages: {}, posts: [], status: 'kept', clash: {}, publishing: null, toast: null }))
const get = useDesk.getState, set = useDesk.setState

/* ---------- talking to the desk ---------- */

export class Refused extends Error { status: number; body: any; constructor(status: number, body: any) { super(body?.error ?? `Something went wrong (${status}).`); this.status = status; this.body = body } }

export async function api<T>(path: string, init: { method?: string; body?: Blob | object; keepalive?: boolean } = {}): Promise<T> {
  const { body } = init, blob = body instanceof Blob
  const r = await fetch(path, { method: init.method ?? 'GET', keepalive: init.keepalive, body: blob ? body : body && JSON.stringify(body), headers: body && !blob ? { 'content-type': 'application/json' } : {} })
  const out = await r.json().catch(() => null)
  if (r.ok) return out as T
  if (r.status === 401 && !path.startsWith('/api/login')) set({ auth: 'out' })
  throw new Refused(r.status, out)
}

/* ---------- saving ----------
   Every change goes into this browser's storage at once and to the desk a moment later. The copy
   here is only thrown away when the desk confirms it has those exact words. */

const ME = Math.random().toString(36).slice(2, 10) // this window
const key = (id: string, who = ME) => `desk.page.${id}.${who}`
void navigator.locks?.request(`desk.window.${ME}`, () => new Promise(() => {})) // held for as long as this window lives

const dirty = new Map<string, number>(), flying = new Set<string>()
const timers = new Map<string, number>()
let changes = 0, retry = 2000

const fields = ({ title, doc, shelf, blurb, slug, date }: PageFields): PageFields => ({ title, doc, shelf, blurb, slug, date })
const patch = (id: string, p: Partial<Page>) => set((s) => (s.pages[id] ? { pages: { ...s.pages, [id]: { ...s.pages[id], ...p } } } : s))
export const isEmpty = (p: Page) => !p.title.trim() && !p.blurb.trim() && !p.text.trim() && !(p.doc && readDoc(p.doc).things)

function backup(id: string) {
  const p = get().pages[id]
  try { localStorage.setItem(key(id), JSON.stringify({ base: p.rev, at: Date.now(), page: fields(p) })) } catch { /* full, or private browsing: the desk still has it a moment later */ }
}
function plan(id: string, wait: number) {
  if (timers.has(id)) return
  timers.set(id, window.setTimeout(() => { timers.delete(id); void send(id) }, wait))
}

export function write(id: string, change: Partial<PageFields>) {
  const was = get().pages[id]
  if (!was) return
  const now: Page = { ...was, ...change, updatedAt: Date.now() }
  if (change.doc !== undefined) now.text = readDoc(change.doc).text
  now.blank = was.blank && isEmpty(now)
  set((s) => ({ pages: { ...s.pages, [id]: now } }))
  if (now.blank) return
  dirty.set(id, ++changes)
  backup(id)
  set({ status: get().status === 'waiting' ? 'waiting' : 'keeping' })
  plan(id, 700)
}

async function send(id: string, keepalive = false) {
  const p = get().pages[id], mark = dirty.get(id)
  if (!p || !mark || flying.has(id) || get().clash[id] || get().auth === 'out') return
  flying.add(id)
  let again = 0
  try {
    const { rev } = await api<{ rev: number }>(`/api/pages/${id}`, { method: 'PUT', body: { base: p.rev, ...fields(p) }, keepalive })
    patch(id, { rev }); retry = 2000
    if (dirty.get(id) === mark) { dirty.delete(id); localStorage.removeItem(key(id)) } else { backup(id); again = 300 }
    set({ status: dirty.size ? 'keeping' : 'kept' })
  } catch (e) {
    if (e instanceof Refused && e.status === 409) set((s) => ({ clash: { ...s.clash, [id]: e.body.page } }))
    else {
      set({ status: 'waiting' })
      if (e instanceof Refused && [400, 413].includes(e.status)) say(e.message)
      again = retry = Math.min(retry * 1.6, 20_000)
    }
  } finally { flying.delete(id) }
  if (again) plan(id, again)
}

/** Resolves once the desk has every word of this page. */
export async function settled(id: string) {
  for (let i = 0; i < 40; i++) {
    if (!dirty.has(id)) return
    if (get().clash[id]) break
    window.clearTimeout(timers.get(id)); timers.delete(id)
    await send(id)
    if (dirty.has(id)) await new Promise((r) => setTimeout(r, 150))
  }
  if (dirty.has(id)) throw new Error('This page hasn’t saved yet. Is the internet on?')
}
window.addEventListener('pagehide', () => dirty.forEach((_, id) => void send(id, JSON.stringify(get().pages[id]).length < 50_000)))
window.addEventListener('online', () => dirty.forEach((_, id) => { retry = 2000; void send(id) }))
window.addEventListener('beforeunload', (e) => { if (get().publishing) e.preventDefault() })

/** Two windows, one page: her choice wins, whichever it is. */
export function settleClash(id: string, keep: 'mine' | 'theirs') {
  const theirs = get().clash[id]
  set((s) => { const clash = { ...s.clash }; delete clash[id]; return { clash } })
  if (keep === 'mine') { patch(id, { rev: theirs.rev }); backup(id); void send(id) } else {
    dirty.delete(id); localStorage.removeItem(key(id))
    set((s) => ({ pages: { ...s.pages, [id]: { ...theirs, loaded: true } }, status: dirty.size ? 'keeping' : 'kept' }))
  }
}

/** Words left behind by a window that closed before the desk had them. */
async function rescue() {
  const alive = new Set((await navigator.locks?.query())?.held?.map((l) => l.name) ?? [])
  for (const k of Object.keys(localStorage)) {
    const [, id, who] = /^desk\.page\.([a-z0-9]+)\.(\w+)$/.exec(k) ?? []
    if (!id || who === ME || alive.has(`desk.window.${who}`)) continue
    try {
      const left = JSON.parse(localStorage.getItem(k)!) as { base: number; page: PageFields }
      const there = await api<ServerPage>(`/api/pages/${id}`).catch((e) => { if (e instanceof Refused && e.status === 404) return null; throw e })
      if (!there || JSON.stringify(fields(there)) !== JSON.stringify(fields(left.page))) {
        // the desk moved on without these words: keep them beside it, never on top of it
        const same = (there?.rev ?? 0) === left.base, to = same ? id : newId()
        set((s) => ({ pages: { ...s.pages, [to]: { ...(there ?? blankPage(to)), ...left.page, ...(same ? {} : { ...blankPage(to), ...left.page, slug: '', title: `${left.page.title || 'Untitled'} (rescued)` }), id: to, rev: same ? left.base : 0, loaded: true, blank: false } } }))
        write(to, {})
        say(same ? 'Found some words that hadn’t been saved. They’re back.' : 'Found unsaved words from another window. They’re on their own page, marked “rescued”.')
      }
      localStorage.removeItem(k)
    } catch { /* leave them where they are and try next time */ }
  }
}

/* ---------- opening the desk ---------- */

export async function boot() {
  try {
    const list = await api<ServerPage[]>('/api/pages')
    set((s) => {
      const pages: Record<string, Page> = {}
      for (const p of list) { const mine = s.pages[p.id]; pages[p.id] = mine && (dirty.has(p.id) || (mine.loaded && mine.rev === p.rev)) ? mine : { ...p, doc: null, loaded: false } }
      for (const p of Object.values(s.pages)) if (!pages[p.id] && (p.blank || dirty.has(p.id))) pages[p.id] = p
      return { pages, auth: 'in', ready: true }
    })
    dirty.forEach((_, id) => void send(id))
    void rescue()
    api<Post[]>('/api/posts').then((posts) => set({ posts })).catch(() => {})
  } catch (e) {
    if (e instanceof Refused && e.status === 401) return
    say('Can’t reach the desk. Trying again…'); window.setTimeout(boot, 4000)
  }
}
export async function load(id: string) {
  const p = await api<ServerPage>(`/api/pages/${id}`)
  if (!dirty.has(id)) set((s) => ({ pages: { ...s.pages, [id]: { ...p, loaded: true } } }))
}
export async function signOut() {
  await api('/api/logout', { method: 'POST' }).catch(() => {})
  location.replace('/')
}

/* ---------- pages ---------- */

const newId = () => [...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, '0')).join('')
const blankPage = (id: string): Page => ({
  id, rev: 0, title: '', doc: null, text: '', shelf: '', blurb: '', slug: '', date: today(), createdAt: Date.now(), updatedAt: Date.now(),
  trashedAt: null, publishedAt: null, publishedRev: null, publishedSlug: null, loaded: true, blank: true,
})
export function createPage() {
  const p = blankPage(newId())
  set((s) => ({ pages: { ...s.pages, [p.id]: p } }))
  return p.id
}
export async function takeDown(id: string) {
  const p = get().pages[id]
  if (p.blank) return
  try {
    await settled(id)
    await api(`/api/pages/${id}`, { method: 'DELETE' }); patch(id, { trashedAt: Date.now() })
    say('Moved to the bin.', { label: 'undo', run: () => void putBack(id) })
  } catch (e) { say((e as Error).message) }
}
export async function putBack(id: string) {
  try { await api(`/api/pages/${id}/restore`, { method: 'POST' }); patch(id, { trashedAt: null }) } catch (e) { say((e as Error).message) }
}
/** A page opened and closed with nothing on it leaves no trace. */
export function tidy(id: string) {
  const p = get().pages[id]
  if (!p?.loaded || !isEmpty(p) || p.publishedSlug) return
  if (!p.blank) void settled(id).then(() => api(`/api/pages/${id}`, { method: 'DELETE' })).catch(() => {})
  set((s) => { const pages = { ...s.pages }; delete pages[id]; return { pages } })
}

/* ---------- publishing ---------- */

export async function publish(id: string) {
  if (get().publishing) return null
  set({ publishing: 'saving…' })
  try {
    await settled(id)
    const p = get().pages[id], pics = readDoc(p.doc).images, blobs: Record<string, string> = {}
    for (const [i, pic] of pics.entries()) {
      set({ publishing: `sending picture ${i + 1} of ${pics.length}…` })
      blobs[pic] = (await api<{ sha: string }>(`/api/images/${pic}/send`, { method: 'POST' })).sha
    }
    set({ publishing: 'putting it on the shelf…' })
    const out = await api<{ slug: string; url: string; number: number; publishedAt: number; publishedRev: number; isNew: boolean }>(`/api/pages/${id}/publish`, { method: 'POST', body: { rev: p.rev, blobs } })
    patch(id, { publishedAt: out.publishedAt, publishedRev: out.publishedRev, publishedSlug: out.slug })
    if (out.isNew) void watchFor(out.slug, out.url)
    return out
  } finally { set({ publishing: null }) }
}
/** GitHub takes a minute to rebuild the site. Look at the bookshelf, never at the new address: asking too early makes GitHub remember "not found". */
async function watchFor(slug: string, url: string) {
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 10_000))
    const posts = await api<Post[]>('/api/posts').catch(() => null)
    if (posts?.some((p) => p.slug === slug)) { set({ posts }); return say('It’s live.', { label: 'go and look', run: () => window.open(url, '_blank', 'noopener') }) }
  }
}
export async function unpublish(id: string) {
  set({ publishing: 'taking it down…' })
  try {
    await settled(id)
    const { slug } = await api<{ slug: string }>(`/api/pages/${id}/unpublish`, { method: 'POST' })
    patch(id, { publishedAt: null, publishedRev: null, publishedSlug: null, slug })
    say('It’s off the website. The page is still here on your desk.')
  } finally { set({ publishing: null }) }
}

/* ---------- little notes ---------- */
let n = 0
export function say(text: string, action?: Toast['action']) {
  const id = ++n
  set({ toast: { id, text, action } })
  window.setTimeout(() => { if (get().toast?.id === id) set({ toast: null }) }, action ? 9000 : 5500)
}
export const hush = () => set({ toast: null })
