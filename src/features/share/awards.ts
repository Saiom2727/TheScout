import { avatarUrl } from '@/lib/avatar'
import type { TournamentAwards } from '@/lib/sports/awards'
import type { PlayerStatRow } from '@/lib/sports/standings'
import type { TeamLite } from '@/lib/sports/types'
import { kitOf } from '@/ui/kit'
import type { AwardCardData } from './render'

/** Every award on a concluded tournament's page that can become a share card. */
export const AWARD_KEYS = [
  'champion',
  'golden-boot',
  'assists',
  'motm',
  'attack',
  'defence',
  'numbers',
] as const
export type AwardKey = (typeof AWARD_KEYS)[number]
export const isAwardKey = (k: string): k is AwardKey => (AWARD_KEYS as readonly string[]).includes(k)

export type AwardSummary = {
  champion: TeamLite | null
  awards: TournamentAwards
  teams: Map<string, TeamLite>
}

const short = (t: TeamLite) => t.short_name || t.name.slice(0, 3).toUpperCase()
const badge = (t: TeamLite | undefined) =>
  t ? { short: short(t), color: kitOf(t), logo: avatarUrl(t.logo_path) } : null

function players(
  rows: PlayerStatRow[],
  teams: Map<string, TeamLite>,
  value: number,
  label: string,
): Omit<AwardCardData, 'kind' | 'tournament' | 'title' | 'url'> | null {
  const top = rows[0]
  if (!top) return null
  const team = teams.get(top.teamId)
  const shared = rows.length > 1
  return {
    headline: shared ? rows.map((r) => r.name).join(' · ') : top.name,
    sub: shared ? `Shared by ${rows.length}` : (team?.name ?? null),
    badge: shared ? null : badge(team),
    stats: [{ label, value }],
  }
}

/** Card data for one award, or null when that award wasn't given. */
export function awardCard(
  key: AwardKey,
  s: AwardSummary,
  tournament: string,
  url: string,
): AwardCardData | null {
  const a = s.awards
  const base = { kind: 'award' as const, tournament, url }
  const team = (t: TeamLite, title: string, stats: AwardCardData['stats']): AwardCardData => ({
    ...base,
    title,
    headline: t.name,
    sub: null,
    badge: badge(t),
    stats,
  })
  switch (key) {
    case 'champion':
      return s.champion
        ? {
            ...team(s.champion, 'Champions', []),
            sub: a.runnerUp ? `Runners-up: ${a.runnerUp.name}` : null,
          }
        : null
    case 'golden-boot': {
      const p = players(a.goldenBoot, s.teams, a.goldenBoot[0]?.goals ?? 0, 'Goals')
      return p && { ...base, title: 'Golden Boot', ...p }
    }
    case 'assists': {
      const p = players(a.topAssists, s.teams, a.topAssists[0]?.assists ?? 0, 'Assists')
      return p && { ...base, title: 'Most assists', ...p }
    }
    case 'motm': {
      const p = players(a.mostMotm, s.teams, a.mostMotm[0]?.motm ?? 0, 'Player of the match')
      return p && { ...base, title: 'Most player of the match', ...p }
    }
    case 'attack':
      return (
        a.bestAttack &&
        team(a.bestAttack.team, 'Best attack', [
          { label: 'Goals', value: a.bestAttack.value },
          { label: 'Games', value: a.bestAttack.played },
        ])
      )
    case 'defence':
      return (
        a.bestDefence &&
        team(a.bestDefence.team, 'Best defence', [
          { label: 'Conceded', value: a.bestDefence.value },
          { label: 'Games', value: a.bestDefence.played },
        ])
      )
    case 'numbers':
      return {
        ...base,
        title: 'In numbers',
        headline: tournament,
        sub: s.champion ? `Champions: ${s.champion.name}` : null,
        badge: null,
        stats: [
          { label: 'Matches', value: a.played },
          { label: 'Goals', value: a.goals },
          { label: 'Per game', value: a.played ? (a.goals / a.played).toFixed(1) : '0' },
        ],
      }
  }
}
