/** A pushpin. */
export const Pin = ({ color = '#d6372b', px = 24 }: { color?: string; px?: number }) =>
  <span className="pin" style={{ '--pin': color, '--px': `${px}px` } as React.CSSProperties} aria-hidden="true" />
export const SHELF_PINS: Record<string, string> = { empirical: '#2f62b5', mindfulness: '#3f8f5a', life: '#e09a1f', '': '#d6372b' }
