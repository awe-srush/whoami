// End-to-end checks against a local desk (see README, "Testing"). node test/api.mjs <wrangler log> <bare repo> <state dir>
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const [log, repo, state] = process.argv.slice(2), D = 'http://localhost:8788'
const git = (...a) => execFileSync('git', ['-C', repo, ...a]).toString()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
class Browser {
  jar = {}; ip = `10.0.0.${Math.ceil(Math.random() * 250)}`
  async go(path, { method = 'GET', body, origin = D, raw } = {}) {
    const r = await fetch(D + path, { method, headers: { ...(origin && method !== 'GET' ? { origin } : {}), cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: raw ?? (body && JSON.stringify(body)) })
    for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(c); if (v) this.jar[k] = v; else delete this.jar[k]; this.lastCookie = c }
    const text = await r.text(); let json; try { json = JSON.parse(text) } catch { /* html */ }
    return { status: r.status, json, text, headers: r.headers }
  }
}
const codeFrom = () => { const files = [...readFileSync(log, 'utf8').matchAll(/(\/\S+\.txt)/g)].map((m) => m[1]); return /^(\d{4}) (\d{4})/.exec(readFileSync(files.at(-1), 'utf8')).slice(1).join('') }
// two hours pass, as far as the login limits know
const later = () => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--persist-to', state, '--command', 'UPDATE attempts SET created_at = created_at - 7200000'], { cwd: new URL('..', import.meta.url), stdio: 'ignore' })
const check = async (name, fn) => { await fn(); console.log('ok  ', name) }

const me = new Browser(), thief = new Browser(), id = 'testpage' + Date.now().toString(36)
const page = (over = {}) => ({ base: 0, title: 'A <quiet> page', doc: { type: 'doc', content: [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'First' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }] }, shelf: 'life', blurb: 'One line.', slug: '', date: '2026-12-29', ...over })

