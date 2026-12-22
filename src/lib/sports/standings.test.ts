import { describe, expect, it } from 'vitest'
import {
  computePlayerStats,
  computeStandings,
  knockoutOptions,
  knockoutSeeds,
  matchWinner,
  roundRobin,
} from './standings'
import type { EventRow, TeamLite } from './types'

const T = (id: string): TeamLite => ({
  id,
  slug: id,
  name: id,
  short_name: null,
  primary_color: '#000000',
  secondary_color: '#ffffff',
  kit_pattern: 'plain',
})
const m = (h: string, a: string, hs: number, as: number, status: 'finished' | 'scheduled' = 'finished') => ({
  status,
  kickoff_at: '2026-01-01T12:00:00Z',
  home_score: hs,
  away_score: as,
  home: { id: h },
  away: { id: a },
})
const rule = { points_win: 3, points_draw: 1, points_loss: 0 }

describe('roundRobin', () => {
  it.each([2, 3, 4, 5, 6, 7, 8])(
    '%i teams: every pair once, nobody plays twice a round, home games balanced',
    (n) => {
      const teams = Array.from({ length: n }, (_, i) => `T${i}`)
      const rounds = roundRobin(teams)
      const pairs = rounds.flat().map(([a, b]) => [a, b].sort().join('-'))
      expect(pairs.length).toBe((n * (n - 1)) / 2)
      expect(new Set(pairs).size).toBe(pairs.length)
      for (const r of rounds) expect(new Set(r.flat()).size).toBe(r.flat().length)
      const home = new Map<string, number>()
      for (const [h] of rounds.flat()) home.set(h, (home.get(h) ?? 0) + 1)
      const counts = teams.map((t) => home.get(t) ?? 0)
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1)
    },
  )

  it('home & away doubles the fixtures with venues swapped', () => {
    const rounds = roundRobin(['A', 'B', 'C', 'D'], true)
    const all = rounds.flat().map(([h, a]) => `${h}>${a}`)
    expect(all.length).toBe(12)
    expect(new Set(all).size).toBe(12)
  })
})

describe('computeStandings', () => {
  it('orders by points, goal difference, goals for', () => {
    const [table] = computeStandings(
      ['A', 'B', 'C'].map((id) => ({ team: T(id), group_label: null })),
      [m('A', 'B', 2, 0), m('B', 'C', 1, 1), m('C', 'A', 3, 1)],
      rule,
    )
    expect(table!.rows.map((r) => `${r.team.id}:${r.points}:${r.goalDiff}:${r.form.join('')}`)).toEqual([
      'C:4:2:DW',
      'A:3:0:WL',
      'B:1:-2:LD',
    ])
  })

  it('ignores unfinished matches and cross-group matches; splits groups', () => {
    const tables = computeStandings(
      [
        { team: T('A'), group_label: 'A' },
        { team: T('B'), group_label: 'A' },
        { team: T('C'), group_label: 'B' },
      ],
      [m('A', 'B', 1, 0), m('A', 'C', 5, 0), m('B', 'A', 9, 0, 'scheduled')],
      rule,
    )
    expect(tables.map((t) => t.group)).toEqual(['A', 'B'])
    expect(tables[0]!.rows[0]!.goalsFor).toBe(1)
    expect(tables[1]!.rows[0]!.played).toBe(0)
  })
})

describe('computePlayerStats', () => {
  const p = (id: string) => ({ id, display_name: id, jersey_number: null, profile_id: null })
  const e = (type: EventRow['type'], scorer: string | null, assist: string | null = null): EventRow => ({
    id: Math.random().toString(),
    match_id: 'm',
    team_id: 't',
    type,
    minute: 1,
    scorer: scorer ? p(scorer) : null,
    assist: assist ? p(assist) : null,
  })

  it('counts goals, penalty goals, assists and cards; own goals are not goals', () => {
    const stats = computePlayerStats([
      e('goal', 'sam', 'will'),
      e('penalty_goal', 'sam'),
      e('own_goal', 'sam'),
      e('yellow_card', 'will'),
      e('red_card', 'will'),
      e('goal', null),
    ])
    const by = Object.fromEntries(stats.map((s) => [s.name, s]))
    expect(by.sam).toMatchObject({ goals: 2, assists: 0 })
    expect(by.will).toMatchObject({ goals: 0, assists: 1, yellow: 1, red: 1 })
  })
})

describe('matchWinner', () => {
  const base = { status: 'finished' as const, home_pens: null, away_pens: null }
  it('decides by score, then penalties', () => {
    expect(matchWinner({ ...base, home_score: 2, away_score: 1 })).toBe('home')
    expect(matchWinner({ ...base, home_score: 1, away_score: 1 })).toBe('draw')
    expect(matchWinner({ ...base, home_score: 1, away_score: 1, home_pens: 3, away_pens: 4 })).toBe('away')
    expect(matchWinner({ ...base, status: 'live', home_score: 3, away_score: 0 })).toBeNull()
  })
})

describe('knockoutSeeds', () => {
  const pairs = (seeds: string[]) => {
    let size = 2
    while (size < seeds.length) size *= 2
    return Array.from({ length: size / 2 }, (_, k) =>
      [seeds[k] ?? 'bye', seeds[size - 1 - k] ?? 'bye'].join(' v '),
    )
  }

  it('two groups, top two: winners meet the other group’s runner-up', () => {
    expect(
      pairs(
        knockoutSeeds(
          [
            ['A1', 'A2', 'A3'],
            ['B1', 'B2', 'B3'],
          ],
          2,
        ),
      ),
    ).toEqual(['A1 v B2', 'B1 v A2'])
  })

  it('four groups, top two: no same-group first-round match', () => {
    const groups = ['A', 'B', 'C', 'D'].map((g) => [`${g}1`, `${g}2`, `${g}3`])
    const seeds = knockoutSeeds(groups, 2)
    expect(seeds.slice(0, 4)).toEqual(['A1', 'B1', 'C1', 'D1'])
    for (const p of pairs(seeds)) expect(p[0]).not.toBe(p.split(' v ')[1]![0])
  })

  it('three groups, top two: byes go to winners and groups stay apart', () => {
    const seeds = knockoutSeeds(
      [
        ['A1', 'A2'],
        ['B1', 'B2'],
        ['C1', 'C2'],
      ],
      2,
    )
    expect(seeds).toHaveLength(6)
    for (const p of pairs(seeds)) {
      const [a, b] = p.split(' v ')
      if (b !== 'bye') expect(a![0]).not.toBe(b![0])
    }
  })

  it('winners only, and short groups are skipped', () => {
    expect(knockoutSeeds([['A1'], ['B1', 'B2']], 2)).toEqual(['A1', 'B1', 'B2'])
    expect(
      knockoutSeeds(
        [
          ['A1', 'A2'],
          ['B1', 'B2'],
        ],
        1,
      ),
    ).toEqual(['A1', 'B1'])
  })
})

describe('knockoutOptions', () => {
  it('one group of 3: top 2 or top 3, never top 4', () => {
    expect(knockoutOptions([3])).toEqual([
      { perGroup: 2, teams: 2 },
      { perGroup: 3, teams: 3 },
    ])
  })
  it('stops at top 8 even with bigger groups', () => {
    expect(knockoutOptions([10, 10]).map((o) => o.perGroup)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })
  it('uneven groups: a smaller group sends all its teams', () => {
    expect(knockoutOptions([4, 3]).at(-1)).toEqual({ perGroup: 4, teams: 7 })
  })
  it('nothing when fewer than 2 teams could go through', () => {
    expect(knockoutOptions([1])).toEqual([])
  })
})
