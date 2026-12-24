import type { EventRow, MatchStatus, TeamLite } from './types'

type MatchForTable = {
  status: MatchStatus
  bracket_round?: number | null
  kickoff_at: string | null
  home_score: number
  away_score: number
  home: { id: string }
  away: { id: string }
}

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
  form: ('W' | 'D' | 'L')[] // oldest → newest, last 5
}

export type PointsRule = { points_win: number; points_draw: number; points_loss: number }

/**
 * League tables from finished matches. Teams are bucketed by group (null =
 * one table); only same-group matches count. Order: points, goal
 * difference, goals for, then name.
 */
export function computeStandings(
  entries: { team: TeamLite; group_label: string | null }[],
  matches: MatchForTable[],
  rule: PointsRule,
) {
  const rows = new Map<string, StandingRow>()
  for (const { team, group_label } of entries) {
    rows.set(team.id, {
      team,
      group: group_label,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
      form: [],
    })
  }

  const finished = matches
    .filter((m) => m.status === 'finished')
    .sort((a, b) => (a.kickoff_at ?? '').localeCompare(b.kickoff_at ?? ''))

  for (const m of finished) {
    const home = rows.get(m.home.id)
    const away = rows.get(m.away.id)
    // Knockout-stage matches never count towards a table.
    if (!home || !away || home.group !== away.group || m.bracket_round != null) continue
    const apply = (r: StandingRow, gf: number, ga: number) => {
      r.played++
      r.goalsFor += gf
      r.goalsAgainst += ga
      if (gf > ga) {
        r.won++
        r.points += rule.points_win
        r.form.push('W')
      } else if (gf < ga) {
        r.lost++
        r.points += rule.points_loss
        r.form.push('L')
      } else {
        r.drawn++
        r.points += rule.points_draw
        r.form.push('D')
      }
    }
    apply(home, m.home_score, m.away_score)
    apply(away, m.away_score, m.home_score)
  }

  const groups = new Map<string, StandingRow[]>()
  for (const r of rows.values()) {
    r.goalDiff = r.goalsFor - r.goalsAgainst
    r.form = r.form.slice(-5)
    const key = r.group ?? ''
    groups.set(key, [...(groups.get(key) ?? []), r])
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
  membershipId: string
  name: string
  jersey: number | null
  profileId: string | null
  teamId: string
  goals: number
  assists: number
  yellow: number
  red: number
  motm: number
}

/** Goals, assists, cards and player-of-the-match awards per roster spot. Own goals never count as goals. */
export function computePlayerStats(events: EventRow[]): PlayerStatRow[] {
  const rows = new Map<string, PlayerStatRow>()
  const get = (p: NonNullable<EventRow['scorer']>, teamId: string) => {
    let r = rows.get(p.id)
    if (!r) {
      r = {
        membershipId: p.id,
        name: p.display_name,
        jersey: p.jersey_number,
        profileId: p.profile_id,
        teamId,
        goals: 0,
        assists: 0,
        yellow: 0,
        red: 0,
        motm: 0,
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
      if (e.type === 'motm') r.motm++
      if (e.type === 'second_yellow') {
        r.yellow++
        r.red++
      }
    }
    if (e.assist && e.type === 'goal') get(e.assist, e.team_id).assists++
  }
  return [...rows.values()]
}

/**
 * Round-robin fixtures (circle method), home games balanced. Each pair
 * meets once, or twice with venues swapped when `doubleRound` is true.
 */
export function roundRobin<T>(teams: T[], doubleRound = false): [T, T][][] {
  const list: (T | null)[] = [...teams]
  if (list.length % 2 === 1) list.push(null) // bye
  const n = list.length
  const rounds: [T, T][][] = []
  for (let r = 0; r < n - 1; r++) {
    const pairs: [T, T][] = []
    for (let i = 0; i < n / 2; i++) {
      const a = list[i]
      const b = list[n - 1 - i]
      if (a != null && b != null) pairs.push([a, b])
    }
    rounds.push(pairs)
    list.splice(1, 0, list.pop() ?? null) // rotate all but the first
  }
  balanceHomeAway(rounds)
  if (doubleRound) rounds.push(...rounds.map((pairs) => pairs.map(([a, b]) => [b, a] as [T, T])))
  return rounds
}

export function matchWinner(m: {
  status: MatchStatus
  home_score: number
  away_score: number
  home_pens: number | null
  away_pens: number | null
}): 'home' | 'away' | 'draw' | null {
  if (m.status !== 'finished') return null
  if (m.home_score !== m.away_score) return m.home_score > m.away_score ? 'home' : 'away'
  if (m.home_pens != null && m.away_pens != null && m.home_pens !== m.away_pens)
    return m.home_pens > m.away_pens ? 'home' : 'away'
  return 'draw'
}

/**
 * Chooses home/away for every pair so each team's home and away counts
 * differ by at most one. Walks an Eulerian circuit of the fixture graph
 * (after linking odd-degree teams to a virtual "bye" vertex, which makes
 * every degree even) and gives home to the team the walk leaves from.
 * Every vertex entered is also left, so home = away per team, ±1 for the
 * single removed bye edge.
 */
function balanceHomeAway<T>(rounds: [T, T][][]): void {
  const BYE = Symbol('bye')
  type V = T | symbol
  type Edge = { a: V; b: V; used: boolean; slot?: { r: number; i: number } }
  const edges: Edge[] = []
  const adjacency = new Map<V, number[]>()
  const link = (a: V, b: V, slot?: Edge['slot']) => {
    const id = edges.push({ a, b, used: false, slot }) - 1
    for (const v of [a, b]) adjacency.set(v, [...(adjacency.get(v) ?? []), id])
  }
  rounds.forEach((pairs, r) => pairs.forEach(([a, b], i) => link(a, b, { r, i })))
  for (const [v, list] of [...adjacency]) if (list.length % 2 === 1) link(v, BYE)

  const cursor = new Map<V, number>()
  for (const start of adjacency.keys()) {
    const stack: V[] = [start]
    while (stack.length > 0) {
      const v = stack[stack.length - 1] as V
      const list = adjacency.get(v) ?? []
      let p = cursor.get(v) ?? 0
      while (p < list.length && edges[list[p]!]!.used) p++
      cursor.set(v, p)
      if (p === list.length) {
        stack.pop()
        continue
      }
      const edge = edges[list[p]!]!
      edge.used = true
      const w = edge.a === v ? edge.b : edge.a
      if (edge.slot) rounds[edge.slot.r]![edge.slot.i] = [v as T, w as T]
      stack.push(w)
    }
  }
}

/** What a team did in the group stage, for seeding. */
export type SeedTeam = { id: string; played: number; points: number; goalDiff: number; goalsFor: number }

/** Better first. Per-game rates, so groups of different sizes compare fairly. */
function byPerformance(a: SeedTeam, b: SeedTeam) {
  const rate = (n: number, t: SeedTeam) => (t.played ? n / t.played : 0)
  return (
    rate(b.points, b) - rate(a.points, a) ||
    rate(b.goalDiff, b) - rate(a.goalDiff, a) ||
    rate(b.goalsFor, b) - rate(a.goalsFor, a) ||
    a.id.localeCompare(b.id)
  )
}

/** Size of the bracket for `n` teams: the next power of two. */
export function bracketSize(n: number) {
  let size = 2
  while (size < n) size *= 2
  return size
}

/**
 * First-round pairings for teams in seed order: seed k meets seed size+1-k, so
 * the best seed meets the worst. A missing opponent (null) is a bye: with
 * fewer teams than the bracket size the best seeds get them, so the extra
 * matches are played by the lowest seeds.
 */
export function bracketPairs<T>(seeds: T[]): [T | null, T | null][] {
  const size = bracketSize(seeds.length)
  return Array.from({ length: size / 2 }, (_, k) => [seeds[k] ?? null, seeds[size - 1 - k] ?? null])
}

/**
 * Seed order for a knockout stage drawn from group tables. `groups` holds
 * each group's teams in table order; the best `perGroup` of each qualify.
 * Group winners are seeded first, ranked against each other by their record
 * (points per game, goal difference, goals scored), then the runners-up
 * ranked the same way, and so on. With seed k meeting seed size+1-k, the
 * best group winner meets the weakest runner-up, the two best teams can
 * only meet in the final, and when the field isn't a power of two the byes
 * go to the best seeds, so the extra matches fall to the weakest teams.
 * Where that would pair two teams from the same group in round 1, the
 * team is swapped with the nearest-ranked team of the same tier that fixes it.
 */
export function knockoutSeeds(groups: SeedTeam[][], perGroup: number): string[] {
  const groupOf = new Map<string, number>()
  groups.forEach((list, g) => list.forEach((t) => groupOf.set(t.id, g)))
  const seeds: string[] = []
  const tiers: [number, number][] = [] // [start, end) of each tier within seeds
  for (let r = 0; r < perGroup; r++) {
    const tier = groups
      .map((list) => list[r])
      .filter((t): t is SeedTeam => t != null)
      .sort(byPerformance)
    if (tier.length) {
      tiers.push([seeds.length, seeds.length + tier.length])
      seeds.push(...tier.map((t) => t.id))
    }
  }
  const size = bracketSize(seeds.length)
  const opponent = (i: number) => size - 1 - i
  const clash = (i: number) => {
    const o = opponent(i)
    const a = seeds[i]
    const b = seeds[o]
    return a != null && b != null && groupOf.get(a) === groupOf.get(b)
  }
  const pairClashes = () => {
    let n = 0
    for (let k = 0; k < size / 2; k++) if (clash(k)) n++
    return n
  }
  for (let k = 0; k < size / 2; k++) {
    if (!clash(k)) continue
    // Move one of the pair to the nearest-ranked place in its tier that is clash-free.
    for (const i of [opponent(k), k]) {
      const [start, end] = tiers.find(([s, e]) => i >= s && i < e) ?? [i, i + 1]
      const candidates = Array.from({ length: end - start }, (_, n) => start + n)
        .filter((j) => j !== i)
        .sort((x, y) => Math.abs(x - i) - Math.abs(y - i))
      const before = pairClashes()
      let fixed = false
      for (const j of candidates) {
        ;[seeds[i], seeds[j]] = [seeds[j]!, seeds[i]!]
        if (pairClashes() < before) {
          fixed = true
          break
        }
        ;[seeds[i], seeds[j]] = [seeds[j]!, seeds[i]!]
      }
      if (fixed) break
    }
  }
  return seeds
}

/**
 * Choices for "teams through per group" in a knockout stage: top 1 to top 8,
 * never more than the biggest group has, and only choices that send at least
 * 2 (and at most 64) teams through. Smaller groups send all their teams.
 */
export function knockoutOptions(groupSizes: number[]): { perGroup: number; teams: number }[] {
  const biggest = Math.max(0, ...groupSizes)
  const out: { perGroup: number; teams: number }[] = []
  for (let n = 1; n <= Math.min(8, biggest); n++) {
    const teams = groupSizes.reduce((sum, size) => sum + Math.min(n, size), 0)
    if (teams >= 2 && teams <= 64) out.push({ perGroup: n, teams })
  }
  return out
}
