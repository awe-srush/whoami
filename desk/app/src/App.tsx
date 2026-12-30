import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Board } from './Board'
import { Login } from './Login'
import { PageSheet } from './page/PageSheet'
import { boot, createPage, hush, load, say, useDesk } from './store'
import { pageIn, useHash } from './route'

export function App() {
  const { auth, ready, toast } = useDesk()
  const hash = useHash(), wanted = pageIn(hash)
  const page = useDesk((s) => (wanted ? s.pages[wanted] : undefined))
  // the page stays on screen while it flies back to the board
  const [open, setOpen] = useState<string | null>(null)
  const loading = useRef('')

  useEffect(() => { void boot() }, [])
  // the address on its own opens a fresh page, ready to write
  useEffect(() => { if (ready && !location.hash) location.replace(`#/page/${createPage()}`) }, [ready])
  useEffect(() => {
    if (!ready || !wanted) return
    if (!page || page.trashedAt) { say('That page isn’t on the desk.'); location.replace('#/'); return }
    if (page.loaded) { if (!open || open === wanted) setOpen(wanted) } else if (loading.current !== wanted) {
      loading.current = wanted
      load(wanted).catch((e) => { say((e as Error).message); location.replace('#/') }).finally(() => { loading.current = '' })
    }
  }, [ready, wanted, page, open])

  return <>
    {ready && <Board behind={!!open && wanted === open} />}
    {open && <PageSheet key={open} id={open} closing={wanted !== open} onGone={() => setOpen(null)} />}
    {auth === 'out' && <Login />}
    {toast && <div className="toast" role="status" key={toast.id}><span>{toast.text}</span>
      {toast.action && <button type="button" onClick={() => { toast.action!.run(); hush() }}>{toast.action.label}</button>}
      <button type="button" aria-label="Dismiss" onClick={hush}><X size={15} /></button></div>}
  </>
}
