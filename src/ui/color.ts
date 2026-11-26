/** Up to 3 initials for a badge when there is no logo. */
export function initials(name: string, short?: string | null) {
  if (short && short.trim()) return short.trim().toUpperCase().slice(0, 4)
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0]!.slice(0, 3).toUpperCase()
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

/** WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex: string) {
  const h = hex.replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`Invalid hex colour: ${hex}`)
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** Contrast ratio between two colours (1–21). */
export function contrastRatio(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** Ink or white, whichever has the higher contrast on `background`. */
export function readableOn(background: string) {
  return contrastRatio(background, '#0c0d10') >= contrastRatio(background, '#ffffff') ? '#0c0d10' : '#ffffff'
}
