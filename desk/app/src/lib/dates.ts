const two = (n: number) => String(n).padStart(2, '0')
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }
/** A local date, never shifted by time zones. */
const toDate = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d) }
const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-US', o); return (day: string) => f.format(toDate(day)) }
export const weekday = fmt({ weekday: 'long' })
export const longDate = fmt({ day: 'numeric', month: 'long', year: 'numeric' })
export const monthOf = fmt({ month: 'long', year: 'numeric' })

export function since(ms: number) {
  const min = Math.round((Date.now() - ms) / 60_000)
  if (min < 2) return 'just now'
  if (min < 60) return `${min} minutes ago`
  if (min < 60 * 24) return `${Math.round(min / 60)} hour${min < 90 ? '' : 's'} ago`
  const days = Math.round(min / 1440)
  return days === 1 ? 'yesterday' : days < 45 ? `${days} days ago` : new Date(ms).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}
