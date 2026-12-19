import { describe, expect, it } from 'vitest'
import { clampCrop, INITIAL_CROP, layout, zoomAt, zoomRange } from './crop'

describe('crop geometry', () => {
  it('cover: a landscape photo fills the frame height and centres', () => {
    expect(layout(200, 100, 'cover', INITIAL_CROP)).toEqual({ left: -0.5, top: 0, width: 2, height: 1 })
  })

  it('contain: a landscape logo fits the frame width', () => {
    expect(layout(200, 100, 'contain', INITIAL_CROP)).toEqual({ left: 0, top: 0.25, width: 1, height: 0.5 })
  })

  it('cover: panning stops before an empty edge shows', () => {
    expect(clampCrop(200, 100, 'cover', { zoom: 1, x: 3, y: 3 })).toEqual({ zoom: 1, x: 0.5, y: 0 })
  })

  it('contain: logo centre stays inside the frame, zoom can go below 1', () => {
    expect(clampCrop(100, 100, 'contain', { zoom: 0.1, x: -2, y: 0.2 })).toEqual({
      zoom: 0.3,
      x: -0.5,
      y: 0.2,
    })
  })

  it('zoom range lets a wide logo zoom in far enough to fill', () => {
    expect(zoomRange(300, 100, 'contain').max).toBe(12)
    expect(zoomRange(300, 100, 'cover')).toEqual({ min: 1, max: 4 })
  })

  it('zoomAt keeps the point under the cursor fixed', () => {
    const c = zoomAt(100, 100, 'cover', INITIAL_CROP, 2, 0.25, 0.25)
    // The image point that was at (0.25, 0.25) is still there.
    const before = { x: (0.25 - 0) / 1, y: (0.25 - 0) / 1 }
    const after = { x: (0.25 - c.x) / c.zoom, y: (0.25 - c.y) / c.zoom }
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  })

  it('wide frame: a square photo covers its width, and only pans up and down', () => {
    // 2:1 frame: the square photo is 2 frame-heights tall, as wide as the frame.
    expect(layout(100, 100, 'cover', INITIAL_CROP, 2)).toEqual({ left: 0, top: -0.5, width: 1, height: 2 })
    expect(clampCrop(100, 100, 'cover', { zoom: 1, x: 3, y: 3 }, 2)).toEqual({ zoom: 1, x: 0, y: 0.5 })
  })

  it('wide frame: zoomAt keeps the point under the cursor fixed', () => {
    const c = zoomAt(400, 300, 'cover', INITIAL_CROP, 2, 0.4, 0.2, 1.5)
    expect((0.4 - c.x) / c.zoom).toBeCloseTo(0.4)
    expect((0.2 - c.y) / c.zoom).toBeCloseTo(0.2)
  })
})
