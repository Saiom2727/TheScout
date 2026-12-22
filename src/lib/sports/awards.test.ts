import { describe, expect, it } from 'vitest'
import { suggestChampion, tournamentAwards } from './awards'
import type { EventRow, TeamLite } from './types'

const team = (id: string): TeamLite => ({
  id,
  slug: id,
  name: id,
  short_name: null,
  primary_color: '#000000',
  secondary_color: '#ffffff',
  kit_pattern: 'plain',
})
const T = { a: team('a'), b: team('b'), c: team('c'), d: team('d') }
const m = (home: string, away: string, hs: number, as: number, round: number | null = null) => ({
  status: 'finished' as const,
  home_score: hs,
  away_score: as,
  home_pens: null,
  away_pens: null,
  bracket_round: round,
  home: { id: home },
  away: { id: away },
})
const goal = (id: string, team: string, name: string, type: EventRow['type'] = 'goal'): EventRow => ({
  id: Math.random().toString(),
  match_id: 'm',
  team_id: team,
  type,
  minute: null,
  scorer: { id, display_name: name, jersey_number: null, profile_id: null },
  assist: null,
})

describe('tournamentAwards', () => {
  const matches = [m('a', 'b', 3, 0, 1), m('c', 'd', 1, 1, 1), m('a', 'c', 2, 1, 2)]

  it('totals, golden boot with ties, best attack and defence, runner-up from the final', () => {
    const events = [
      goal('p1', 'a', 'Ana'),
      goal('p1', 'a', 'Ana'),
      goal('p2', 'c', 'Cy'),
      goal('p2', 'c', 'Cy'),
    ]
    const awards = tournamentAwards(Object.values(T), matches, events, 'a', 4)
    expect(awards.played).toBe(3)
    expect(awards.goals).toBe(8)
    expect(awards.goldenBoot.map((r) => r.name).sort()).toEqual(['Ana', 'Cy'])
    expect(awards.bestAttack?.team.id).toBe('a')
    expect(awards.bestDefence?.team.id).toBe('a')
    expect(awards.runnerUp?.id).toBe('c')
  })

  it('no runner-up without a bracket, and no golden boot without goals', () => {
    const awards = tournamentAwards(Object.values(T), [m('a', 'b', 0, 0)], [], 'a', null)
    expect(awards.runnerUp).toBeNull()
    expect(awards.goldenBoot).toEqual([])
  })
})

describe('suggestChampion', () => {
  it('final winner for brackets, table top otherwise', () => {
    expect(suggestChampion([m('a', 'b', 3, 0, 1), m('a', 'c', 0, 2, 2)], null, 4)).toBe('c')
    // Only the semi-finals are in: no champion yet.
    expect(suggestChampion([m('a', 'b', 3, 0, 1)], null, 4)).toBeNull()
    expect(suggestChampion([], 'b', null)).toBe('b')
  })
})
