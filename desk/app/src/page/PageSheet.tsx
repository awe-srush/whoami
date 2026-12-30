import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import type { Editor, EditorEvents } from '@tiptap/core'
import { NodeSelection, Selection } from '@tiptap/pm/state'
import { Trash2, X } from 'lucide-react'
import { buildExtensions } from './extensions'
import { Toolbar } from './Toolbar'
import { PublishPanel } from './PublishPanel'
import { Pin, SHELF_PINS } from '../Pin'
import { longDate, weekday } from '../lib/dates'
import { keepPicture } from '../lib/pictures'
import { isEmpty, say, settleClash, settled, takeDown, tidy, useDesk, write } from '../store'
import { nameOf, standing } from '../Board'
import { flight, toBoard } from '../route'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const isPicture = (f: File) => f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name)
const bare = (name: string) => name.normalize('NFC').trim().replace(/\.[^.]+$/, '')

/** Put a caret on the first writable spot after a position. */
function writeAfter(editor: Editor, at: number) {
  const spot = Selection.findFrom(editor.state.doc.resolve(at), 1, true)
  if (spot) editor.view.dispatch(editor.state.tr.setSelection(spot))
  editor.commands.focus()
}

export function PageSheet({ id, closing, onGone }: { id: string; closing: boolean; onGone: () => void }) {
  const page = useDesk((s) => s.pages[id]), status = useDesk((s) => s.status), clash = useDesk((s) => s.clash[id])
  const sheet = useRef<HTMLDivElement>(null), scrim = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), paper = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLTextAreaElement>(null)
  const dirty = useRef(false), timer = useRef(0), lastDoc = useRef(page.doc)
  const [developing, setDeveloping] = useState(0)
  const extensions = useMemo(() => buildExtensions('Start anywhere…   (type / for code, headings, pictures)'), [])
  const addPictures = useRef<(files: File[], at?: number) => void>(() => {})

  const editor = useEditor({
    extensions, content: page.doc,
    editorProps: {
      attributes: { class: 'writing', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Your page', spellcheck: 'true' },
      handlePaste: (_v, e) => {
        const files = [...(e.clipboardData?.files ?? [])].filter(isPicture)
        // a file copied in Finder brings its name along as text; that isn't writing
        const words = (e.clipboardData?.getData('text/plain') ?? '').split(/[\r\n]+/).filter((t) => t.trim())
        if (!files.length || !words.every((t) => files.some((f) => bare(f.name) === bare(t)))) return false
        addPictures.current(files); return true
      },
      handleDrop: (view, e, _s, moved) => {
        const files = [...(e.dataTransfer?.files ?? [])].filter(isPicture)
        if (moved || !files.length) return false
        e.preventDefault()
        addPictures.current(files, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos); return true
      },
    },
    // a steady beat, not "once you pause": nonstop typing still gets saved
    onUpdate: () => { dirty.current = true; if (!timer.current) timer.current = window.setTimeout(flush, 300) },
  }, [id])

  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = 0
    if (!dirty.current || !editor) return
    dirty.current = false
    const doc = editor.getJSON()
    lastDoc.current = doc
    write(id, { doc })
  }, [editor, id])

  addPictures.current = async (files, at) => {
    // Keep our place while pictures upload, even if she's writing meanwhile.
    const follow = ({ transaction }: EditorEvents['transaction']) => { if (at !== undefined) at = transaction.mapping.map(at, -1) }
    editor.on('transaction', follow)
    let first = true
    for (const file of files) {
      setDeveloping((n) => n + 1)
      try {
        const src = await keepPicture(file)
        if (editor.isDestroyed) return say('That picture finished after the page closed, so it was not added.')
        const pos = Math.min(at ?? editor.state.selection.to, editor.state.doc.content.size), photo = { type: 'photo', attrs: { src } }
        if (first) {
          editor.commands.insertContentAt(pos, photo)
          const { selection } = editor.state
          at = selection instanceof NodeSelection ? selection.to : selection.$from.before()
          writeAfter(editor, at) // or the next letter typed would replace the photo
          first = false
        } else {
          editor.commands.insertContentAt(pos, photo, { updateSelection: false })
          at = pos + 1
        }
      } catch (e) { say(e instanceof TypeError ? 'Could not save that picture. Is the internet on?' : (e as Error).message) }
      finally { setDeveloping((n) => n - 1) }
    }
    editor.off('transaction', follow)
  }

  // She chose the other window's version.
  useEffect(() => {
    if (page.doc === lastDoc.current) return
    if (!dirty.current) editor.commands.setContent(page.doc ?? '', { emitUpdate: false })
    lastDoc.current = page.doc
  }, [page.doc, editor])

  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush, true)
    window.addEventListener('blur', flush, true)
    document.addEventListener('visibilitychange', hide, true)
    return () => { window.removeEventListener('pagehide', flush, true); window.removeEventListener('blur', flush, true); document.removeEventListener('visibilitychange', hide, true); flush(); tidy(id) }
  }, [flush, id])

  // The page grows out of whatever was clicked.
  useLayoutEffect(() => {
    const el = sheet.current!, from = flight.from
    flight.from = null
    if (calm()) el.animate([{ opacity: 0 }, { opacity: 1 }], 150)
    else if (from) {
      const to = el.getBoundingClientRect(), k = Math.max(0.06, from.width / to.width)
      const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top - to.top
      el.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${k}) rotate(-1.5deg)`, opacity: 0.6 },
        { opacity: 1, offset: 0.25 },
        { transform: `translate(${dx * 0.06}px, -10px) scale(1.015) rotate(.2deg)`, offset: 0.78 },
        { transform: 'none' },
      ], { duration: 460, easing: 'cubic-bezier(.22,.8,.3,1)' })
    } else el.animate([{ transform: 'translateY(26px) rotate(1deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' })
    if (isEmpty(page)) title.current?.focus({ preventScroll: true }); else el.focus({ preventScroll: true })
  }, [])

  // ...and goes back to the board when she's done.
  useLayoutEffect(() => {
    if (closing) flush()
    editor.setEditable(!closing, false) // quietly: closing a page is not editing it
    if (!closing) return
    const el = sheet.current!, now = useDesk.getState().pages[id]
    const fades = [scrim.current!, frame.current!].map((e) => e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm() ? 120 : 260, fill: 'forwards' }))
    const to = document.querySelector(`[data-card="${id}"]`)?.getBoundingClientRect()
    let a: Animation
    if (calm()) a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' })
    else if (!now || now.trashedAt || isEmpty(now) || !to) a = el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(70vh) rotate(7deg)', opacity: 0 }], { duration: 340, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' })
    else {
      const at = el.getBoundingClientRect(), dx = to.left + to.width / 2 - (at.left + at.width / 2)
      a = el.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: `translate(${dx}px, ${to.top - at.top}px) scale(${to.width / at.width})`, opacity: 0.35 }], { duration: 340, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' })
    }
    // onfinish can be skipped in a background tab, so never depend on it alone
    const done = window.setTimeout(onGone, 420)
    a.onfinish = () => { window.clearTimeout(done); onGone() }
    return () => { window.clearTimeout(done); a.onfinish = null; a.cancel(); fades.forEach((f) => f.cancel()) }
  }, [closing])

  useLayoutEffect(() => {
    const t = title.current!
    const fit = () => { t.style.height = '0'; t.style.height = `${t.scrollHeight}px` }
    fit()
    void document.fonts.ready.then(fit)
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [page?.title])

  // Line the dots up with the writing, so words sit on them like a real dotted notebook.
  useLayoutEffect(() => {
    const el = paper.current!
    const line = () => { const w = el.querySelector<HTMLElement>('.editor'); if (w) el.style.setProperty('--dots', `${w.offsetTop}px`) }
    line()
    const watch = new ResizeObserver(line)
    for (const c of el.children) if (!c.matches('.editor')) watch.observe(c)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    // Listen before the editor does: it swallows Escape. Anything open on top of the page gets first go.
    const key = (e: KeyboardEvent) => {
      if (closing || document.querySelector('.slash, .pop, .door')) return
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); toBoard() }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); flush(); settled(id).then(() => say('Kept. It saves itself as you write, by the way.')).catch((x) => say(x.message)) }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [closing, flush, id])

  if (!page) return null
  return (
    <div className={`desk${closing ? ' closing' : ''}`}>
      <div className="scrim" ref={scrim} onMouseDown={(e) => { if (e.detail > 1) e.preventDefault() }} onClick={(e) => { if (e.detail < 2) toBoard() }} />
      <div className="desk-frame" ref={frame}>
        <div className="desk-top">
          <button type="button" className="slip" onClick={toBoard}><X size={17} /> close</button>
          <span className={`kept ${status}`} role="status">
            {developing ? 'adding your picture…' : page.blank ? '' : status === 'waiting' ? 'can’t reach the desk. your words are safe in this browser, keep writing' : status === 'keeping' ? 'keeping…' : `kept · ${standing(page)}`}
          </span>
          {!page.blank && !page.publishedSlug && <button type="button" className="slip" aria-label="Delete this page" title="Delete this page" onClick={() => { flush(); toBoard(); void takeDown(id) }}><Trash2 size={16} /></button>}
          <PublishPanel id={id} flush={flush} />
        </div>
        <Toolbar editor={editor} onPictures={(fs) => addPictures.current(fs)} />
        {clash && <div className="clash" role="alert"><p>This page was changed in another window, so this one has stopped saving.</p>
          <button type="button" onClick={() => settleClash(id, 'theirs')}>use the other version</button><button type="button" onClick={() => settleClash(id, 'mine')}>keep what’s here</button></div>}
      </div>
      <div className="sheet" ref={sheet} tabIndex={-1} role="dialog" aria-label={page.blank ? 'A new page' : nameOf(page)}>
        <div className="sheet-pin"><Pin color={SHELF_PINS[page.shelf]} px={34} /></div>
        <div className="paper" ref={paper} onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editor.commands.focus('end') } }}>
          <header className="paper-top">
            <label className="stamp" title="Change the date on the post">
              <b>{weekday(page.date)}</b><span>{longDate(page.date)}</span>
              <input type="date" value={page.date} aria-label="The date on the post" onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* typed instead */ } }}
                onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) write(id, { date: e.target.value }) }} />
            </label>
          </header>
          <textarea ref={title} className="title" rows={1} value={page.title} maxLength={200} placeholder="name it, or don’t" aria-label="Title"
            onChange={(e) => write(id, { title: e.target.value.replace(/\n/g, ' ') })}
            onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === 'ArrowDown') && !e.nativeEvent.isComposing) { e.preventDefault(); editor.commands.focus('start') } }} />
          <EditorContent editor={editor} className="editor" />
        </div>
      </div>
    </div>
  )
}
