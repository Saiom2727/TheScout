import { describe, expect, it } from 'vitest'
import { contrastRatio, initials, readableOn } from './color'

describe('initials', () => {
  it.each([
    ['Riverside FC', null, 'RF'],
    ['Kingsway Football Academy Under Nineteens', null, 'KFA'],
    ['Arsenal', null, 'ARS'],
    ['Riverside FC', 'rfc', 'RFC'],
    ['   ', null, '?'],
  ])('%s (short %s) → %s', (name, short, expected) => {
    expect(initials(name, short)).toBe(expected)
  })
})

describe('contrast', () => {
  it('matches the WCAG reference value for black on white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
  })

  it.each([
    ['#d4ff3a', '#0c0d10'], // volt → ink text
    ['#ffffff', '#0c0d10'],
    ['#facc15', '#0c0d10'],
    ['#0c0d10', '#ffffff'],
    ['#2563eb', '#ffffff'],
    ['#e11d48', '#ffffff'],
  ])('readableOn(%s) → %s', (bg, expected) => {
    expect(readableOn(bg)).toBe(expected)
  })

  it('always picks a text colour with at least 3:1 contrast', () => {
    for (let i = 0; i < 4096; i += 7) {
      const hex = `#${i
        .toString(16)
        .padStart(3, '0')
        .split('')
        .map((c) => c + c)
        .join('')}`
      expect(contrastRatio(hex, readableOn(hex))).toBeGreaterThanOrEqual(3)
    }
  })

  it('rejects invalid colours', () => {
    expect(() => readableOn('red')).toThrow(/Invalid hex/)
  })
})
