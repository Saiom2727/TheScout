/**
 * Team logo tiles. A saved logo is a flat, opaque square: the crest on a
 * background the uploader picked, so it looks the same in light and dark mode
 * and is shown edge to edge (see TeamBadge). This module decides the trim and
 * the background; the cropper draws it.
 */

export type LogoBackground = 'auto' | 'white' | 'black' | 'team'

export type LogoAnalysis = {
  /** Visible pixels' bounding box, for trimming empty margins (null: nothing visible). */
  bounds: { x: number; y: number; width: number; height: number } | null
  /** The image's own background colour when its edge is opaque all round (a JPG logo, a photo). */
  edgeColor: string | null
  /** Its visible pixels are mostly light (a white wordmark): it needs a dark tile. */
  light: boolean
}

export const LOGO_WHITE = '#ffffff'
export const LOGO_BLACK = '#0c0d10'
/** How much of the tile a transparent crest fills at first (the rest is an even margin). */
export const LOGO_FILL = 0.76

const VISIBLE = 16 // alpha above this counts as part of the logo
const OPAQUE = 240 // alpha above this counts as a solid background

const hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** Looks at RGBA pixels (row-major, `width`×`height`) of an uploaded logo. */
export function analyseLogo(data: Uint8ClampedArray, width: number, height: number): LogoAnalysis {
  const at = (x: number, y: number) => (y * width + x) * 4

  // Its own background? Walk the outer edge.
  let edge = 0
  let solid = 0
  let r = 0
  let g = 0
  let b = 0
  const sample = (x: number, y: number) => {
    edge++
    const i = at(x, y)
    if (data[i + 3]! > OPAQUE) {
      solid++
      r += data[i]!
      g += data[i + 1]!
      b += data[i + 2]!
    }
  }
  for (let x = 0; x < width; x++) {
    sample(x, 0)
    if (height > 1) sample(x, height - 1)
  }
  for (let y = 1; y < height - 1; y++) {
    sample(0, y)
    if (width > 1) sample(width - 1, y)
  }
  const edgeColor = edge && solid / edge > 0.9 ? hex(r / solid, g / solid, b / solid) : null

  // Bounding box and brightness of the visible pixels.
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  let lum = 0
  let weight = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = at(x, y)
      const a = data[i + 3]!
      if (a <= VISIBLE) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      const w = a / 255
      lum += (w * (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!)) / 255
      weight += w
    }
  }
  return {
    bounds: x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 },
    edgeColor,
    light: weight > 0 && lum / weight > 0.6,
  }
}

/** The tile colour for a background choice. */
export function logoBackground(choice: LogoBackground, logo: LogoAnalysis, teamColor: string): string {
  if (choice === 'white') return LOGO_WHITE
  if (choice === 'black') return LOGO_BLACK
  if (choice === 'team') return teamColor
  return logo.edgeColor ?? (logo.light ? LOGO_BLACK : LOGO_WHITE)
}
