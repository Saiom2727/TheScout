import { computePlayerStats, matchWinner, type PlayerStatRow } from './standings'
import type { EventRow, MatchStatus, TeamLite } from './types'

type AwardMatch = {
  status: MatchStatus
  home_score: number
  away_score: number
  home_pens: number | null
  away_pens: number | null
  bracket_round?: number | null
  home: { id: string }
  away: { id: string }
}

export type TeamAward = { team: TeamLite; value: number; played: number }

export type TournamentAwards = {
  played: number
  goals: number
  goldenBoot: PlayerStatRow[] // everyone tied on the most goals
  topAssists: PlayerStatRow[]
  mostMotm: PlayerStatRow[]
  bestAttack: TeamAward | null
  bestDefence: TeamAward | null
  runnerUp: TeamLite | null
}

const leaders = (rows: PlayerStatRow[], value: (r: PlayerStatRow) => number) => {
  const top = Math.max(0, ...rows.map(value))
  return top > 0 ? rows.filter((r) => value(r) === top) : []
}

/** End-of-tournament summary from finished matches and logged events. */
export function tournamentAwards(
  teams: TeamLite[],
  matches: AwardMatch[],
  events: EventRow[],
  championId: string | null,
  bracketSize: number | null,
): TournamentAwards {
  const finished = matches.filter((m) => m.status === 'finished')
  const stats = computePlayerStats(events)
  const byTeam = new Map(teams.map((t) => [t.id, { team: t, scored: 0, conceded: 0, played: 0 }]))
  for (const m of finished) {
    for (const [id, gf, ga] of [
      [m.home.id, m.home_score, m.away_score],
      [m.away.id, m.away_score, m.home_score],
    ] as const) {
      const row = byTeam.get(id)
      if (!row) continue
      row.played++
      row.scored += gf
      row.conceded += ga
    }
  }
  const active = [...byTeam.values()].filter((r) => r.played > 0)
  const attack = [...active].sort((a, b) => b.scored - a.scored || a.played - b.played)[0]
  const defence = [...active].sort(
    (a, b) => a.conceded / a.played - b.conceded / b.played || b.played - a.played,
  )[0]

  // Runner-up: the champion's opponent in the final, if it was played.
  let runnerUp: TeamLite | null = null
  const final = findFinal(finished, bracketSize)
  if (final && championId && [final.home.id, final.away.id].includes(championId)) {
    const w = matchWinner(final)
    if (w === 'home' || w === 'away') {
      const loser = w === 'home' ? final.away.id : final.home.id
      runnerUp = byTeam.get(loser)?.team ?? null
    }
  }

  return {
    played: finished.length,
    goals: finished.reduce((s, m) => s + m.home_score + m.away_score, 0),
    goldenBoot: leaders(stats, (r) => r.goals),
    topAssists: leaders(stats, (r) => r.assists),
    mostMotm: leaders(stats, (r) => r.motm),
    bestAttack: attack ? { team: attack.team, value: attack.scored, played: attack.played } : null,
    bestDefence: defence ? { team: defence.team, value: defence.conceded, played: defence.played } : null,
    runnerUp,
  }
}

/**
 * Who probably won: the final's winner when there is a bracket, else the
 * top of a single league table. Organisers confirm or change it.
 */
export function suggestChampion(
  matches: AwardMatch[],
  leagueTop: string | null,
  bracketSize: number | null,
): string | null {
  if (bracketSize) {
    const final = findFinal(
      matches.filter((m) => m.status === 'finished'),
      bracketSize,
    )
    if (!final) return null
    const w = matchWinner(final)
    return w === 'home' ? final.home.id : w === 'away' ? final.away.id : null
  }
  return leagueTop
}

/** The final: the only match in the bracket's last round (log2 of the bracket size). */
function findFinal<M extends { bracket_round?: number | null }>(matches: M[], bracketSize: number | null) {
  if (!bracketSize) return undefined
  const lastRound = Math.round(Math.log2(bracketSize))
  return matches.find((m) => m.bracket_round === lastRound)
}