await check('nothing is readable or writable without signing in', async () => {
  for (const [m, p] of [['GET', '/api/pages'], ['GET', `/api/pages/${id}`], ['PUT', `/api/pages/${id}`], ['DELETE', `/api/pages/${id}`], ['POST', `/api/pages/${id}/publish`], ['POST', '/api/images'], ['GET', `/api/images/${'a'.repeat(24)}.png`], ['GET', `/preview/${id}`], ['GET', '/api/posts'], ['POST', '/api/logout']])
    assert.equal((await thief.go(p, { method: m, body: m === 'PUT' ? page() : m === 'POST' ? {} : undefined })).status, 401, `${m} ${p}`)
})
await check('another website can’t trigger anything', async () => {
  assert.equal((await thief.go('/api/login/send', { method: 'POST', origin: 'https://srushtichaukhande.dev' })).status, 403)
  assert.equal((await thief.go('/api/login/send', { method: 'POST', origin: null })).status, 403)
})
let code
later()
await check('a code is sent, and only to the configured address', async () => {
  const r = await me.go('/api/login/send', { method: 'POST', body: { to: 'thief@evil.com', email: 'thief@evil.com' } })
  assert.equal(r.status, 200, r.text); await wait(400)
  assert.match(me.lastCookie, /HttpOnly; Secure; SameSite=Strict/)
  assert.ok(!r.text.includes('@')); assert.ok(!readFileSync(log, 'utf8').includes('thief@evil.com'))
  code = codeFrom()
})
await check('asking again straight away is refused', async () => assert.equal((await me.go('/api/login/send', { method: 'POST' })).status, 429))
await check('the right code is useless in another browser', async () => assert.equal((await thief.go('/api/login/verify', { method: 'POST', body: { code } })).status, 401))
await check('five wrong guesses at once burn the code, and no more than five count', async () => {
  const wrong = String((Number(code) + 1) % 1e8).padStart(8, '0')
  const all = await Promise.all(Array.from({ length: 9 }, () => me.go('/api/login/verify', { method: 'POST', body: { code: wrong } })))
  assert.equal(all.filter((r) => /Not that one/.test(r.text)).length, 5)
  assert.equal((await me.go('/api/login/verify', { method: 'POST', body: { code } })).status, 401)
})
await check('a fresh code signs in, once', async () => {
  later()
  assert.equal((await me.go('/api/login/send', { method: 'POST' })).status, 200); await wait(400)
  const attempt = { ...me.jar }; code = codeFrom()
  const r = await me.go('/api/login/verify', { method: 'POST', body: { code: `${code.slice(0, 4)} ${code.slice(4)}` } })
  assert.equal(r.status, 200, r.text); assert.ok(me.jar['__Host-desk'])
  const again = new Browser(); again.jar = attempt
  assert.equal((await again.go('/api/login/verify', { method: 'POST', body: { code } })).status, 401)
  assert.equal((await me.go('/api/pages')).status, 200)
})
await check('an older window can’t overwrite newer words', async () => {
  assert.equal((await me.go(`/api/pages/${id}`, { method: 'PUT', body: page() })).json.rev, 1)
  assert.equal((await me.go(`/api/pages/${id}`, { method: 'PUT', body: page({ base: 1, title: 'Newer' }) })).json.rev, 2)
  for (const base of [0, 1]) { const r = await me.go(`/api/pages/${id}`, { method: 'PUT', body: page({ base, title: 'Older' }) }); assert.equal(r.status, 409); assert.equal(r.json.page.title, 'Newer') }
})
await check('bad saves are refused', async () => {
  for (const over of [{ date: '2026-13-01' }, { shelf: 'x' }, { doc: 'hi' }, { title: 'x'.repeat(301) }, { base: -1 }]) assert.equal((await me.go(`/api/pages/${id}`, { method: 'PUT', body: page({ base: 2, ...over }) })).status, 400, JSON.stringify(over))
})
let src
await check('only real pictures are kept', async () => {
  assert.equal((await me.go('/api/images', { method: 'POST', raw: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>') })).status, 415)
  assert.equal((await me.go('/api/images', { method: 'POST', raw: Buffer.concat([Buffer.from('GIF8'), Buffer.alloc(60)]) })).status, 415)
  const jpg = readFileSync(new URL('../../assets/srushti-portrait.jpg', import.meta.url))
  const r = await me.go('/api/images', { method: 'POST', raw: jpg }); assert.equal(r.status, 200, r.text); src = r.json.src
  const got = await fetch(D + src, { headers: { cookie: `__Host-desk=${me.jar['__Host-desk']}` } })
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), jpg)
  assert.equal((await thief.go(src)).status, 401)
})
const before = git('rev-parse', 'main').trim(), blog0 = git('show', 'main:blog.html')
const publish = async (over = {}, pics = [src.split('/').pop()]) => {
  const now = (await me.go(`/api/pages/${id}`)).json
  const { rev } = (await me.go(`/api/pages/${id}`, { method: 'PUT', body: page({ base: now.rev, ...over }) })).json
  const blobs = {}; for (const p of pics) blobs[p] = (await me.go(`/api/images/${p}/send`, { method: 'POST' })).json.sha
  return me.go(`/api/pages/${id}/publish`, { method: 'POST', body: { rev, blobs } })
}
const withPic = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }, { type: 'photo', attrs: { src, look: 'polaroid', side: 'left', width: 50, caption: 'me' } }] }
await check('publishing over an existing page of the site is refused', async () => {
  for (const slug of ['studio', 'blog', 'index', 'assets', 'finding-bugs-that-dont-crash']) { const r = await publish({ slug }, []); assert.equal(r.status, 409, slug); assert.match(r.json.error, /already something/) }
  assert.equal(git('rev-parse', 'main').trim(), before)
})
await check('publishing is one commit: the post, its picture, its book', async () => {
  const r = await publish({ title: 'A <quiet> page', doc: withPic }); assert.equal(r.status, 200, r.text)
  assert.equal(r.json.slug, 'a-quiet-page'); assert.equal(r.json.number, 3); assert.equal(r.json.isNew, true)
  assert.equal(git('rev-list', '--count', `${before}..main`).trim(), '1')
  assert.deepEqual(git('diff', '--name-only', before, 'main').trim().split('\n'), ['a-quiet-page.html', `assets/posts/a-quiet-page/${src.split('/').pop()}`, 'blog.html'])
  const html = git('show', 'main:a-quiet-page.html'); assert.match(html, /A &lt;quiet&gt; page/); assert.match(html, /data-look="polaroid" data-side="left"/)
  assert.ok(execFileSync('git', ['-C', repo, 'show', `main:assets/posts/a-quiet-page/${src.split('/').pop()}`]).equals(readFileSync(new URL('../../assets/srushti-portrait.jpg', import.meta.url))))
})
await check('updating keeps its address and number, and clears out unused pictures', async () => {
  const r = await publish({ title: 'Renamed', slug: 'elsewhere' }, []); assert.equal(r.status, 200, r.text)
  assert.equal(r.json.slug, 'a-quiet-page'); assert.equal(r.json.number, 3); assert.equal(r.json.isNew, false)
  assert.equal(git('ls-tree', '-r', '--name-only', 'main', 'assets/posts').trim(), '')
  assert.equal(git('show', 'main:blog.html').match(/href="\/a-quiet-page"/g).length, 1)
})
await check('a published page can’t be binned by accident', async () => assert.equal((await me.go(`/api/pages/${id}`, { method: 'DELETE' })).status, 409))
await check('the preview runs as a stranger', async () => {
  const r = await me.go(`/preview/${id}`); assert.equal(r.status, 200, r.text)
  assert.match(r.headers.get('content-security-policy'), /^sandbox allow-scripts/); assert.ok(!r.headers.get('content-security-policy').includes('allow-same-origin'))
  assert.match(r.text, /Renamed/); assert.ok(!/goatcounter|comments\.js/.test(r.text))
})
await check('taking it down leaves the site as it was', async () => {
  const r = await me.go(`/api/pages/${id}/unpublish`, { method: 'POST', body: {} }); assert.equal(r.status, 200, r.text)
  assert.equal(git('diff', '--stat', before, 'main', '--', '.', ':!blog.html').trim(), '')
  assert.equal(git('show', 'main:blog.html').replace(/\s+/g, ''), blog0.replace(/\s+/g, ''))
})
await check('bin and back', async () => {
  assert.equal((await me.go(`/api/pages/${id}`, { method: 'DELETE' })).status, 200)
  assert.equal((await me.go(`/api/pages/${id}/restore`, { method: 'POST' })).status, 200)
  await me.go(`/api/pages/${id}`, { method: 'DELETE' })
})
await check('signing out closes the door', async () => {
  const old = { ...me.jar }; assert.equal((await me.go('/api/logout', { method: 'POST' })).status, 200)
  const b = new Browser(); b.jar = old; assert.equal((await b.go('/api/pages')).status, 401)
})
