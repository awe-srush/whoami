import { useState } from 'react'
import { BookUp } from 'lucide-react'
import { Pop } from '../Pop'
import { SHELVES, readDoc, slugify } from '../../../shared/types'
import { monthOf } from '../lib/dates'
import { publish, say, settled, unpublish, useDesk, write } from '../store'

const SITE = 'srushtichaukhande.dev'

export function PublishPanel({ id, flush }: { id: string; flush: () => void }) {
  const p = useDesk((s) => s.pages[id])
  const live = !!p.publishedSlug, same = live && p.publishedRev === p.rev
  return (
    <Pop label={live ? 'Update the website' : 'Publish'} className={`slip go${live ? ' is-live' : ''}`} keepFocus={false}
      button={<><BookUp size={16} /> {same ? 'on the website' : live ? 'update the website' : 'publish…'}</>}>
      {() => <Form id={id} flush={flush} />}
    </Pop>
  )
}

function Form({ id, flush }: { id: string; flush: () => void }) {
  const p = useDesk((s) => s.pages[id]), step = useDesk((s) => s.publishing), posts = useDesk((s) => s.posts)
  const [error, setError] = useState(''), [done, setDone] = useState<{ url: string; slug: string; isNew: boolean } | null>(null), [sure, setSure] = useState(false)
  const live = !!p.publishedSlug, slug = p.publishedSlug || p.slug || slugify(p.title)
  const number = posts.find((x) => x.slug === slug)?.number ?? Math.max(0, ...posts.map((x) => x.number)) + 1
  const lacks = !p.title.trim() ? 'It needs a title.' : !p.text.trim() && !readDoc(p.doc).images.length ? 'There’s nothing on the page yet.' : !p.shelf ? 'Choose a shelf.' : !p.blurb.trim() ? 'Write its one line.' : !slug ? 'Choose an address.' : ''
  const attempt = async (act: () => Promise<void>) => { setError(''); try { flush(); await act() } catch (e) { setError((e as Error).message) } }

  // the tab has to open during the click, or the browser blocks it
  const look = () => { const tab = window.open('', '_blank'); void attempt(async () => { try { await settled(id) } catch (e) { tab?.close(); throw e } if (tab) tab.location.href = `/preview/${id}`; else say('The browser blocked the new tab.') }) }

  if (done) return (
    <div className="publish">
      <h2>{done.isNew ? 'It’s on the shelf.' : 'Updated.'}</h2>
      <p>The website rebuilds itself now, which takes about a minute. {done.isNew && 'You’ll get a note here when it’s live.'}</p>
      <p className="addr">{SITE}/{done.slug}</p>
      <button type="button" className="plain" onClick={() => setDone(null)}>back</button>
    </div>
  )
  return (
    <form className="publish" onSubmit={(e) => { e.preventDefault(); if (!lacks && !step) void attempt(async () => { const out = await publish(id); if (out) setDone(out) }) }}>
      <fieldset disabled={!!step}>
        <legend>Which shelf?</legend>
        <div className="shelves">{SHELVES.map((s) => <label key={s.id}><input type="radio" name="shelf" checked={p.shelf === s.id} onChange={() => write(id, { shelf: s.id })} /><span>{s.name}</span></label>)}</div>
        <label className="field"><span>One line for the book and under the title</span>
          <textarea rows={2} maxLength={200} value={p.blurb} onChange={(e) => write(id, { blurb: e.target.value.replace(/\n/g, ' ') })} /></label>
        <label className="field"><span>Web address{live && ' (stays put once published)'}</span>
          <span className="address"><i>{SITE}/</i><input value={live ? slug : p.slug} placeholder={slugify(p.title) || 'my-post'} disabled={live} spellCheck={false} autoCapitalize="none" maxLength={80}
            onChange={(e) => write(id, { slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') })} /></span></label>
        <p className="facts">Blog #{number} · {monthOf(p.date)} <small>(change the date on the stamp)</small></p>
        <div className="publish-do">
          <button type="button" className="plain" onClick={look}>see how it looks</button>
          <button className="go" disabled={!!lacks} title={lacks || undefined}>{step ?? (live ? 'Update the website' : 'Put it on the website')}</button>
        </div>
        <p className="publish-note" role="alert">{error || lacks}</p>
        {live && <p className="down">{sure ? <>Remove it from the website for everyone? <button type="button" onClick={() => void attempt(async () => { await unpublish(id); setSure(false) })}>yes, take it down</button> <button type="button" onClick={() => setSure(false)}>no</button></>
          : <button type="button" onClick={() => setSure(true)}>take it off the website</button>}</p>}
      </fieldset>
    </form>
  )
}
