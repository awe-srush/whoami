import { api } from '../store'

const LONGEST = 1800, BIGGEST = 1_300_000
const encode = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((yes, no) => c.toBlob((b) => (b ? yes(b) : no(new Error('That picture could not be read.'))), type, q))

/** Redraw a picture at a sensible size. This also drops anything hidden in the file, like where a photo was taken. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file // redrawing would stop it moving
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file) } catch { throw new Error(/hei[cf]/i.test(file.type + file.name) ? 'This browser can’t open iPhone HEIC photos. Export it as JPG, or use Safari.' : 'That picture could not be read.') }
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  for (let k = Math.min(1, LONGEST / Math.max(bmp.width, bmp.height)); ; k *= 0.8) {
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k))
    // screenshots stay crisp as PNG when that's small enough
    if (file.type === 'image/png') { g.drawImage(bmp, 0, 0, c.width, c.height); const png = await encode(c, 'image/png'); if (png.size <= BIGGEST) return png }
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height)
    const jpg = await encode(c, 'image/jpeg', 0.86)
    if (jpg.size <= BIGGEST) return jpg
  }
}

export async function keepPicture(file: File): Promise<string> {
  return (await api<{ src: string }>('/api/images', { method: 'POST', body: await shrink(file) })).src
}
