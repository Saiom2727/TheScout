import { contrastRatio, luminance, readableOn } from './color'

/**
 * A team's kit: its colours and pattern, and what follows from them (trim,
 * lettering, away kits). Pure and unit-tested; drawn by Fabric, Shirt,
 * TeamBadge and the share cards.
 */

/**
 * Where the second colour goes, as an SVG path on a 100×100 square that is
 * stretched over whatever is being drawn. The names are also a check constraint
 * on teams.kit_pattern.
 */
export const PATTERNS = {
  plain: { label: 'Plain', path: '' },
  stripes: { label: 'Stripes', path: 'M14.3 0H28.6V100H14.3ZM42.9 0H57.1V100H42.9ZM71.4 0H85.7V100H71.4Z' },
  pinstripes: {
    label: 'Pinstripes',
    path: [10, 20, 30, 40, 50, 60, 70, 80, 90].map((x) => `M${x - 0.8} 0h1.6V100h-1.6Z`).join(''),
  },
  hoops: { label: 'Hoops', path: 'M0 20H100V40H0ZM0 60H100V80H0Z' },
  halves: { label: 'Halves', path: 'M50 0H100V100H50Z' },
  quarters: { label: 'Quarters', path: 'M50 0H100V50H50ZM0 50H50V100H0Z' },
  sash: { label: 'Sash', path: 'M0 0H24L100 76V100H76L0 24Z' },
  band: { label: 'Chest band', path: 'M0 34H100V62H0Z' },
  centre: { label: 'Centre stripe', path: 'M36 0H64V100H36Z' },
  checks: {
    label: 'Checks',
    path: Array.from({ length: 18 }, (_, i) => {
      const row = Math.floor(i / 3)
      const x = ((i % 3) * 2 + ((row + 1) % 2)) * 16.667
      return `M${x.toFixed(2)} ${(row * 16.667).toFixed(2)}h16.67v16.67h-16.67Z`
    }).join(''),
  },
} as const

export type Pattern = keyof typeof PATTERNS
export const PATTERN_NAMES = Object.keys(PATTERNS) as [Pattern, ...Pattern[]]

export type Kit = { color: string; second: string; pattern: Pattern }
/** What the drawing components take: one flat colour, or a team's whole kit. */
export type Paint = string | Kit

/** The kit in a teams row. */
export const kitOf = (team: {
  primary_color: string
  secondary_color: string
  kit_pattern: string
}): Kit => ({
  color: team.primary_color,
  second: team.secondary_color,
  pattern: team.kit_pattern in PATTERNS ? (team.kit_pattern as Pattern) : 'plain',
})

export const asKit = (paint: Paint): Kit =>
  typeof paint === 'string' ? { color: paint, second: paint, pattern: 'plain' } : paint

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
export function trimOf(paint: Paint) {
  const c = safe(asKit(paint).color)
  return luminance(c) < 0.03 ? mix(c, '#ffffff', 0.24) : mix(c, '#000000', luminance(c) > 0.7 ? 0.78 : 0.5)
}

const BLACK_PRINT = '#0b0b0c'
const WHITE_PRINT = '#ffffff'

/**
 * Lettering for a kit: black or white, whichever reads better across both
 * colours. When neither does (black and white stripes), it goes on a solid
 * `plate` of the main colour, like the number panel on a real striped shirt.
 */
export function lettering(paint: Paint): { color: string; plate?: string } {
  const kit = asKit(paint)
  const main = safe(kit.color)
  if (kit.pattern === 'plain') return { color: readableOn(main) }
  const second = safe(kit.second)
  const worst = (ink: string) => Math.min(contrastRatio(ink, main), contrastRatio(ink, second))
  const best = worst(BLACK_PRINT) >= worst(WHITE_PRINT) ? BLACK_PRINT : WHITE_PRINT
  return worst(best) >= 4.5 ? { color: best } : { color: readableOn(main), plate: main }
}

export const printOn = (paint: Paint) => lettering(paint).color

/**
 * Style for lettering on a kit. The plate, when needed, spreads `room` past the
 * element as a shadow, so it never moves the layout.
 */
export function printStyle(paint: Paint, room = '0.3em'): React.CSSProperties {
  const { color, plate } = lettering(paint)
  return plate ? { color, background: plate, boxShadow: `0 0 0 ${room} ${plate}` } : { color }
}

/** The same for big score numbers: an outline instead of a plate, so the pattern stays in view. */
export function numberStyle(paint: Paint): React.CSSProperties {
  const { color, plate } = lettering(paint)
  return plate ? { color, WebkitTextStroke: `0.1em ${plate}`, paintOrder: 'stroke fill' } : { color }
}

/** How different two colours look, 0–~765 ("redmean" weighted distance). */
function distance(a: string, b: string) {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  const r = (r1 + r2) / 2
  return Math.sqrt(
    (2 + r / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - r) / 256) * (b1 - b2) ** 2,
  )
}

const CLOSE = 110

/**
 * The two kits for a match. When they'd be hard to tell apart, the away side
 * changes, as it would on the pitch: its own colours the other way round if that
 * is enough, otherwise plain white or black.
 */
export function matchKits(home: Paint, away: Paint): [Kit, Kit] {
  const tidy = (p: Paint): Kit => {
    const k = asKit(p)
    return { ...k, color: safe(k.color), second: safe(k.second) }
  }
  const h = tidy(home)
  const a = tidy(away)
  const apart = (x: Kit) =>
    distance(h.color, x.color) >= CLOSE &&
    // Red with white stripes v white with red stripes: different main colours, same look.
    !(
      h.pattern !== 'plain' &&
      x.pattern !== 'plain' &&
      distance(h.color, x.second) < CLOSE &&
      distance(h.second, x.color) < CLOSE
    )
  if (apart(a)) return [h, a]
  const reversed = { ...a, color: a.second, second: a.color }
  if (a.pattern !== 'plain' && apart(reversed)) return [h, reversed]
  return [h, asKit(luminance(h.color) > 0.4 ? DARK_KIT : LIGHT_KIT)]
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
