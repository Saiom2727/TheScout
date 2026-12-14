import { describe, expect, it } from 'vitest'
import { scheduleRounds } from './schedule'

const first = new Date('2026-12-12T09:00:00Z')
const m = (id: string) => ({ id })
const hhmm = (d: Date | null) => d?.toISOString().slice(11, 16)

describe('scheduleRounds', () => {
  it('days mode: whole rounds share a date', () => {
    const out = scheduleRounds([[[m('a'), m('b')], [m('c')]]], first, { mode: 'days', days: 7 })
    expect(out.map((o) => [o.id, o.round, o.kickoff?.toISOString().slice(0, 10)])).toEqual([
      ['a', 0, '2026-12-12'],
      ['b', 0, '2026-12-12'],
      ['c', 1, '2026-12-19'],
    ])
  })

  it('minutes mode: one match per slot on one pitch, groups interleaved', () => {
    const groupA = [[m('A1'), m('A2')], [m('A3')]]
    const groupB = [[m('B1')], [m('B2'), m('B3')]]
    const out = scheduleRounds([groupA, groupB], first, { mode: 'minutes', minutes: 30, pitches: 1 })
    expect(out.map((o) => `${o.id}@${hhmm(o.kickoff)}`)).toEqual([
      'A1@09:00',
      'B1@09:30',
      'A2@10:00',
      'A3@10:30',
      'B2@11:00',
      'B3@11:30',
    ])
  })

  it('minutes mode: two pitches run two matches per slot', () => {
    const out = scheduleRounds([[[m('a'), m('b'), m('c')]]], first, {
      mode: 'minutes',
      minutes: 20,
      pitches: 2,
    })
    expect(out.map((o) => hhmm(o.kickoff))).toEqual(['09:00', '09:00', '09:20'])
  })

  it('minutes mode: a team never plays two matches in one slot', () => {
    // 3 teams: one match per round, so round 2 would share round 1's slot.
    const g = [[{ id: 'x', t: ['a', 'b'] }], [{ id: 'y', t: ['a', 'c'] }], [{ id: 'z', t: ['b', 'c'] }]]
    const out = scheduleRounds([g], first, { mode: 'minutes', minutes: 20, pitches: 2 }, (p) => p.t)
    expect(out.map((o) => `${o.id}@${hhmm(o.kickoff)}`)).toEqual(['x@09:00', 'y@09:20', 'z@09:40'])
  })

  it('minutes mode: different teams still share a slot', () => {
    const g = [[{ id: 'x', t: ['a', 'b'] }], [{ id: 'y', t: ['c', 'd'] }]]
    const out = scheduleRounds([g], first, { mode: 'minutes', minutes: 20, pitches: 2 }, (p) => p.t)
    expect(out.map((o) => hhmm(o.kickoff))).toEqual(['09:00', '09:00'])
  })

  it('no first kick-off → no times', () => {
    const out = scheduleRounds([[[m('a')]]], null, { mode: 'minutes', minutes: 30, pitches: 1 })
    expect(out[0]!.kickoff).toBeNull()
  })
})
