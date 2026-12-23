/** Telling two teams' shirts apart on a match poster (pure and unit-tested). */
import { luminance } from '@/ui/color'

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

/** How different two colours look, 0–~765 ("redmean" weighted distance). */
function distance(a: string, b: string) {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  const r = (r1 + r2) / 2
  return Math.sqrt(
    (2 + r / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - r) / 256) * (b1 - b2) ** 2,
  )
}

/** The away shirt: the team's colour, or white/black when the two sides would look alike. */
export function awayColor(home: string, away: string) {
  if (distance(home, away) >= 110) return away
  return luminance(home) > 0.4 ? '#1b1b1e' : '#f1f1ee'
}
