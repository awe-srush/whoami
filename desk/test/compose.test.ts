import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { addBook, composePost, madeFrom, numberFor, postsOn, removeBook } from '../worker/compose.ts'

const site = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')
const blog = site('blog.html'), post = site('the-case-of-the-vanishing-memory.html')
const e = { id: 'abc12345', slug: 'sitting-still', title: 'Sitting & $1 Still', blurb: 'A "quiet" one.', shelf: 'mindfulness', date: '2026-12-29', number: 3 }
const body = { html: '<p>hello $& there</p>', toc: [{ id: 'one', text: 'One & two' }] }

test('reads the real blog page', () => {
  const posts = postsOn(blog)
  assert.ok(posts.length >= 2)
  assert.equal(posts.find((p) => p.slug === 'finding-bugs-that-dont-crash')?.title, "Finding Bugs That Don't Crash")
  assert.equal(numberFor(posts, 'new'), Math.max(...posts.map((p) => p.number)) + 1)
  assert.equal(numberFor(posts, 'finding-bugs-that-dont-crash'), 2)
})
test('builds a post from the real design', () => {
  const html = composePost(post, e, body)
  assert.match(html, /<title>Sitting &amp; \$1 Still \| Srushti Chaukhande<\/title>/)
  assert.match(html, /<p class="post-meta"><span class="tag">mindfulness<\/span><span>December 2026<\/span><span class="num">Blog #3<\/span><\/p>/)
  assert.match(html, /<div class="prose">\n<p>hello \$& there<\/p>\n {8}<\/div>\n\n {8}<section class="comments-section"/)
  assert.equal(html.match(/class="toc-link/g)?.length, 3)
  assert.ok(!/vanishing|memory leak/i.test(html), 'nothing left over from the template post')
  assert.equal(madeFrom(html), 'abc12345')
  assert.equal(madeFrom(post), null)
  assert.equal(composePost(html, { ...e, id: 'other123' }, body).match(/desk-page/g)?.length, 1)
})
test('refuses when the design no longer matches', () => {
  assert.throws(() => composePost(post.replace('class="prose"', 'class="words"'), e, body), /can't find its body/)
})
test('shelves a book, keeps it in place on edits, moves it, removes it', () => {
  const one = addBook(blog, e)
  assert.equal(postsOn(one).length, postsOn(blog).length + 1)
  assert.match(one, /id="posts-mindfulness">\s*<li><a class="book book--ink" href="\/sitting-still"[\s\S]*?<\/a><\/li>\s*<\/ul>/)
  const two = addBook(one, { ...e, slug: 'later', title: 'Later', number: 4 })
  const edited = addBook(two, { ...e, title: 'New name' })
  const order = (h: string) => postsOn(h).map((p) => p.slug).filter((s) => ['later', 'sitting-still'].includes(s))
  assert.deepEqual(order(two), ['later', 'sitting-still'])
  assert.deepEqual(order(edited), ['later', 'sitting-still'])
  const moved = addBook(edited, { ...e, shelf: 'life' })
  assert.equal(moved.match(/href="\/sitting-still"/g)?.length, 1)
  assert.match(moved.slice(moved.indexOf('id="posts-life"')), /sitting-still/)
  assert.equal(removeBook(one, 'sitting-still').replace(/\s+/g, ''), blog.replace(/\s+/g, ''))
})
