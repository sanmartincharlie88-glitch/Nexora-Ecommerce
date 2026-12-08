/**
 * Tells isolated product photography (an object on a plain studio backdrop) from lifestyle scenes, so product
 * tiles can show the former whole (object-contain on a tile of the backdrop's colour) and crop the latter
 * (object-cover). The API has no field for this, so it is read from the photo: a uniform border means a backdrop.
 */
export type Backdrop = { isolated: true; color: string } | { isolated: false }

const SAMPLE = 32
const RING = 2
const cache = new Map<string, Backdrop>()

/** Same URL at different widths is the same photo. */
const keyOf = (url: string) => url.split('?')[0]

export function cachedBackdrop(url: string | null | undefined): Backdrop | undefined {
  return url ? cache.get(keyOf(url)) : undefined
}

/**
 * Pixels can only be read from same-origin images or CDNs that send CORS headers (Unsplash does). Other hosts are
 * left alone: requesting them in CORS mode could make the image fail to load at all.
 */
export function canInspect(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url, window.location.href)
    return parsed.origin === window.location.origin || parsed.hostname === 'images.unsplash.com'
  } catch {
    return false
  }
}

/** Classifies a loaded image and caches the answer per photo. Never throws: unreadable images count as scenes. */
export function detectBackdrop(image: HTMLImageElement, url: string): Backdrop {
  const key = keyOf(url)
  const known = cache.get(key)
  if (known) return known
  let result: Backdrop = { isolated: false }
  try {
    const canvas = document.createElement('canvas')
    canvas.width = SAMPLE
    canvas.height = SAMPLE
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (context && image.naturalWidth > 0) {
      context.drawImage(image, 0, 0, SAMPLE, SAMPLE)
      result = classifyBorder(context.getImageData(0, 0, SAMPLE, SAMPLE).data, SAMPLE)
    }
  } catch {
    // Tainted canvas or undecodable image: keep the safe default (cover).
  }
  cache.set(key, result)
  return result
}

type Rgb = [number, number, number]

const mean = (pixels: Rgb[]): Rgb => {
  const sum: Rgb = [0, 0, 0]
  for (const pixel of pixels) for (let c = 0; c < 3; c++) sum[c] += pixel[c]
  return sum.map((value) => value / pixels.length) as Rgb
}
const distance = (a: Rgb, b: Rgb) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]))

/** Exported for tests. `data` is RGBA for a size × size image. */
export function classifyBorder(data: ArrayLike<number>, size: number): Backdrop {
  const edges: Rgb[][] = [[], [], [], []] // top, right, bottom, left
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const pixel: Rgb = [data[i], data[i + 1], data[i + 2]]
      if (y < RING) edges[0].push(pixel)
      if (x >= size - RING) edges[1].push(pixel)
      if (y >= size - RING) edges[2].push(pixel)
      if (x < RING) edges[3].push(pixel)
    }
  }
  const border = edges.flat()
  const average = mean(border)
  // Uniform overall, no edge drifting towards another colour (a horizon, a wall meeting a floor), and almost no
  // pixels that stand out (the product itself touching the frame).
  const spread = border.reduce((sum, pixel) => sum + distance(pixel, average), 0) / border.length
  const drift = Math.max(...edges.map((edge) => distance(mean(edge), average)))
  const outliers = border.filter((pixel) => distance(pixel, average) > 30).length / border.length
  if (spread < 9 && drift < 16 && outliers < 0.05) {
    return { isolated: true, color: `rgb(${average.map(Math.round).join(' ')})` }
  }
  return { isolated: false }
}
