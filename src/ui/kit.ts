import { luminance, readableOn } from './color'

/**
 * Shirt colours worked out from the one colour a team stores. Pure and
 * unit-tested; drawn by Fabric and Shirt.
 */

const NEUTRAL = '#6b7280'
const LIGHT_KIT = '#f1f1ee'
const DARK_KIT = '#1b1b1e'

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
const safe = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? hex : NEUTRAL)

function mix(hex: string, into: string, amount: number) {
  const b = rgb(into)
  return `#${rgb(hex)
    .map((c, i) =>
      Math.round(c + (b[i]! - c) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** Collar, cuffs and side panels: the shirt colour, darker (lighter on a near-black shirt). */
export function trimOf(color: string) {
  const c = safe(color)
  return luminance(c) < 0.03 ? mix(c, '#ffffff', 0.24) : mix(c, '#000000', luminance(c) > 0.7 ? 0.78 : 0.5)
}

/** Black or white lettering, whichever reads better on the shirt. */
export const printOn = (color: string) => readableOn(safe(color))

/** How different two colours look, 0–~765 ("redmean" weighted distance). */
function distance(a: string, b: string) {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  const r = (r1 + r2) / 2
  return Math.sqrt(
    (2 + r / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - r) / 256) * (b1 - b2) ** 2,
  )
}

/**
 * The two shirt colours for a match. When they'd be hard to tell apart, the away
 * side changes into a plain white or black kit, as it would on the pitch.
 */
export function matchKits(home: string, away: string): [string, string] {
  const h = safe(home)
  const a = safe(away)
  if (distance(h, a) >= 110) return [h, a]
  return [h, luminance(h) > 0.4 ? DARK_KIT : LIGHT_KIT]
}

/** Name for the back of a shirt: the surname, or the full name when that's a single letter. */
export function shirtName(displayName: string) {
  const words = displayName.trim().split(/\s+/)
  const last = words.at(-1) ?? ''
  return (last.length > 1 ? last : words.join(' ')).toUpperCase()
}

/**
 * Font size that keeps a name's longest word on one line: `max` for short words,
 * smaller for long ones, never under 10px. `width` is the room there is, as a CSS
 * length; `caps` allows for the wider letters when the name prints in capitals.
 */
export function fitWords(name: string, width: string, max: string, caps = false) {
  const longest = Math.max(
    1,
    ...name
      .trim()
      .split(/\s+/)
      .map((w) => w.length),
  )
  // Average letter width of heavy Inter Tight, in ems.
  const ems = longest * (caps ? 0.74 : 0.6)
  return `max(10px, min(${max}, calc((${width}) / ${ems.toFixed(2)})))`
}
