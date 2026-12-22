import type { EventRow, MatchRow } from '@/lib/sports/types'

const GOALS = ['goal', 'penalty_goal', 'own_goal']

/**
 * The score after each goal, by event id ("2–1"). Null unless every goal is
 * logged with a minute, because otherwise the order, or the total, is a guess.
 */
export function runningScores(
  events: Pick<EventRow, 'id' | 'type' | 'team_id' | 'minute'>[],
  match: Pick<MatchRow, 'home_score' | 'away_score'> & { home: { id: string } },
): Map<string, string> | null {
  const goals = events.filter((e) => GOALS.includes(e.type))
  if (!goals.length || goals.some((g) => g.minute == null)) return null
  let home = 0
  let away = 0
  const out = new Map<string, string>()
  // Same minute: the order they were logged in (sort is stable).
  for (const g of [...goals].sort((a, b) => a.minute! - b.minute!)) {
    // An own goal counts for the other side.
    if ((g.team_id === match.home.id) !== (g.type === 'own_goal')) home++
    else away++
    out.set(g.id, `${home}–${away}`)
  }
  return home === match.home_score && away === match.away_score ? out : null
}
