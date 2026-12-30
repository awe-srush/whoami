import { useEffect, useRef, useState } from 'react'
import { NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { Trash2 } from 'lucide-react'
import { LOOKS, SIDES } from '../../../shared/types'
import { useSnap } from './snap'

export function PhotoView({ node, updateAttributes, deleteNode, selected, editor, getPos }: NodeViewProps) {
  const { src, width, side, look, caption, alt } = node.attrs
  const box = useRef<HTMLDivElement>(null)
  useSnap(box)
  // typed here first: sending every letter through the page would make the caret jump
  const [words, setWords] = useState<string>(caption), [says, setSays] = useState<string>(alt)
  useEffect(() => setWords(caption), [caption])
  useEffect(() => setSays(alt), [alt])
  const [live, setLive] = useState<number | null>(null)

  const stretch = (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation()
    const grip = e.currentTarget as HTMLElement
    grip.setPointerCapture(e.pointerId)
    const sheet = editor.view.dom.clientWidth, from = e.clientX, start = box.current!.offsetWidth
    const pull = side === 'middle' ? 2 : side === 'right' ? -1 : 1
    let w = width
    const move = (m: PointerEvent) => { w = Math.round(Math.min(100, Math.max(15, ((start + (m.clientX - from) * pull) / sheet) * 100))); setLive(w) }
    const up = () => { grip.removeEventListener('pointermove', move); setLive(null); updateAttributes({ width: w }) }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('lostpointercapture', up, { once: true })
  }
  const choose = () => { const pos = getPos(); if (pos !== undefined) editor.commands.setNodeSelection(pos) }
  const onward = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); const pos = getPos(); if (pos !== undefined) editor.chain().focus().setTextSelection(pos + 1 + node.nodeSize).run() } }

  return (
    <NodeViewWrapper ref={box} className={`photo${selected ? ' chosen' : ''}`} data-look={look} data-side={side} style={{ width: `${live ?? width}%` }}>
      <img src={src} alt={alt || caption || 'a picture'} data-drag-handle draggable onClick={choose} />
      {(caption || selected || look === 'polaroid') && (
        <input className="caption" value={words} placeholder={selected ? 'write a caption…' : ''} aria-label="Caption" maxLength={300} onKeyDown={onward}
          onChange={(e) => { setWords(e.target.value); updateAttributes({ caption: e.target.value }) }} />
      )}
      {selected && <>
        <div className="photo-tools" contentEditable={false} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault() }}>
          {LOOKS.map((v) => <button key={v} type="button" aria-pressed={look === v} onClick={() => updateAttributes({ look: v })}>{v}</button>)}
          <i />
          {SIDES.map((v) => <button key={v} type="button" aria-pressed={side === v} onClick={() => updateAttributes({ side: v })}>{v}</button>)}
          <i />
          <button type="button" aria-label="Remove picture" onClick={() => deleteNode()}><Trash2 size={15} /></button>
          <input value={says} placeholder="describe it for people who can’t see it" aria-label="Description for people who can’t see the picture" maxLength={300} onKeyDown={onward}
            onChange={(e) => { setSays(e.target.value); updateAttributes({ alt: e.target.value }) }} />
        </div>
        <span className={`grip ${side === 'right' ? 'on-left' : ''}`} onPointerDown={stretch} title="drag to resize" />
      </>}
    </NodeViewWrapper>
  )
}
