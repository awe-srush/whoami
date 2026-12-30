import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** A button with a scrap of paper that opens under it. */
export function Pop({ button, label, className = '', keepFocus = true, children }: {
  button: ReactNode; label: string; className?: string; keepFocus?: boolean; children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState({ left: 0, top: 0 })
  const anchor = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const a = anchor.current!.getBoundingClientRect(), p = panel.current!
      const left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, a.left + a.width / 2 - p.offsetWidth / 2))
      const below = a.bottom + 8
      setAt({ left, top: below + p.offsetHeight > innerHeight - 8 ? Math.max(8, a.top - p.offsetHeight - 8) : below })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open])

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !anchor.current?.contains(t)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); if (!keepFocus) anchor.current?.focus() } }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true) }
  }, [open, keepFocus])

  return <>
    <button ref={anchor} type="button" className={className} aria-label={label} title={label} aria-expanded={open}
      onMouseDown={(e) => { if (keepFocus) e.preventDefault() }} onClick={() => setOpen(!open)}>{button}</button>
    {open && createPortal(
      <div ref={panel} className="pop" style={at} role="dialog" aria-label={label}
        onMouseDown={(e) => { if (keepFocus && !(e.target as HTMLElement).closest('input')) e.preventDefault() }}>{children(() => setOpen(false))}</div>, document.body)}
  </>
}
