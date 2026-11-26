import type { Match, MatchEvent, TeamLite, Tournament } from './types'

export type StandingRow = {
  team: TeamLite
  group: string | null
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor: number
  goalsAgainst: number
  goalDiff: number
  points: number
  form: ('W' | 'D' | 'L')[] // most recent last
}

/**
 * League table from finished matches. Teams are bucketed by their group
 * (null = single table). Sort: points, goal difference, goals for, name.
 */
export function computeStandings(
  teams: { team: TeamLite; group_name: string | null }[],
  matches: Match[],
  points: Pick<Tournament, 'points_win' | 'points_draw' | 'points_loss'>,
) {
  const rows = new Map<string, StandingRow>()
  for (const { team, group_name } of teams) {
    rows.set(team.id, {
      team,
      group: group_name,
      played: 0, won: 0, drawn: 0, lost: 0,
      goalsFor: 0, goalsAgainst: 0, goalDiff: 0, points: 0,
      form: [],
    })
  }

  const finished = matches
    .filter((m) => m.status === 'finished')
    .sort((a, b) => (a.kickoff_at ?? '').localeCompare(b.kickoff_at ?? ''))

  for (const m of finished) {
    const home = rows.get(m.home.id)
    const away = rows.get(m.away.id)
    if (!home || !away) continue
    // In a group format, only same-group matches count toward the table
    if (home.group !== away.group) continue

    const apply = (r: StandingRow, gf: number, ga: number) => {
      r.played++
      r.goalsFor += gf
      r.goalsAgainst += ga
      if (gf > ga) { r.won++; r.points += points.points_win; r.form.push('W') }
      else if (gf < ga) { r.lost++; r.points += points.points_loss; r.form.push('L') }
      else { r.drawn++; r.points += points.points_draw; r.form.push('D') }
    }
    apply(home, m.home_score, m.away_score)
    apply(away, m.away_score, m.home_score)
  }

  const groups = new Map<string, StandingRow[]>()
  for (const r of rows.values()) {
    r.goalDiff = r.goalsFor - r.goalsAgainst
    r.form = r.form.slice(-5)
    const key = r.group ?? ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(r)
  }
  for (const list of groups.values()) {
    list.sort(
      (a, b) =>
        b.points - a.points ||
        b.goalDiff - a.goalDiff ||
        b.goalsFor - a.goalsFor ||
        a.team.name.localeCompare(b.team.name),
    )
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([group, list]) => ({ group: group || null, rows: list }))
}

export type PlayerStatRow = {
  memberId: string
  name: string
  jersey: number | null
  profileId: string | null
  team: TeamLite | undefined
  goals: number
  assists: number
  yellow: number
  red: number
}

/** Goals / assists / cards per roster entry from a list of events. */
export function computePlayerStats(
  events: (MatchEvent & { team?: TeamLite })[],
  teamsById: Map<string, TeamLite>,
) {
  const rows = new Map<string, PlayerStatRow>()
  const get = (p: NonNullable<MatchEvent['scorer']>, teamId: string) => {
    let r = rows.get(p.id)
    if (!r) {
      r = {
        memberId: p.id, name: p.display_name, jersey: p.jersey_number, profileId: p.profile_id,
        team: teamsById.get(teamId), goals: 0, assists: 0, yellow: 0, red: 0,
      }
      rows.set(p.id, r)
    }
    return r
  }
  for (const e of events) {
    if (e.scorer) {
      const r = get(e.scorer, e.team_id)
      if (e.type === 'goal' || e.type === 'penalty_goal') r.goals++
      if (e.type === 'yellow_card') r.yellow++
      if (e.type === 'red_card') r.red++
    }
    if (e.assist && (e.type === 'goal' || e.type === 'penalty_goal')) {
      get(e.assist, e.team_id).assists++
    }
  }
  return [...rows.values()]
}

/**
 * Round-robin fixtures (circle method). Each pair meets once
 * (or twice with home/away swapped when doubleRound is true).
 */
export function roundRobin<T>(teams: T[], doubleRound = false) {
  const list: (T | null)[] = [...teams]
  if (list.length % 2 === 1) list.push(null) // bye
  const n = list.length
  const rounds: [T, T][][] = []
  for (let r = 0; r < n - 1; r++) {
    const pairs: [T, T][] = []
    for (let i = 0; i < n / 2; i++) {
      const a = list[i]
      const b = list[n - 1 - i]
      if (a && b) pairs.push(r % 2 === 0 ? [a, b] : [b, a])
    }
    rounds.push(pairs)
    // rotate all but the first
    list.splice(1, 0, list.pop()!)
  }
  // balance home games: give home to whichever side has hosted less so far
  const homeCount = new Map<T, number>()
  for (const pairs of rounds) {
    pairs.forEach(([a, b], i) => {
      const ha = homeCount.get(a) ?? 0
      const hb = homeCount.get(b) ?? 0
      const [home, away] = hb < ha ? [b, a] : [a, b]
      pairs[i] = [home, away]
      homeCount.set(home, (homeCount.get(home) ?? 0) + 1)
    })
  }
  if (doubleRound) {
    const second = rounds.map((pairs) => pairs.map(([a, b]) => [b, a] as [T, T]))
    rounds.push(...second)
  }
  return rounds
}
