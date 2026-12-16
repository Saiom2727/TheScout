/**
 * Kick-off times for generated fixtures.
 *
 * - `days`: every match of round r kicks off `first + r * days`.
 * - `minutes` (one-day tournaments): matches are played one after another,
 *   `pitches` at a time, a new slot every `minutes`. Rounds stay in order and
 *   groups are interleaved inside a round (A, B, A, B…) so no group waits for
 *   another to finish. With `teamsOf`, a match never shares a slot with
 *   another match of the same team (it moves to the next slot instead).
 */
export type ScheduleMode =
  { mode: 'days'; days: number } | { mode: 'minutes'; minutes: number; pitches: number }

export type Slotted<T> = T & { round: number; kickoff: Date | null }

/** `rounds[g][r]` = the pairs of group g in round r. Returns every match with its round and kick-off. */
export function scheduleRounds<T>(
  rounds: T[][][],
  first: Date | null,
  s: ScheduleMode,
  teamsOf?: (m: T) => string[],
): Slotted<T>[] {
  const out: Slotted<T>[] = []
  const maxRounds = Math.max(0, ...rounds.map((g) => g.length))
  let slot = 0
  let inSlot = 0
  let busy = new Set<string>()
  for (let r = 0; r < maxRounds; r++) {
    // Interleave groups inside the round: A1, B1, A2, B2…
    const inRound: T[] = []
    const lists = rounds.map((g) => g[r] ?? [])
    const longest = Math.max(0, ...lists.map((l) => l.length))
    for (let i = 0; i < longest; i++) for (const l of lists) if (l[i] !== undefined) inRound.push(l[i]!)
    for (const m of inRound) {
      const teams = teamsOf?.(m) ?? []
      if (s.mode === 'minutes' && (inSlot >= s.pitches || teams.some((t) => busy.has(t)))) {
        slot++
        inSlot = 0
        busy = new Set()
      }
      let kickoff: Date | null = null
      if (first) {
        if (s.mode === 'days') kickoff = new Date(first.getTime() + r * s.days * 86_400_000)
        else kickoff = new Date(first.getTime() + slot * s.minutes * 60_000)
      }
      out.push({ ...m, round: r, kickoff })
      inSlot++
      for (const t of teams) busy.add(t)
    }
  }
  return out
}
