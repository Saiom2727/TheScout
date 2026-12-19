import { describe, expect, it } from 'vitest'
import { analyseLogo, LOGO_BLACK, LOGO_WHITE, logoBackground } from './logo'

/** A w×h RGBA image filled by `px(x, y)`. */
function image(w: number, h: number, px: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(px(x, y), (y * w + x) * 4)
  return data
}

const inBox = (x: number, y: number) => x >= 3 && x <= 6 && y >= 2 && y <= 5

describe('analyseLogo', () => {
  it('transparent dark crest: trimmed to its pixels, white tile', () => {
    const data = image(10, 10, (x, y) => (inBox(x, y) ? [20, 33, 61, 255] : [0, 0, 0, 0]))
    const logo = analyseLogo(data, 10, 10)
    expect(logo).toEqual({ bounds: { x: 3, y: 2, width: 4, height: 4 }, edgeColor: null, light: false })
    expect(logoBackground('auto', logo, '#123456')).toBe(LOGO_WHITE)
  })

  it('transparent white wordmark: dark tile', () => {
    const data = image(10, 10, (x, y) => (inBox(x, y) ? [255, 255, 255, 255] : [0, 0, 0, 0]))
    const logo = analyseLogo(data, 10, 10)
    expect(logo.light).toBe(true)
    expect(logoBackground('auto', logo, '#123456')).toBe(LOGO_BLACK)
  })

  it('logo on its own solid background: keeps that colour, nothing to trim', () => {
    const data = image(10, 10, (x, y) => (inBox(x, y) ? [255, 90, 31, 255] : [0, 0, 0, 255]))
    const logo = analyseLogo(data, 10, 10)
    expect(logo.edgeColor).toBe('#000000')
    expect(logo.bounds).toEqual({ x: 0, y: 0, width: 10, height: 10 })
    expect(logoBackground('auto', logo, '#123456')).toBe('#000000')
  })

  it('an explicit choice wins over auto', () => {
    const logo = analyseLogo(
      image(4, 4, () => [0, 0, 0, 255]),
      4,
      4,
    )
    expect(logoBackground('white', logo, '#123456')).toBe(LOGO_WHITE)
    expect(logoBackground('black', logo, '#123456')).toBe(LOGO_BLACK)
    expect(logoBackground('team', logo, '#123456')).toBe('#123456')
  })

  it('fully transparent image: no bounds', () => {
    expect(
      analyseLogo(
        image(4, 4, () => [0, 0, 0, 0]),
        4,
        4,
      ).bounds,
    ).toBeNull()
  })
})
