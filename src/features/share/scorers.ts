/** Pure text helpers for the match share card and landing scoreboard (unit-tested; no canvas). */
import type { EventRow } from '@/lib/sports/types'

/** At most `max` lines; when there are more, the last line says how many are hidden. */
export function scorerLines(lines: string[], max: number): string[] {
  if (lines.length <= max) return lines
  return [...lines.slice(0, max - 1), `+${lines.length - (max - 1)} more`]
}

/**
 * One line per scorer: "Ana 12′, 40′", "Bo (P) 9′", "Unknown scorer ×3".
 * Order follows the first goal of each scorer.
 */
export function groupScorers(
  goals: { name: string | null; tag: '' | ' (OG)' | ' (P)'; minute: number | null }[],
) {
  const groups = new Map<string, { label: string; minutes: number[]; count: number }>()
  for (const g of goals) {
    const label = `${g.name ?? 'Unknown scorer'}${g.tag}`
    const row = groups.get(label) ?? { label, minutes: [], count: 0 }
    row.count++
    if (g.minute != null) row.minutes.push(g.minute)
    groups.set(label, row)
  }
  return [...groups.values()].map((r) => {
    const times = r.minutes.sort((a, b) => a - b).map((m) => `${m}′`)
    const unknown = r.count - r.minutes.length
    if (!times.length) return r.count > 1 ? `${r.label} ×${r.count}` : r.label
    return `${r.label} ${times.join(', ')}${unknown ? ` +${unknown}` : ''}`
  })
}

/** Scorer lines for one team; an own goal counts for the other side. */
export function teamScorers(
  events: Pick<EventRow, 'team_id' | 'type' | 'minute' | 'scorer'>[],
  teamId: string,
) {
  return groupScorers(
    events
      .filter((e) =>
        e.type === 'goal' || e.type === 'penalty_goal'
          ? e.team_id === teamId
          : e.type === 'own_goal' && e.team_id !== teamId,
      )
      .map((e) => ({
        name: e.scorer?.display_name ?? null,
        tag: e.type === 'own_goal' ? ' (OG)' : e.type === 'penalty_goal' ? ' (P)' : '',
        minute: e.minute,
      })),
  )
}
