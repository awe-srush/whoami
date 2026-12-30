import { useEffect, useRef, useState } from 'react'
import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { Check, Copy, Trash2 } from 'lucide-react'
import { LANGS, langName } from '../../../shared/langs'
import { useSnap } from './snap'

/** Code, in a small terminal window. The name on the bar can be a file name, or anything. */
export function CodeView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const language = node.attrs.language ?? 'plaintext'
  // typed here first: sending every letter through the page would make the caret jump
  const [title, setTitle] = useState<string>(node.attrs.title)
  useEffect(() => setTitle(node.attrs.title), [node.attrs.title])
  const [copied, setCopied] = useState(false)
  const at = () => getPos() ?? 0
  const box = useRef<HTMLDivElement>(null)
  useSnap(box)

  return (
    <NodeViewWrapper ref={box} className="term">
      <div className="term-bar" contentEditable={false}>
        <input className="term-name" value={title} placeholder={language === 'bash' ? 'terminal' : langName(language)} aria-label="Name on the window" maxLength={80} spellCheck={false}
          onChange={(e) => { setTitle(e.target.value); updateAttributes({ title: e.target.value }) }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); editor.chain().focus(at() + 1).run() } }} />
        <select value={language} aria-label="Language" onChange={(e) => { updateAttributes({ language: e.target.value }); editor.commands.focus() }}>
          {LANGS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <button type="button" aria-label="Copy the code" title="Copy" onMouseDown={(e) => e.preventDefault()}
          onClick={() => void navigator.clipboard.writeText(node.textContent).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1400) })}>{copied ? <Check size={15} /> : <Copy size={15} />}</button>
        <button type="button" aria-label="Remove this window" title="Remove" onMouseDown={(e) => e.preventDefault()}
          onClick={() => { const from = at(); editor.chain().focus().deleteRange({ from, to: from + node.nodeSize }).run() }}><Trash2 size={15} /></button>
      </div>
      <pre spellCheck={false}><NodeViewContent<'code'> as="code" /></pre>
    </NodeViewWrapper>
  )
}
