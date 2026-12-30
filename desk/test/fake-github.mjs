// A stand-in for GitHub's API, backed by a real git repository, plus the website it would build.
// node test/fake-github.mjs <repo dir> [port]   ->  API on /api, website on /
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
const [repo, port = 8799] = process.argv.slice(2)
const git = (args, input) => execFileSync('git', ['-C', repo, ...args], { input, maxBuffer: 1 << 28 })
const text = (args, input) => git(args, input).toString().trim()
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }
let index = 0
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c)
  const url = new URL(req.url, 'http://x'), send = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'access-control-allow-origin': '*' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)) }
  try {
    const m = /^\/api\/repos\/[\w-]+\/[\w-]+\/(.*)$/.exec(url.pathname)
    if (!m) {
      const want = decodeURIComponent(url.pathname.slice(1)) || 'index.html'
      for (const f of [want, `${want}.html`]) try { return send(200, git(['show', `main:${f}`]), TYPES[f.split('.').pop()] ?? 'text/plain') } catch { /* next */ }
      return send(404, 'Page not found', 'text/html')
    }
    if (req.headers.authorization !== 'Bearer test-token') return send(401, { message: 'Bad credentials' })
    if (!req.headers['user-agent']) return send(403, { message: 'UA required' })
    const path = m[1], body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null, key = `${req.method} ${path.split('/').slice(0, 2).join('/')}`
    if (key === 'GET git/ref') return send(200, { object: { sha: text(['rev-parse', path.replace('git/ref/', 'refs/')]) } })
    if (key === 'GET git/commits') return send(200, { tree: { sha: text(['rev-parse', `${path.split('/')[2]}^{tree}`]) } })
    if (key === 'GET git/trees') return send(200, { tree: text(['ls-tree', '--name-only', path.split('/')[2]]).split('\n').map((p) => ({ path: p })) })
    if (path.startsWith('contents/') && req.method === 'GET') {
      const at = `${url.searchParams.get('ref')}:${path.slice(9)}`
      let kind; try { kind = text(['cat-file', '-t', at]) } catch { return send(404, { message: 'Not Found' }) }
      if (kind === 'tree') return send(200, text(['ls-tree', '--name-only', at]).split('\n').filter(Boolean).map((n) => ({ path: `${path.slice(9)}/${n}` })))
      return req.headers.accept.includes('raw') ? send(200, git(['cat-file', 'blob', at]), 'text/plain') : send(200, { path: path.slice(9) })
    }
    if (key === 'POST git/blobs') return send(201, { sha: text(['hash-object', '-w', '--stdin'], Buffer.from(body.content, body.encoding)) })
    if (key === 'POST git/trees') {
      const env = { ...process.env, GIT_INDEX_FILE: `/tmp/fake-gh-${process.pid}-${++index}` }, g = (a, input) => execFileSync('git', ['-C', repo, ...a], { env, input }).toString().trim()
      g(['read-tree', body.base_tree])
      for (const f of body.tree) {
        if (f.sha === null) { try { git(['cat-file', '-e', `${body.base_tree}:${f.path}`]) } catch { return send(422, { message: 'GitRPC::BadObjectState' }) } g(['update-index', '--index-info'], `0 ${'0'.repeat(40)}\t${f.path}\n`); continue }
        g(['update-index', '--add', '--cacheinfo', `${f.mode},${f.sha ?? text(['hash-object', '-w', '--stdin'], f.content)},${f.path}`])
      }
      return send(201, { sha: g(['write-tree']) })
    }
    if (key === 'POST git/commits') return send(201, { sha: text(['-c', 'user.name=desk', '-c', 'user.email=desk@test', 'commit-tree', body.tree, ...body.parents.flatMap((p) => ['-p', p]), '-m', body.message]) })
    if (key === 'PATCH git/refs') {
      const ref = `refs/${path.split('/').slice(2).join('/')}`
      try { git(['merge-base', '--is-ancestor', ref, body.sha]) } catch { return send(422, { message: 'Update is not a fast forward' }) }
      git(['update-ref', ref, body.sha]); return send(200, { ref })
    }
    send(404, { message: `Not Found: ${key}` })
  } catch (e) { console.error(e); send(500, { message: String(e) }) }
}).listen(Number(port), '127.0.0.1', () => console.log(`fake GitHub and website on ${port}`))
