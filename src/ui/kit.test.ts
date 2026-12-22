import { describe, expect, it } from 'vitest'
import { contrastRatio } from './color'
import { fitWords, matchKits, printOn, shirtName, trimOf } from './kit'

describe('matchKits', () => {
  it('keeps both colours when they are easy to tell apart', () => {
    expect(matchKits('#f5b800', '#6d0f2b')).toEqual(['#f5b800', '#6d0f2b'])
  })
  it('puts the away side in white when both are the same dark colour', () => {
    expect(matchKits('#0b0b0c', '#0b0b0c')).toEqual(['#0b0b0c', '#f1f1ee'])
  })
  it('puts the away side in black when both are light', () => {
    expect(matchKits('#ffffff', '#f4f4ef')).toEqual(['#ffffff', '#1b1b1e'])
  })
  it('separates near-identical shades', () => {
    expect(matchKits('#b81c24', '#c02028')[1]).toBe('#f1f1ee')
  })
  it('does not throw on a bad stored colour', () => {
    expect(matchKits('red', '')).toEqual(['#6b7280', '#f1f1ee'])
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
