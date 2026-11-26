import { describe, expect, it } from 'vitest'
import { isoDateYearsAgo, isValidTimeZone, utcToZonedLocal, zonedLocalToUtc } from './time'

describe('zonedLocalToUtc', () => {
  it.each([
    ['2026-12-01T18:00', 'Asia/Kolkata', '2026-12-01T12:30:00.000Z'],
    ['2026-01-15T15:00', 'Europe/London', '2026-01-15T15:00:00.000Z'], // GMT
    ['2026-07-15T15:00', 'Europe/London', '2026-07-15T14:00:00.000Z'], // BST
    ['2026-07-15T15:00', 'America/New_York', '2026-07-15T19:00:00.000Z'],
    ['2026-07-15T15:00', 'UTC', '2026-07-15T15:00:00.000Z'],
  ])('%s in %s → %s', (local, tz, expected) => {
    expect(zonedLocalToUtc(local, tz)).toBe(expected)
  })

  it('handles the day the clocks change (fixtures either side keep their wall-clock time)', () => {
    // UK clocks go forward on 29 Mar 2026 at 01:00 UTC
    expect(zonedLocalToUtc('2026-03-28T15:00', 'Europe/London')).toBe('2026-03-28T15:00:00.000Z')
    expect(zonedLocalToUtc('2026-03-29T15:00', 'Europe/London')).toBe('2026-03-29T14:00:00.000Z')
  })

  it('rejects malformed input and unknown zones', () => {
    expect(zonedLocalToUtc('2026-07-15 15:00', 'UTC')).toBeNull()
    expect(zonedLocalToUtc('2026-07-15T15:00', 'Mars/Olympus')).toBeNull()
  })
})

describe('utcToZonedLocal', () => {
  it('round-trips with zonedLocalToUtc', () => {
    for (const tz of ['Asia/Kolkata', 'Europe/London', 'America/Los_Angeles']) {
      const local = '2026-10-25T19:45'
      expect(utcToZonedLocal(zonedLocalToUtc(local, tz), tz)).toBe(local)
    }
  })
  it('returns empty for null', () => {
    expect(utcToZonedLocal(null, 'UTC')).toBe('')
  })
})

describe('isValidTimeZone', () => {
  it('accepts IANA zones and rejects junk', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true)
    expect(isValidTimeZone('nope/nope')).toBe(false)
  })
})

describe('isoDateYearsAgo', () => {
  it('subtracts whole years in UTC', () => {
    expect(isoDateYearsAgo(13, new Date('2026-11-27T10:00:00Z'))).toBe('2013-11-27')
  })
})
