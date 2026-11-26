import Link from 'next/link'
import TeamBadge from './TeamBadge'
import { matchWinner } from '@/lib/sports/format'
import { LocalTime } from './FormBits'
import type { Match, MatchStatus } from '@/lib/sports/types'

export function StatusChip({ status }: { status: MatchStatus }) {
  switch (status) {
    case 'live':
      return <span className="chip bg-live/10 text-live"><span className="live-dot" /> Live</span>
    case 'finished':
      return <span className="chip bg-ink text-white">FT</span>
    case 'postponed':
      return <span className="chip bg-amber-100 text-amber-800">Postponed</span>
    case 'cancelled':
      return <span className="chip bg-ink/5 text-ink/50 line-through">Cancelled</span>
    default:
      return null
  }
}

function TeamLine({
  team,
  score,
  pens,
  dim,
  bold,
}: {
  team: Match['home']
  score: number | null
  pens: number | null
  dim: boolean
  bold: boolean
}) {
  return (
    <div className={`flex items-center gap-3 ${dim ? 'opacity-45' : ''}`}>
      <TeamBadge name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="sm" />
      <span className={`min-w-0 flex-1 truncate text-[15px] ${bold ? 'font-bold' : 'font-medium'}`}>{team.name}</span>
      {score != null && (
        <span className="min-w-8 shrink-0 text-right font-display text-2xl font-extrabold tabular-nums leading-none">
          {pens != null && <span className="mr-1 align-middle text-xs font-bold text-ink/40">({pens})</span>}
          {score}
        </span>
      )}
    </div>
  )
}

/** Compact fixture/result row: header (status · round), then one line per team. */
export default function MatchCard({ match, showTournament = false }: { match: Match; showTournament?: boolean }) {
  const winner = matchWinner(match)
  const hasScore = match.status === 'finished' || match.status === 'live'
  const pens = match.home_penalties != null && match.away_penalties != null
  const meta = [showTournament ? match.tournament?.name : null, match.round].filter(Boolean).join(' · ')

  return (
    <Link
      href={`/matches/${match.id}`}
      className="group card flex flex-col gap-2.5 p-4 transition-all hover:-translate-y-0.5 hover:border-ink/15"
    >
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-ink/40">
        <StatusChip status={match.status} />
        <span className="min-w-0 flex-1 truncate">{meta}</span>
        {!hasScore && (
          <span className="shrink-0 text-ink">
            <LocalTime iso={match.kickoff_at} mode="day" />
            {match.kickoff_at && (
              <span className="ml-1.5 font-display text-sm tabular-nums">
                <LocalTime iso={match.kickoff_at} mode="time" />
              </span>
            )}
          </span>
        )}
      </div>
      <TeamLine
        team={match.home}
        score={hasScore ? match.home_score : null}
        pens={pens ? match.home_penalties : null}
        dim={winner === 'away'}
        bold={winner === 'home'}
      />
      <TeamLine
        team={match.away}
        score={hasScore ? match.away_score : null}
        pens={pens ? match.away_penalties : null}
        dim={winner === 'home'}
        bold={winner === 'away'}
      />
    </Link>
  )
}

export function EmptyState({ icon, title, hint, children }: { icon: React.ReactNode; title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-volt text-ink">{icon}</div>
      <div className="font-display text-xl font-extrabold uppercase">{title}</div>
      {hint && <p className="mt-1 max-w-sm text-sm text-ink/50">{hint}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  )
}
