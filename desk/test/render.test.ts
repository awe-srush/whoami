import { test } from 'node:test'
import assert from 'node:assert/strict'
import { render, safeHref } from '../worker/render.ts'
import type { DocNode } from '../shared/types.ts'

const p = (...content: DocNode[]): DocNode => ({ type: 'paragraph', content })
const t = (text: string, ...marks: [string, object?][]): DocNode => ({ type: 'text', text, marks: marks.map(([type, attrs]) => ({ type, attrs: attrs as Record<string, unknown> })) })
const html = (...content: DocNode[]) => render({ type: 'doc', content }, (id) => ({ src: `x/${id}`, width: 4, height: 3 })).html

test('words are escaped, never run', () => {
  assert.equal(html(p(t('<script>alert(1)</script> & "x"'))), '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;</p>')
})
test('only safe links survive', () => {
  for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,x', '//evil.com', '/\\evil.com', 'vbscript:x', '']) assert.equal(safeHref(bad), null, bad)
  assert.equal(safeHref('/finding-bugs'), '/finding-bugs')
  assert.equal(html(p(t('x', ['link', { href: 'javascript:alert(1)' }]))), '<p>x</p>')
  assert.equal(html(p(t('x', ['link', { href: 'https://a.b/?"q' }]))), '<p><a href="https://a.b/?%22q" target="_blank" rel="noreferrer">x</a></p>')
  assert.equal(html(p(t('x', ['link', { href: '/blog' }]))), '<p><a href="/blog">x</a></p>')
})
test('neighbours share one tag', () => {
  const l: [string, object] = ['link', { href: '/a' }]
  assert.equal(html(p(t('a ', l), t('b', ['bold'], l), t(' c'))), '<p><a href="/a">a <strong>b</strong></a> c</p>')
})
test('made-up attributes and nodes are dropped', () => {
  assert.equal(html(p(t('x', ['highlight', { color: '"><b>' }]))), '<p><mark class="hl-yellow">x</mark></p>')
  assert.equal(html({ type: 'iframe', attrs: { src: 'x' }, content: [p(t('kept'))] }), '<p>kept</p>')
  assert.equal(html(p({ type: 'sticker', attrs: { name: '../../x' } }, t('a'))), '<p>a</p>')
  assert.equal(html({ type: 'photo', attrs: { src: 'https://evil.com/x.png' } }), '')
  assert.match(html({ type: 'photo', attrs: { src: `/api/images/${'a'.repeat(24)}.jpg`, look: 'x"', side: 'y', width: '60%;x', caption: '<b>' } }), /data-look="plain" data-side="middle" style="--w: 60%"><img src="x\/a{24}\.jpg" alt="&lt;b&gt;" width="4" height="3"/)
})
test('code keeps its spacing, is coloured and escaped', () => {
  const out = html({ type: 'codeBlock', attrs: { language: 'python', title: 'a<b.py' }, content: [t('def f():\n    return "<x>"\n')] })
  assert.match(out, /<span class="term-name">a&lt;b\.py<\/span>/)
  assert.match(out, /<span class="hljs-keyword">def<\/span>/)
  assert.match(out, /:\n    <span class="hljs-keyword">return<\/span> <span class="hljs-string">&quot;&lt;x&gt;&quot;<\/span><\/code><\/pre>/)
  assert.match(html({ type: 'codeBlock', attrs: { language: 'nope' }, content: [t('x')] }), /<span class="term-name">plain<\/span>/)
})
test('headings make a contents list with unique ids', () => {
  const h = (text: string, level = 2): DocNode => ({ type: 'heading', attrs: { level }, content: [t(text)] })
  const out = render({ type: 'doc', content: [h('Why?'), h('Why?'), h('Comments'), h('small', 3), p()] }, () => null)
  assert.deepEqual(out.toc.map((x) => x.id), ['why', 'why-2', 'comments-2'])
  assert.match(out.html, /<h3>small<\/h3>$/)
})
test('lists read cleanly', () => {
  assert.equal(html({ type: 'bulletList', content: [{ type: 'listItem', content: [p(t('a')), { type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [p(t('b'))] }] }] }] }), '<ul><li>a<ol start="3"><li>b</li></ol></li></ul>')
})
