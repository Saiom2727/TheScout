import { describe, expect, it } from 'vitest'
import type { EventRow } from '@/lib/sports/types'
import { runningScores } from './running-score'

const ev = (id: string, team_id: string, minute: number | null, type: EventRow['type'] = 'goal') => ({
  id,
  team_id,
  minute,
  type,
})
const match = (home_score: number, away_score: number) => ({ home_score, away_score, home: { id: 'h' } })

describe('runningScores', () => {
  it('counts up in minute order, own goals for the other side', () => {
    const r = runningScores(
      [
        ev('c', 'h', 80, 'own_goal'),
        ev('a', 'h', 5),
        ev('b', 'h', 30, 'penalty_goal'),
        ev('y', 'a', 31, 'yellow_card'),
      ],
      match(2, 1),
    )
    expect(Object.fromEntries(r!)).toEqual({ a: '1–0', b: '2–0', c: '2–1' })
  })
  it('gives nothing when a goal has no minute', () => {
    expect(runningScores([ev('a', 'h', null)], match(1, 0))).toBeNull()
  })
  it('gives nothing when goals are missing from the log', () => {
    expect(runningScores([ev('a', 'h', 5)], match(2, 0))).toBeNull()
  })
  it('gives nothing without goals', () => {
    expect(runningScores([], match(0, 0))).toBeNull()
  })
})
