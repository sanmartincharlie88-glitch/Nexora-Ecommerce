import { describe, expect, it } from 'vitest'
import { classifyBorder } from './imageBackdrop'

const SIZE = 32

/** Builds RGBA pixels for a SIZE × SIZE image from a colour function. */
function image(colour: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [r, g, b] = colour(x, y)
      data.set([r, g, b, 255], (y * SIZE + x) * 4)
    }
  }
  return data
}

const centre = (x: number, y: number) => x > 8 && x < 24 && y > 8 && y < 24

describe('classifyBorder', () => {
  it('treats a product on a plain studio backdrop as isolated and reports the backdrop colour', () => {
    const data = image((x, y) => (centre(x, y) ? [40, 90, 60] : [245, 245, 244]))
    expect(classifyBorder(data, SIZE)).toEqual({ isolated: true, color: 'rgb(245 245 244)' })
  })

  it('tolerates the slight noise of a real backdrop', () => {
    const data = image((x, y) => (centre(x, y) ? [0, 0, 0] : [240 + ((x * 7 + y * 3) % 6), 240, 238]))
    expect(classifyBorder(data, SIZE).isolated).toBe(true)
  })

  it('treats a scene whose edges change colour (wall meeting floor) as lifestyle', () => {
    const data = image((_, y) => (y < SIZE / 2 ? [235, 232, 228] : [120, 85, 60]))
    expect(classifyBorder(data, SIZE)).toEqual({ isolated: false })
  })

  it('treats a product that touches the frame as lifestyle', () => {
    const data = image((x, y) => (x > 20 && y > 4 && y < 28 ? [20, 20, 20] : [250, 250, 250]))
    expect(classifyBorder(data, SIZE).isolated).toBe(false)
  })
})
