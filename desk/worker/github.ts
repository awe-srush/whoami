import { Trouble } from './compose.ts'

/** The few GitHub calls publishing needs. Everything lands in one commit, or not at all. */
export class GitHub {
  api: string; repo: string; branch: string; token: string
  constructor(env: { GITHUB_API: string; GITHUB_REPO: string; GITHUB_BRANCH: string; GITHUB_TOKEN?: string }) {
    if (!env.GITHUB_TOKEN) throw new Trouble('The desk has no GitHub token yet, so it can’t publish. See desk/README.md.', 500)
    this.api = env.GITHUB_API; this.repo = env.GITHUB_REPO; this.branch = env.GITHUB_BRANCH; this.token = env.GITHUB_TOKEN
  }
  async call(path: string, init: { method?: string; body?: unknown; raw?: boolean } = {}): Promise<Response> {
    const r = await fetch(`${this.api}/repos/${this.repo}/${path}`, {
      method: init.method ?? 'GET', body: init.body === undefined ? undefined : JSON.stringify(init.body),
      headers: { authorization: `Bearer ${this.token}`, accept: init.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'user-agent': 'whoami-desk', 'x-github-api-version': '2022-11-28', ...(init.body === undefined ? {} : { 'content-type': 'application/json' }) },
    })
    if (r.status === 401) throw new Trouble('GitHub turned the token away. It has probably expired: make a new one and set it again (desk/README.md).', 502)
    if (r.status === 403) throw new Trouble('The GitHub token isn’t allowed to do that. It needs “Contents: read and write” on this repo.', 502)
    return r
  }
  async json<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
    const r = await this.call(path, init)
    if (!r.ok) throw Object.assign(new Trouble(`GitHub said no (${r.status}). Nothing was published.`, 502), { github: r.status })
    return r.json() as Promise<T>
  }
  async head() {
    const ref = await this.json<{ object: { sha: string } }>(`git/ref/heads/${this.branch}`)
    const commit = await this.json<{ tree: { sha: string } }>(`git/commits/${ref.object.sha}`)
    return { commit: ref.object.sha, tree: commit.tree.sha }
  }
  names = async (tree: string) => (await this.json<{ tree: { path: string }[] }>(`git/trees/${tree}`)).tree.map((t) => t.path)
  async read(path: string, at: string): Promise<string | null> {
    const r = await this.call(`contents/${path}?ref=${at}`, { raw: true })
    if (r.status === 404) return null
    if (!r.ok) throw new Trouble(`GitHub couldn’t hand over ${path} (${r.status}). Nothing was published.`, 502)
    return r.text()
  }
  async folder(path: string, at: string): Promise<string[]> {
    const r = await this.call(`contents/${path}?ref=${at}`)
    if (!r.ok) return []
    const list = await r.json() as { path: string }[]
    return Array.isArray(list) ? list.map((f) => f.path) : []
  }
  blob = async (base64: string) => (await this.json<{ sha: string }>('git/blobs', { method: 'POST', body: { content: base64, encoding: 'base64' } })).sha

  /** files: text to write, {blob} to place, null to delete. Returns false if the branch moved meanwhile. */
  async commit(on: { commit: string; tree: string }, files: Record<string, string | { blob: string } | null>, message: string): Promise<string | false> {
    const tree = Object.entries(files).map(([path, f]) => ({ path, mode: '100644', type: 'blob', ...(typeof f === 'string' ? { content: f } : { sha: f ? f.blob : null }) }))
    const t = await this.json<{ sha: string }>('git/trees', { method: 'POST', body: { base_tree: on.tree, tree } })
    const c = await this.json<{ sha: string }>('git/commits', { method: 'POST', body: { message, tree: t.sha, parents: [on.commit] } })
    const r = await this.call(`git/refs/heads/${this.branch}`, { method: 'PATCH', body: { sha: c.sha, force: false } })
    if (r.status === 422 || r.status === 409) return false
    if (!r.ok) throw new Trouble(`GitHub wouldn’t move the site forward (${r.status}). Nothing was published.`, 502)
    return c.sha
  }
}
