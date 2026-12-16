import { describe, expect, it } from 'vitest'
import type { EventType } from '@/lib/sports/types'
import { groupScorers, scorerLines, teamScorers } from './scorers'

describe('groupScorers', () => {
  it('keeps every goal: seven unknown goals become one line, not six', () => {
    const goals = Array.from({ length: 7 }, () => ({ name: null, tag: '' as const, minute: null }))
    expect(groupScorers(goals)).toEqual(['Unknown scorer ×7'])
  })

  it('groups a scorer’s minutes and marks penalties and own goals', () => {
    expect(
      groupScorers([
        { name: 'Ana', tag: '', minute: 40 },
        { name: 'Bo', tag: ' (P)', minute: 9 },
        { name: 'Ana', tag: '', minute: 12 },
        { name: 'Ana', tag: '', minute: null },
        { name: 'Cy', tag: ' (OG)', minute: null },
      ]),
    ).toEqual(['Ana 12′, 40′ +1', 'Bo (P) 9′', 'Cy (OG)'])
  })
})

describe('scorerLines', () => {
  it('fits, or shows how many are hidden', () => {
    expect(scorerLines(['a', 'b'], 3)).toEqual(['a', 'b'])
    expect(scorerLines(['a', 'b', 'c', 'd', 'e'], 3)).toEqual(['a', 'b', '+3 more'])
  })
})

describe('teamScorers', () => {
  it('takes one side’s goals, credits own goals to the other side and ignores cards', () => {
    const ev = (team_id: string, type: EventType, name: string, minute: number) => ({
      team_id,
      type,
      minute,
      scorer: { id: name, display_name: name, jersey_number: null, profile_id: null },
    })
    const events = [
      ev('h', 'goal', 'Ana', 12),
      ev('h', 'yellow_card', 'Bea', 20),
      ev('h', 'own_goal', 'Bea', 30),
      ev('a', 'penalty_goal', 'Cat', 70),
      ev('a', 'penalty_miss', 'Cat', 80),
    ]
    expect(teamScorers(events, 'h')).toEqual(['Ana 12′'])
    expect(teamScorers(events, 'a')).toEqual(['Bea (OG) 30′', 'Cat (P) 70′'])
  })
})
