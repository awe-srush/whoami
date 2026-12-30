import { useState } from 'react'
import { LogOut, Plus, Undo2 } from 'lucide-react'
import { SHELVES } from '../../shared/types'
import { Pin, SHELF_PINS } from './Pin'
import { createPage, putBack, signOut, useDesk } from './store'
import type { Page } from './store'
import { since } from './lib/dates'
import { openPage } from './route'

/** Every page has its own slight tilt, always the same one. */
const tilt = (id: string) => ((parseInt(id.slice(0, 4), 36) % 40) - 20) / 14
export const nameOf = (p: Page) => p.title.trim() || p.text.trim().split('\n')[0]?.slice(0, 60) || 'an untitled page'
export const standing = (p: Page) => !p.publishedSlug ? 'draft' : p.publishedRev === p.rev ? 'on the website' : 'on the website, changed since'

export function Board({ behind }: { behind: boolean }) {
  const all = useDesk((s) => s.pages)
  const [bin, setBin] = useState(false)
  const pages = Object.values(all).filter((p) => !p.blank).sort((a, b) => b.updatedAt - a.updatedAt)
  const here = pages.filter((p) => !p.trashedAt), gone = pages.filter((p) => p.trashedAt)
  const show = bin && gone.length ? gone : here

  return (
    <div className="board" inert={behind}>
      <header className="board-top">
        <h1>{show === gone ? 'The bin' : 'On the desk'}</h1>
        {!!gone.length && <button type="button" className="slip" onClick={() => setBin(!bin)}>{show === gone ? 'back to the desk' : `bin (${gone.length})`}</button>}
        <a className="slip" href="https://srushtichaukhande.dev/blog" target="_blank" rel="noopener noreferrer">see the blog</a>
        <button type="button" className="slip" onClick={() => void signOut()}><LogOut size={15} /> sign out</button>
      </header>
      {show === gone && <p className="board-hint">Pages here are gone for good after thirty days.</p>}
      <ul className="cards">
        {show !== gone && <li><button type="button" className="card new" onClick={(e) => openPage(createPage(), e.currentTarget.getBoundingClientRect())}><Plus size={30} /><span>new page</span></button></li>}
        {show.map((p) => (
          <li key={p.id}>
            <button type="button" className="card" data-card={p.id} style={{ '--rot': `${tilt(p.id)}deg` } as React.CSSProperties}
              onClick={(e) => { if (p.trashedAt) void putBack(p.id); else openPage(p.id, e.currentTarget.getBoundingClientRect()) }}>
              <span className="card-pin"><Pin color={SHELF_PINS[p.shelf]} px={20} /></span>
              <b>{nameOf(p)}</b>
              <span className="card-words">{(p.title.trim() ? p.text : p.text.split('\n').slice(1).join(' ')).slice(0, 220)}</span>
              <small>{p.trashedAt ? <><Undo2 size={13} /> put it back</> : <><i data-live={!!p.publishedSlug} />{standing(p)} · {since(p.updatedAt)}</>}</small>
              {p.shelf && !p.trashedAt && <small className="card-shelf">{SHELVES.find((s) => s.id === p.shelf)?.name}</small>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
