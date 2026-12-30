import { useLayoutEffect } from 'react'
import type { RefObject } from 'react'

/** Things that aren't text rarely end on a line. Top up the space below so the words after them land on the dots again. */
export function useSnap(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      const line = parseFloat(getComputedStyle(el).getPropertyValue('--line')) || 30, top = parseFloat(getComputedStyle(el).marginTop) || 0
      const want = `${line - ((el.offsetHeight + top) % line || line) + line}px`
      if (el.style.marginBottom !== want) el.style.marginBottom = want
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref])
}
