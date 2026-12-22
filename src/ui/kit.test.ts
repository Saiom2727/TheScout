import { describe, expect, it } from 'vitest'
import { contrastRatio } from './color'
import {
  asKit,
  fitWords,
  kitOf,
  lettering,
  matchKits,
  printOn,
  shirtName,
  trimOf,
  type Kit,
  type Paint,
  type Pattern,
} from './kit'

const colors = (home: Paint, away: Paint) => matchKits(home, away).map((k) => k.color)
const kit = (color: string, second: string, pattern: Pattern): Kit => ({ color, second, pattern })

describe('matchKits', () => {
  it('keeps both colours when they are easy to tell apart', () => {
    expect(colors('#f5b800', '#6d0f2b')).toEqual(['#f5b800', '#6d0f2b'])
  })
  it('puts the away side in white when both are the same dark colour', () => {
    expect(colors('#0b0b0c', '#0b0b0c')).toEqual(['#0b0b0c', '#f1f1ee'])
  })
  it('puts the away side in black when both are light', () => {
    expect(colors('#ffffff', '#f4f4ef')).toEqual(['#ffffff', '#1b1b1e'])
  })
  it('separates near-identical shades', () => {
    expect(colors('#b81c24', '#c02028')[1]).toBe('#f1f1ee')
  })
  it('does not throw on a bad stored colour', () => {
    expect(colors('red', '')).toEqual(['#6b7280', '#f1f1ee'])
  })
  it('keeps patterns when the kits differ', () => {
    const [h, a] = [kit('#b42318', '#ffffff', 'stripes'), kit('#2563eb', '#facc15', 'sash')]
    expect(matchKits(h, a)).toEqual([h, a])
  })
  it('reverses the away kit when that is enough', () => {
    expect(matchKits('#b42318', kit('#b42318', '#facc15', 'hoops'))[1]).toEqual(
      kit('#facc15', '#b42318', 'hoops'),
    )
  })
  it('changes the away kit when both teams share the same two colours', () => {
    const away = kit('#ffffff', '#b42318', 'stripes')
    expect(matchKits(kit('#b42318', '#ffffff', 'stripes'), away)[1]).toEqual(asKit('#f1f1ee'))
  })
})

describe('kitOf and lettering', () => {
  it('reads a team row, and treats an unknown pattern as plain', () => {
    const row = { primary_color: '#b42318', secondary_color: '#ffffff', kit_pattern: 'zebra' }
    expect(kitOf(row)).toEqual(kit('#b42318', '#ffffff', 'plain'))
  })
  it('needs no plate when one lettering colour reads on both', () => {
    expect(lettering(kit('#b42318', '#15224f', 'stripes'))).toEqual({ color: '#ffffff' })
  })
  it('puts lettering on a plate when neither black nor white reads on both', () => {
    expect(lettering(kit('#0b0b0c', '#ffffff', 'stripes'))).toEqual({ color: '#ffffff', plate: '#0b0b0c' })
  })
  it('ignores the second colour of a plain kit', () => {
    expect(lettering(kit('#0b0b0c', '#ffffff', 'plain'))).toEqual({ color: '#ffffff' })
  })
  it('stays readable for every swatch pair', () => {
    const swatches = ['#0c0d10', '#b42318', '#ea580c', '#facc15', '#16a34a', '#0891b2', '#2563eb', '#ffffff']
    for (const a of swatches)
      for (const b of swatches) {
        const { color, plate } = lettering(kit(a, b, 'checks'))
        for (const under of plate ? [plate] : [a, b])
          expect(contrastRatio(color, under)).toBeGreaterThanOrEqual(4.5)
      }
  })
})

describe('trimOf and printOn', () => {
  it.each(['#0b0b0c', '#ffffff', '#f5b800', '#15224f', '#8cc4e6'])('trim stands off %s', (c) => {
    expect(contrastRatio(trimOf(c), c)).toBeGreaterThan(1.5)
  })
  it.each(['#0b0b0c', '#ffffff', '#f5b800', '#15224f', '#6b7280'])('print is readable on %s', (c) => {
    expect(contrastRatio(printOn(c), c)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('shirtName', () => {
  it('uses the surname', () => expect(shirtName('Ravi Kumar Shinde')).toBe('SHINDE'))
  it('uses a single name as is', () => expect(shirtName(' ronaldinho ')).toBe('RONALDINHO'))
  it('keeps the whole name when the surname is an initial', () => expect(shirtName('Om G')).toBe('OM G'))
  it('copes with an empty name', () => expect(shirtName('')).toBe(''))
})

describe('fitWords', () => {
  it('sizes by the longest word', () =>
    expect(fitWords('Viman Nagar', '100cqw', '2rem')).toBe('max(10px, min(2rem, calc((100cqw) / 3.00)))'))
  it('allows for wider capitals', () => expect(fitWords('Nagar', '100cqw', '2rem', true)).toContain('/ 3.70'))
  it('never divides by zero', () =>
    expect(fitWords('', '1px', '2rem')).toBe('max(10px, min(2rem, calc((1px) / 0.60)))'))
})
