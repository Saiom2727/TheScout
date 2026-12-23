/** Which matches go on a tournament's match day card (pure and unit-tested; no canvas). */
import { utcToZonedLocal } from '@/lib/time'
import type { MatchRow } from '@/lib/sports/types'

/** Key of the matches that have no kick-off time yet. */
export const NO_DATE = 'tbc'

export type MatchDay<T> = { key: string; matches: T[] }

type Fixture = Pick<MatchRow, 'status' | 'kickoff_at'>

/**
 * The days that still have a match to play, in order, each with its whole
 * programme (matches already under way or finished stay on the card; postponed
 * and cancelled ones don't). Keys are YYYY-MM-DD in the tournament's timezone;
 * matches without a kick-off come last, under NO_DATE.
 */
export function matchDays<T extends Fixture>(matches: T[], timezone: string): MatchDay<T>[] {
  const days = new Map<string, T[]>()
  for (const m of matches) {
    if (m.status === 'postponed' || m.status === 'cancelled') continue
    const key = m.kickoff_at ? utcToZonedLocal(m.kickoff_at, timezone).slice(0, 10) : NO_DATE
    days.set(key, [...(days.get(key) ?? []), m])
  }
  return [...days]
    .filter(([, list]) => list.some((m) => m.status === 'scheduled'))
    .map(([key, list]) => ({
      key,
      matches: list.sort((a, b) => (a.kickoff_at ?? '').localeCompare(b.kickoff_at ?? '')),
    }))
    .sort((a, b) => (a.key === NO_DATE ? 1 : b.key === NO_DATE ? -1 : a.key.localeCompare(b.key)))
}

/** The day asked for, else the next one from `today` (YYYY-MM-DD), else the first. */
export function pickDay<T>(days: MatchDay<T>[], wanted: string | undefined, today: string) {
  return days.find((d) => d.key === wanted) ?? days.find((d) => d.key >= today) ?? days[0]
}

/** Splits a list into as few cards as possible, evenly: 10 matches at 9 a card is 5 + 5, not 9 + 1. */
export function splitEvenly<T>(list: T[], perCard: number): T[][] {
  const count = Math.max(1, Math.ceil(list.length / perCard))
  const base = Math.floor(list.length / count)
  const extra = list.length % count
  let from = 0
  return Array.from({ length: count }, (_, i) => {
    const part = list.slice(from, from + base + (i < extra ? 1 : 0))
    from += part.length
    return part
  })
}
