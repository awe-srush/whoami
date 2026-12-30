import { useEffect, useImperativeHandle, useState } from 'react'
import type { Ref } from 'react'
import { Extension } from '@tiptap/core'
import type { Editor } from '@tiptap/core'
import { PluginKey } from '@tiptap/pm/state'
import { ReactRenderer } from '@tiptap/react'
import { Suggestion } from '@tiptap/suggestion'
import type { SuggestionProps } from '@tiptap/suggestion'
import { BookOpen, Code2, Heading2, Heading3, ImagePlus, List, ListOrdered, Minus, Quote, SquareTerminal } from 'lucide-react'
import { useDesk } from '../store'

/** The ink and style in use at the cursor. */
export const penMarks = (editor: Editor) => (editor.state.storedMarks ?? editor.state.selection.$from.marks()).filter((m) => m.type.name !== 'link')
/** The picture button listens for this. */
export const PICTURES = 'desk:pictures'

type Chain = ReturnType<Editor['chain']>
interface Item { key: string; label: string; hint?: string; words: string; icon: React.ReactNode; act: (c: Chain, editor: Editor) => Chain }

// clearNodes: big things step out of a quote or list instead of getting stuck inside it
const THINGS: Item[] = [
  { key: 'terminal', label: 'terminal window', words: 'terminal code shell bash command', icon: <SquareTerminal size={17} />, act: (c) => c.clearNodes().setNode('codeBlock', { language: 'bash' }) },
  { key: 'code', label: 'code window', words: 'code python file snippet', icon: <Code2 size={17} />, act: (c) => c.clearNodes().setNode('codeBlock', { language: 'python' }) },
  { key: 'h2', label: 'heading', hint: 'joins the contents list', words: 'heading section title h2', icon: <Heading2 size={17} />, act: (c) => c.clearNodes().setNode('heading', { level: 2 }) },
  { key: 'h3', label: 'smaller heading', words: 'smaller subheading heading h3', icon: <Heading3 size={17} />, act: (c) => c.clearNodes().setNode('heading', { level: 3 }) },
  { key: 'picture', label: 'picture', words: 'picture photo image', icon: <ImagePlus size={17} />, act: (c) => { window.setTimeout(() => window.dispatchEvent(new Event(PICTURES))); return c } },
  { key: 'quote', label: 'quote', words: 'quote blockquote', icon: <Quote size={16} />, act: (c) => c.toggleBlockquote() },
  { key: 'bullets', label: 'bullets', words: 'bullets list unordered', icon: <List size={17} />, act: (c) => c.toggleBulletList() },
  { key: 'numbers', label: 'numbers', words: 'numbers list ordered', icon: <ListOrdered size={17} />, act: (c) => c.toggleOrderedList() },
  { key: 'divider', label: 'wavy line', words: 'wavy line divider rule', icon: <Minus size={17} />, act: (c) => c.clearNodes().setHorizontalRule() },
]

function find(query: string): Item[] {
  const q = query.trim().toLowerCase()
  const things = THINGS.filter((t) => !q || t.words.split(' ').some((w) => w.startsWith(q)) || t.label.startsWith(q))
    .sort((a, b) => Number(b.label.startsWith(q)) - Number(a.label.startsWith(q)))
  const posts: Item[] = useDesk.getState().posts.filter((p) => !q || p.title.toLowerCase().includes(q)).slice(0, q ? 5 : 2).map((p) => ({
    key: `post-${p.slug}`, label: p.title, hint: 'link to this post', words: '', icon: <BookOpen size={16} />,
    act: (c, editor) => { const marks = penMarks(editor); return c.insertContent([{ type: 'text', text: p.title, marks: [{ type: 'link', attrs: { href: `/${p.slug}` } }] }, { type: 'text', text: ' ' }]).command(({ tr }) => { tr.setStoredMarks(marks); return true }) },
  }))
  return [...things, ...posts].slice(0, 11)
}

interface Handle { key: (e: KeyboardEvent) => boolean }
function SlashList({ items, command, query, ref }: SuggestionProps<Item, Item> & { ref?: Ref<Handle> }) {
  const [at, setAt] = useState(0)
  useEffect(() => setAt(0), [query])
  const pick = (i: number) => { const item = items[i]; if (item) command(item) }
  useImperativeHandle(ref, () => ({
    key: (e) => {
      if (!items.length || e.isComposing) return false
      if (e.key === 'ArrowDown') { setAt((a) => (a + 1) % items.length); return true }
      if (e.key === 'ArrowUp') { setAt((a) => (a + items.length - 1) % items.length); return true }
      if (e.key === 'Enter' || e.key === 'Tab') { pick(Math.min(at, items.length - 1)); return true }
      return false
    },
  }))
  if (!items.length) return null // nothing by that name: she's just writing a slash
  return (
    <div className="slash" role="listbox" aria-label="Put something here">
      {items.map((item, i) => (
        <button key={item.key} role="option" aria-selected={i === at} type="button" onMouseMove={() => setAt(i)} onMouseDown={(e) => { e.preventDefault(); pick(i) }}>
          {item.icon}<span>{item.label}</span>{item.hint && <small>{item.hint}</small>}
        </button>
      ))}
    </div>
  )
}

/** Type "/" for a code window, a heading, a picture, or a link to another post. */
export const slashMenu = Extension.create({
  name: 'slash',
  addProseMirrorPlugins() {
    return [Suggestion<Item, Item>({
      editor: this.editor, char: '/', allowSpaces: true, pluginKey: new PluginKey('slash'), decorationClass: 'slash-query',
      // "and/or", "5 / 6", dates and file paths are writing, not asking
      shouldShow: ({ query }) => !/^\s|\/|^\d/.test(query) && query.length <= 30,
      allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
      items: ({ query }) => find(query),
      command: ({ editor, range, props }) => { props.act(editor.chain().focus().deleteRange(range), editor).run() },
      render: () => {
        let list: ReactRenderer<Handle> | null = null, unmount: (() => void) | undefined
        return {
          onStart: (props) => { list = new ReactRenderer(SlashList, { props, editor: props.editor }); unmount = props.mount(list.element as HTMLElement) },
          onUpdate: (props) => list?.updateProps(props),
          onKeyDown: ({ event }) => list?.ref?.key(event) ?? false,
          onExit: () => { unmount?.(); list?.destroy(); list = null },
        }
      },
    })]
  },
})
