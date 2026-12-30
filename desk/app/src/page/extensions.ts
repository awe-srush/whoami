import { Node, mergeAttributes } from '@tiptap/core'
import type { Extensions } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight'
import { Placeholder } from '@tiptap/extensions'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { MARKERS, PICTURE, STICKERS } from '../../../shared/types'
import { lowlight } from '../../../shared/langs'
import { PhotoView } from './Photo'
import { CodeView } from './CodeWindow'
import { slashMenu } from './slash'

/** A picture, stuck in like a scrapbook photo. */
const Photo = Node.create({
  name: 'photo', group: 'block', atom: true, draggable: true, selectable: true,
  addAttributes: () => ({
    src: { default: null, parseHTML: (el) => el.querySelector('img')?.getAttribute('src'), renderHTML: () => ({}) },
    width: { default: 70, parseHTML: (el) => Math.min(100, Math.max(15, Number(el.getAttribute('data-width')) || 70)), renderHTML: (a) => ({ 'data-width': a.width }) },
    side: { default: 'middle', parseHTML: (el) => el.getAttribute('data-side') ?? 'middle', renderHTML: (a) => ({ 'data-side': a.side }) },
    look: { default: 'plain', parseHTML: (el) => el.getAttribute('data-look') ?? 'plain', renderHTML: (a) => ({ 'data-look': a.look }) },
    caption: { default: '', parseHTML: (el) => el.querySelector('figcaption')?.textContent ?? '', renderHTML: () => ({}) },
    alt: { default: '', parseHTML: (el) => el.querySelector('img')?.getAttribute('alt') ?? '', renderHTML: () => ({}) },
  }),
  // Only pictures the desk already keeps: pasting never pulls one in from another website.
  parseHTML: () => [{ tag: 'figure[data-photo]', getAttrs: (el) => (PICTURE.test(el.querySelector('img')?.getAttribute('src') ?? '') ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) => ['figure', mergeAttributes(HTMLAttributes, { 'data-photo': '' }), ['img', { src: node.attrs.src, alt: node.attrs.alt }], ['figcaption', {}, node.attrs.caption]],
  addNodeView: () => ReactNodeViewRenderer(PhotoView, { className: 'photo-node' }),
})

const Sticker = Node.create({
  name: 'sticker', group: 'inline', inline: true, atom: true, draggable: true, selectable: true,
  addAttributes: () => ({ name: { default: 'heart', parseHTML: (el) => el.getAttribute('data-sticker'), renderHTML: (a) => ({ 'data-sticker': a.name }) } }),
  parseHTML: () => [{ tag: 'img[data-sticker]', getAttrs: (el) => (STICKERS.includes(el.getAttribute('data-sticker') ?? '') ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) => ['img', mergeAttributes(HTMLAttributes, { src: `/stickers/${STICKERS.includes(node.attrs.name) ? node.attrs.name : 'heart'}.svg`, alt: `${node.attrs.name} sticker`, class: 'sticker' })],
})

/** Code, in a small window of its own. */
const Code = CodeBlockLowlight.extend({
  addAttributes() { return { ...this.parent?.(), title: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-title') ?? '', renderHTML: (a: { title: string }) => ({ 'data-title': a.title }) } } },
  addNodeView: () => ReactNodeViewRenderer(CodeView, { className: 'term-node' }),
})

/** Marker pens are named, not coloured, so the website can tone them down at night. */
const Marker = Highlight.extend({
  addAttributes: () => ({ color: {
    default: 'yellow', parseHTML: (el: HTMLElement) => MARKERS.find((m) => el.classList.contains(`hl-${m}`)) ?? 'yellow',
    renderHTML: (a: { color?: string }) => ({ class: `hl-${MARKERS.includes(a.color ?? '') ? a.color : 'yellow'}` }),
  } }),
})

export const buildExtensions = (placeholder: string): Extensions => [
  StarterKit.configure({
    heading: { levels: [2, 3] }, codeBlock: false,
    link: { openOnClick: false, autolink: true, defaultProtocol: 'https', HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' }, isAllowedUri: (url) => /^(https?:|mailto:|\/(?!\/)|#)/i.test(url) },
    dropcursor: { color: '#b5281f', width: 3 },
  }),
  Marker, Code.configure({ lowlight, defaultLanguage: 'bash', enableTabIndentation: true, tabSize: 2 }),
  Placeholder.configure({ placeholder }),
  Photo, Sticker, slashMenu,
]
