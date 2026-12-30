import { useEffect, useRef } from 'react'
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { Bold, ChevronDown, Code, Eraser, Highlighter, ImagePlus, Italic, Link as LinkIcon, List, ListOrdered, Minus, Quote, Redo2, SquareTerminal, Sticker as StickerIcon, Strikethrough, Underline, Undo2 } from 'lucide-react'
import { Pop } from '../Pop'
import { MARKERS, STICKERS } from '../../../shared/types'
import { PICTURES, penMarks } from './slash'

const KINDS = [['text', 0], ['Heading', 2], ['Smaller heading', 3]] as const

export function Toolbar({ editor, onPictures }: { editor: Editor; onPictures: (files: File[]) => void }) {
  const files = useRef<HTMLInputElement>(null)
  useEffect(() => { const pick = () => files.current?.click(); window.addEventListener(PICTURES, pick); return () => window.removeEventListener(PICTURES, pick) }, [])
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'), code: e.isActive('code'),
      bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), quote: e.isActive('blockquote'), window: e.isActive('codeBlock'),
      level: e.isActive('heading', { level: 2 }) ? 2 : e.isActive('heading', { level: 3 }) ? 3 : 0,
      link: e.isActive('link'), href: (e.getAttributes('link').href ?? '') as string,
      mark: (e.isActive('highlight') ? e.getAttributes('highlight').color ?? 'yellow' : '') as string, undo: e.can().undo(), redo: e.can().redo(),
    }),
  })
  const run = () => editor.chain().focus()
  const stick = (name: string) => {
    const marks = penMarks(editor)
    run().insertContent({ type: 'sticker', attrs: { name } }).command(({ tr }) => { tr.setStoredMarks(marks); return true }).run()
  }
  const B = ({ on, label, act, off, wide, children }: { on?: boolean; label: string; act: () => void; off?: boolean; wide?: boolean; children: React.ReactNode }) => (
    <button type="button" className={`tool${wide ? ' wide' : ''}`} aria-label={label} title={label} aria-pressed={on} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={act}>{children}</button>
  )

  return (
    <div className="ruler" role="toolbar" aria-label="Writing tools">
      <div className="tools">
        <Pop label="Kind of line" className="tool wide kind" button={<><span>{KINDS.find(([, l]) => l === s.level)![0]}</span><ChevronDown size={14} /></>}>
          {(close) => <div className="kinds">{KINDS.map(([name, level]) => <button key={level} type="button" data-level={level} aria-pressed={s.level === level}
            onClick={() => { if (level) run().clearNodes().setNode('heading', { level }).run(); else run().setNode('paragraph').run(); close() }}>{name}</button>)}</div>}
        </Pop>
        <span className="group">
          {B({ label: 'Bold (⌘B)', on: s.bold, act: () => run().toggleBold().run(), children: <Bold size={18} /> })}
          {B({ label: 'Italics (⌘I)', on: s.italic, act: () => run().toggleItalic().run(), children: <Italic size={18} /> })}
          {B({ label: 'Underline (⌘U)', on: s.underline, act: () => run().toggleUnderline().run(), children: <Underline size={18} /> })}
          {B({ label: 'Cross out', on: s.strike, act: () => run().toggleStrike().run(), children: <Strikethrough size={18} /> })}
          {B({ label: 'Code in a sentence (⌘E)', on: s.code, act: () => run().toggleCode().run(), children: <Code size={18} /> })}
        </span>
        <span className="group">
          <Pop label="Highlighter" className="tool" button={<span className={`mark-a${s.mark ? ` hl-${s.mark}` : ''}`}><Highlighter size={18} /></span>}>
            {(close) => <div className="swatches">
              {MARKERS.map((c) => <button key={c} type="button" className={`hl-${c}`} aria-label={c} title={c} aria-pressed={s.mark === c} onClick={() => { run().setHighlight({ color: c }).run(); close() }} />)}
              <button type="button" className="none" aria-label="No highlight" title="no highlight" onClick={() => { run().unsetHighlight().run(); close() }} />
            </div>}
          </Pop>
          {B({ label: 'Plain writing again', act: () => run().unsetAllMarks().command(({ tr }) => { if (tr.selection.empty) tr.setStoredMarks([]); return true }).run(), children: <Eraser size={18} /> })}
        </span>
        <span className="group">
          {B({ label: 'Bullets', on: s.bullet, act: () => run().toggleBulletList().run(), children: <List size={18} /> })}
          {B({ label: 'Numbers', on: s.ordered, act: () => run().toggleOrderedList().run(), children: <ListOrdered size={18} /> })}
          {B({ label: 'Quote', on: s.quote, act: () => run().toggleBlockquote().run(), children: <Quote size={17} /> })}
          {B({ label: 'Wavy line', act: () => run().clearNodes().setHorizontalRule().run(), children: <Minus size={18} /> })}
        </span>
        <span className="group">
          {B({ label: 'Code window', wide: true, on: s.window, act: () => { if (s.window) run().setNode('paragraph').run(); else run().clearNodes().setNode('codeBlock', { language: 'bash' }).run() }, children: <><SquareTerminal size={18} /><span>code</span></> })}
          {B({ label: 'Add pictures', act: () => files.current?.click(), children: <ImagePlus size={19} /> })}
          <input ref={files} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { onPictures([...(e.target.files ?? [])]); e.target.value = '' }} />
          <Pop label="Stickers" className="tool" button={<StickerIcon size={18} />}>
            {(close) => <div className="sticker-sheet">{STICKERS.map((n) => <button key={n} type="button" aria-label={`${n} sticker`} onClick={() => { stick(n); close() }}><img src={`/stickers/${n}.svg`} alt="" /></button>)}</div>}
          </Pop>
          <Pop label="Link" className={`tool${s.link ? ' on' : ''}`} keepFocus={false} button={<LinkIcon size={17} />}>
            {(close) => <LinkForm editor={editor} href={s.href} done={close} />}
          </Pop>
        </span>
        <span className="group">
          {B({ label: 'Undo (⌘Z)', off: !s.undo, act: () => run().undo().run(), children: <Undo2 size={18} /> })}
          {B({ label: 'Redo (⇧⌘Z)', off: !s.redo, act: () => run().redo().run(), children: <Redo2 size={18} /> })}
        </span>
      </div>
    </div>
  )
}

function LinkForm({ editor, href, done }: { editor: Editor; href: string; done: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const save = () => {
    const raw = input.current!.value.trim(), marks = penMarks(editor)
    const url = !raw || /^(https?:|mailto:|\/)/i.test(raw) ? raw : `https://${raw}`
    const c = editor.chain().focus()
    if (!url) c.extendMarkRange('link').unsetLink().run()
    else if (editor.state.selection.empty && !href) c.insertContent([{ type: 'text', text: raw, marks: [{ type: 'link', attrs: { href: url } }] }, { type: 'text', text: ' ' }]).command(({ tr }) => { tr.setStoredMarks(marks); return true }).run()
    else c.extendMarkRange('link').setLink({ href: url }).run()
    done()
  }
  return (
    <div className="link-form">
      <input ref={input} autoFocus defaultValue={href} placeholder="paste a web address" aria-label="Web address" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save() } }} />
      <button type="button" onClick={save}>{href ? 'change' : 'add'}</button>
    </div>
  )
}
