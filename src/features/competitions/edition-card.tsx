import Link from 'next/link'
import { CalendarDays, MapPin, Users } from 'lucide-react'
import { formatTime } from '@/lib/format-time'
import { Avatar, Chip } from '@/ui/misc'
import { editionPhase } from './queries'

export function PhaseChip({
  edition,
}: {
  edition: { starts_on: string | null; ends_on: string | null; concluded_at?: string | null }
}) {
  const phase = editionPhase(edition)
  if (phase === 'live')
    return (
      <Chip tone="live">
        <span className="live-dot" /> On now
      </Chip>
    )
  if (phase === 'completed') return <Chip>Completed</Chip>
  return <Chip tone="volt">Upcoming</Chip>
}

export function dateRange(start: string | null, end: string | null) {
  const f = (d: string) => formatTime(`${d}T12:00:00Z`, 'date', 'UTC')
  if (!start && !end) return 'Dates TBD'
  if (start && end) return start === end ? f(start) : `${f(start)} – ${f(end)}`
  return start ? `From ${f(start)}` : `Until ${f(end!)}`
}

const FORMAT_LABEL = { league: 'League', groups: 'Groups', knockout: 'Knockout' } as const

export function EditionCard({
  e,
  teamCount,
}: {
  e: {
    slug: string
    season_label: string
    format: 'league' | 'groups' | 'knockout'
    starts_on: string | null
    ends_on: string | null
    concluded_at?: string | null
    location: string | null
    primary_color: string
    competition: { name: string }
  }
  teamCount: number
}) {
  return (
    <Link
      href={`/tournaments/${e.slug}`}
      className="group flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5 transition-transform hover:-translate-y-1"
    >
      <div className="h-2" style={{ background: e.primary_color }} />
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <Avatar name={e.competition.name} color={e.primary_color} size="lg" square />
          <PhaseChip edition={e} />
        </div>
        <div>
          <h3 className="font-display text-2xl font-extrabold uppercase leading-none tracking-tight group-hover:underline">
            {e.competition.name}
          </h3>
          <p className="mt-1 text-xs font-bold uppercase tracking-wider text-ink/65">
            {e.season_label} · {FORMAT_LABEL[e.format]}
          </p>
        </div>
        <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink/70">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4" aria-hidden />
            {dateRange(e.starts_on, e.ends_on)}
          </span>
          {e.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4" aria-hidden />
              {e.location}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-4" aria-hidden />
            {teamCount} teams
          </span>
        </div>
      </div>
    </Link>
  )
}
