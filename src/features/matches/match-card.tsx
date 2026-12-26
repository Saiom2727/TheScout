import { IntentLink as Link } from '@/ui/link'
import { matchWinner } from '@/lib/sports/standings'
import type { MatchRow, MatchStatus, TrustLevel } from '@/lib/sports/types'
import { LocalTime } from '@/ui/client'
import { cx } from '@/ui/cx'
import { TeamBadge } from '@/ui/team-badge'

export const MATCH_SELECT = `
  id, edition_id, round_label, kickoff_at, timezone, venue, status,
  home_score, away_score, home_pens, away_pens, trust, locked_at, bracket_round,
  home:teams!matches_home_team_id_fkey(id, slug, name, short_name, primary_color, logo_path),
  away:teams!matches_away_team_id_fkey(id, slug, name, short_name, primary_color, logo_path),
  edition:competition_editions(slug, season_label, logo_path, competition:competitions(name))
` as const

const TRUST: Record<TrustLevel, { label: string; cls: string; hint: string }> = {
  verified: { label: 'Verified', cls: 'bg-volt text-ink', hint: 'Locked by the organiser' },
  confirmed: { label: 'Confirmed', cls: 'bg-green-100 text-green-800', hint: 'Confirmed by both sides' },
  pending: { label: 'Pending', cls: 'bg-ink/5 text-ink/70', hint: 'Recorded, not yet locked or confirmed' },
  disputed: {
    label: 'Disputed',
    cls: 'bg-amber-100 text-amber-900',
    hint: 'The other side disputes this result',
  },
  void: { label: 'Void', cls: 'bg-ink/5 text-ink/70 line-through', hint: 'Removed from all totals' },
}

/** Provenance badge: shown on every finished result (blueprint I6). */
export function TrustBadge({ trust }: { trust: TrustLevel }) {
  const t = TRUST[trust]
  return (
    <span
      title={t.hint}
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${t.cls}`}
    >
      {t.label}
    </span>
  )
}

export function StatusChip({ status }: { status: MatchStatus }) {
  const base =
    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider'
  switch (status) {
    case 'live':
      return (
        <span className={cx(base, 'bg-live/10 text-live')}>
          <span className="live-dot" /> Live
        </span>
      )
    case 'finished':
      return <span className={cx(base, 'bg-ink text-white')}>FT</span>
    case 'postponed':
      return <span className={cx(base, 'bg-amber-100 text-amber-900')}>Postponed</span>
    case 'cancelled':
      return <span className={cx(base, 'bg-ink/5 text-ink/70 line-through')}>Cancelled</span>
    default:
      return null
  }
}

function Line({
  team,
  score,
  pens,
  dim,
  bold,
}: {
  team: MatchRow['home']
  score: number | null
  pens: number | null
  dim: boolean
  bold: boolean
}) {
  return (
    <div className="flex items-center gap-3">
      <TeamBadge
        name={team.name}
        shortName={team.short_name}
        color={team.primary_color}
        logoPath={team.logo_path}
        size="sm"
      />
      <span
        className={cx(
          'min-w-0 flex-1 truncate text-[15px]',
          bold ? 'font-bold' : 'font-medium',
          dim && 'text-ink/65',
        )}
      >
        {team.name}
      </span>
      {score != null && (
        <span
          className={cx(
            'shrink-0 font-display text-2xl font-extrabold tabular-nums leading-none',
            dim && 'text-ink/65',
          )}
        >
          {pens != null && <span className="mr-1 align-middle text-xs font-bold text-ink/65">({pens})</span>}
          {score}
        </span>
      )}
    </div>
  )
}

/** Compact fixture/result card. */
export function MatchCard({
  match,
  showCompetition = false,
}: {
  match: MatchRow
  showCompetition?: boolean
}) {
  const winner = matchWinner(match)
  const hasScore = match.status === 'live' || match.status === 'finished'
  const pens = match.home_pens != null && match.away_pens != null
  const meta = [
    showCompetition && match.edition
      ? `${match.edition.competition.name} ${match.edition.season_label}`
      : null,
    match.round_label,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Link
      href={`/matches/${match.id}`}
      className="flex flex-col gap-2.5 rounded-3xl border border-ink/5 bg-white p-4 shadow-[0_8px_24px_-12px_rgba(12,13,16,0.12)] transition-transform hover:-translate-y-0.5"
    >
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-ink/65">
        <StatusChip status={match.status} />
        {match.status === 'finished' && <TrustBadge trust={match.trust} />}
        <span className="min-w-0 flex-1 truncate">{meta}</span>
        {!hasScore && (
          <span className="shrink-0 text-ink">
            <LocalTime iso={match.kickoff_at} mode="datetime" timeZone={match.timezone} />
          </span>
        )}
      </div>
      <Line
        team={match.home}
        score={hasScore ? match.home_score : null}
        pens={pens ? match.home_pens : null}
        dim={winner === 'away'}
        bold={winner === 'home'}
      />
      <Line
        team={match.away}
        score={hasScore ? match.away_score : null}
        pens={pens ? match.away_pens : null}
        dim={winner === 'home'}
        bold={winner === 'away'}
      />
    </Link>
  )
}
