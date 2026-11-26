import Link from 'next/link'
import { CalendarDays, MapPin, Users } from 'lucide-react'
import TeamBadge from './TeamBadge'
import { formatDateRange, tournamentPhase } from '@/lib/sports/format'
import type { Tournament } from '@/lib/sports/types'

const FORMAT_LABEL = { league: 'League', knockout: 'Knockout', groups: 'Groups + KO' }

export function PhaseChip({ t }: { t: Pick<Tournament, 'start_date' | 'end_date'> }) {
  const phase = tournamentPhase(t)
  if (phase === 'live') return <span className="chip bg-live/10 text-live"><span className="live-dot" /> On now</span>
  if (phase === 'completed') return <span className="chip bg-ink/5 text-ink/50">Completed</span>
  return <span className="chip bg-volt text-ink">Upcoming</span>
}

export default function TournamentCard({ t, teamCount }: { t: Tournament; teamCount?: number }) {
  return (
    <Link href={`/tournaments/${t.slug}`} className="group card relative flex flex-col overflow-hidden transition-all hover:-translate-y-1 hover:border-ink/15">
      <div className="h-2" style={{ background: t.primary_color }} />
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <TeamBadge name={t.name} logoUrl={t.logo_url} color={t.primary_color} size="lg" />
          <PhaseChip t={t} />
        </div>
        <div>
          <h3 className="font-display text-2xl font-extrabold uppercase leading-none tracking-tight group-hover:underline group-hover:decoration-volt group-hover:decoration-4 group-hover:underline-offset-4">
            {t.name}
          </h3>
          <p className="mt-1 text-xs font-bold uppercase tracking-wider text-ink/40">
            {t.sport} · {FORMAT_LABEL[t.format]}
          </p>
        </div>
        <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink/60">
          <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4" />{formatDateRange(t.start_date, t.end_date)}</span>
          {t.location && <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{t.location}</span>}
          {teamCount != null && <span className="inline-flex items-center gap-1.5"><Users className="size-4" />{teamCount} teams</span>}
        </div>
      </div>
    </Link>
  )
}
