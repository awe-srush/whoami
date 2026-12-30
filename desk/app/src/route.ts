import { useSyncExternalStore } from 'react'

export const pageIn = (hash: string) => /^#\/page\/([a-z0-9]+)$/.exec(hash)?.[1] ?? null
export const useHash = () => useSyncExternalStore((cb) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb) }, () => location.hash)
/** Where a page should fly out from: the card that was clicked. */
export const flight: { from: DOMRect | null } = { from: null }
export function openPage(id: string, from: DOMRect | null = null) { flight.from = from; location.hash = `#/page/${id}` }
export const toBoard = () => { location.hash = '#/' }
