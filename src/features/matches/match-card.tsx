import { BadgeCheck } from 'lucide-react'
import { IntentLink as Link } from '@/ui/link'
import type { MatchRow, MatchStatus, TrustLevel } from '@/lib/sports/types'
import { LocalTime } from '@/ui/client'
import { cx } from '@/ui/cx'
import { isScored, MatchStrip } from './score-fabric'

export const MATCH_SELECT = `
  id, edition_id, round_label, kickoff_at, timezone, venue, status,
  home_score, away_score, home_pens, away_pens, trust, locked_at, bracket_round,
  home:teams!matches_home_team_id_fkey(id, slug, name, short_name, primary_color, secondary_color, kit_pattern, logo_path),
  away:teams!matches_away_team_id_fkey(id, slug, name, short_name, primary_color, secondary_color, kit_pattern, logo_path),
  edition:competition_editions(slug, season_label, competition:competitions(name))
` as const

const TRUST: Record<TrustLevel, { label: string; cls: string; hint: string }> = {
  verified: { label: 'Verified', cls: 'text-ink', hint: 'Locked by the organiser' },
  confirmed: { label: 'Confirmed', cls: 'text-success', hint: 'Confirmed by both sides' },
  pending: { label: 'Pending', cls: 'text-ink/65', hint: 'Recorded, not yet locked or confirmed' },
  disputed: {
    label: 'Disputed',
    cls: 'text-amber-800 dark:text-amber-300',
    hint: 'The other side disputes this result',
  },
  void: { label: 'Void', cls: 'text-ink/65 line-through', hint: 'Removed from all totals' },
}

/** Provenance badge: shown on every finished result (blueprint I6). */
export function TrustBadge({ trust }: { trust: TrustLevel }) {
  const t = TRUST[trust]
  return (
    <span
      title={t.hint}
      className={`inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold ${t.cls}`}
    >
      {trust === 'verified' && <BadgeCheck className="size-4" aria-hidden />}
      {t.label}
    </span>
  )
}

export function StatusChip({ status }: { status: MatchStatus }) {
  const base = 'inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold'
  switch (status) {
    case 'live':
      return (
        <span className={cx(base, 'text-live')}>
          <span className="live-dot" /> Live
        </span>
      )
    case 'finished':
      return <span className={cx(base, 'text-ink')}>FT</span>
    case 'postponed':
      return <span className={cx(base, 'text-amber-800 dark:text-amber-300')}>Postponed</span>
    case 'cancelled':
      return <span className={cx(base, 'text-ink/65 line-through')}>Cancelled</span>
    default:
      return null
  }
}

/** Compact fixture/result: a strip of both shirts, with the details underneath. */
export function MatchCard({
  match,
  showCompetition = false,
}: {
  match: MatchRow
  showCompetition?: boolean
}) {
  const meta = [
    showCompetition && match.edition
      ? `${match.edition.competition.name} ${match.edition.season_label}`
      : null,
    match.round_label,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Link href={`/matches/${match.id}`} className="group flex flex-col">
      <MatchStrip match={match} />
      <div className="flex items-center gap-2 pt-1.5 text-[13px] text-ink/65">
        <span className="min-w-0 flex-1 truncate group-hover:underline">{meta}</span>
        <StatusChip status={match.status} />
        {match.status === 'finished' && <TrustBadge trust={match.trust} />}
        {!isScored(match) && (
          <span className="shrink-0 font-semibold text-ink">
            <LocalTime iso={match.kickoff_at} mode="datetime" timeZone={match.timezone} />
          </span>
        )}
      </div>
    </Link>
  )
}
