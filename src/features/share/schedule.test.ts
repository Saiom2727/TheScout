import { describe, expect, it } from 'vitest'
import type { MatchStatus } from '@/lib/sports/types'
import { matchDays, NO_DATE, pickDay, splitEvenly } from './schedule'

const m = (id: string, kickoff_at: string | null, status: MatchStatus = 'scheduled') => ({
  id,
  kickoff_at,
  status,
})
const ids = (days: ReturnType<typeof matchDays<ReturnType<typeof m>>>) =>
  days.map((d) => [d.key, d.matches.map((x) => x.id).join('')])

describe('matchDays', () => {
  it('groups by the day in the tournament timezone, not UTC', () => {
    const list = [m('a', '2026-12-26T19:00:00Z'), m('b', '2026-12-26T10:00:00Z')]
    expect(ids(matchDays(list, 'Asia/Kolkata'))).toEqual([
      ['2026-12-26', 'b'],
      ['2026-12-27', 'a'],
    ])
    expect(ids(matchDays(list, 'UTC'))).toEqual([['2026-12-26', 'ba']])
  })

  it('keeps played matches on a day that is still going, and drops finished days', () => {
    const list = [
      m('a', '2026-12-25T10:00:00Z', 'finished'),
      m('b', '2026-12-26T10:00:00Z', 'finished'),
      m('c', '2026-12-26T11:00:00Z', 'live'),
      m('d', '2026-12-26T12:00:00Z'),
    ]
    expect(ids(matchDays(list, 'UTC'))).toEqual([['2026-12-26', 'bcd']])
  })

  it('leaves out postponed and cancelled matches, and puts undated ones last', () => {
    const list = [
      m('a', null),
      m('b', '2026-12-26T10:00:00Z', 'postponed'),
      m('c', '2026-12-26T11:00:00Z', 'cancelled'),
      m('d', '2026-12-27T12:00:00Z'),
    ]
    expect(ids(matchDays(list, 'UTC'))).toEqual([
      ['2026-12-27', 'd'],
      [NO_DATE, 'a'],
    ])
  })
})

describe('pickDay', () => {
  const days = ['2026-12-20', '2026-12-27', NO_DATE].map((key) => ({ key, matches: [] }))
  it('uses the day asked for, else the next one, else what there is', () => {
    expect(pickDay(days, '2026-12-20', '2026-12-23')?.key).toBe('2026-12-20')
    expect(pickDay(days, 'nonsense', '2026-12-23')?.key).toBe('2026-12-27')
    expect(pickDay(days, undefined, '2027-01-01')?.key).toBe(NO_DATE)
    expect(pickDay(days.slice(0, 2), undefined, '2027-01-01')?.key).toBe('2026-12-20')
    expect(pickDay([], undefined, '2026-12-23')).toBeUndefined()
  })
})

describe('splitEvenly', () => {
  const sizes = (n: number, per: number) =>
    splitEvenly(
      Array.from({ length: n }, (_, i) => i),
      per,
    ).map((p) => p.length)
  it('fills cards evenly and loses nothing', () => {
    expect(sizes(9, 9)).toEqual([9])
    expect(sizes(10, 9)).toEqual([5, 5])
    expect(sizes(20, 6)).toEqual([5, 5, 5, 5])
    expect(sizes(7, 3)).toEqual([3, 2, 2])
    expect(splitEvenly([1, 2, 3, 4, 5], 2).flat()).toEqual([1, 2, 3, 4, 5])
  })
})
