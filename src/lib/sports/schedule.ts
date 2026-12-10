/**
 * Kick-off times for generated fixtures.
 *
 * - `days`: every match of round r kicks off `first + r * days`.
 * - `minutes` (one-day tournaments): matches are played one after another,
 *   `pitches` at a time, a new slot every `minutes`. Rounds stay in order and
 *   groups are interleaved inside a round (A, B, A, B…) so no group waits for
 *   another to finish.
 */
export type ScheduleMode =
  { mode: 'days'; days: number } | { mode: 'minutes'; minutes: number; pitches: number }

export type Slotted<T> = T & { round: number; kickoff: Date | null }

/** `rounds[g][r]` = the pairs of group g in round r. Returns every match with its round and kick-off. */
export function scheduleRounds<T>(rounds: T[][][], first: Date | null, s: ScheduleMode): Slotted<T>[] {
  const out: Slotted<T>[] = []
  const maxRounds = Math.max(0, ...rounds.map((g) => g.length))
  let slot = 0
  for (let r = 0; r < maxRounds; r++) {
    // Interleave groups inside the round: A1, B1, A2, B2…
    const inRound: T[] = []
    const lists = rounds.map((g) => g[r] ?? [])
    const longest = Math.max(0, ...lists.map((l) => l.length))
    for (let i = 0; i < longest; i++) for (const l of lists) if (l[i] !== undefined) inRound.push(l[i]!)
    for (const m of inRound) {
      let kickoff: Date | null = null
      if (first) {
        if (s.mode === 'days') kickoff = new Date(first.getTime() + r * s.days * 86_400_000)
        else kickoff = new Date(first.getTime() + Math.floor(slot / s.pitches) * s.minutes * 60_000)
      }
      out.push({ ...m, round: r, kickoff })
      slot++
    }
  }
  return out
}
