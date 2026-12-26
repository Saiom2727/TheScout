import { IntentLink as Link } from '@/ui/link'
import { CalendarDays, Clock, MapPin, Shirt, Users } from 'lucide-react'
import { formatTime } from '@/lib/format-time'
import { cx } from '@/ui/cx'
import { Chip } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'
import { editionPhase } from './queries'

/** Columns an EditionCard needs. `next` is the next scheduled fixture (see withNextFixture). */
export const EDITION_CARD_SELECT =
  'id, slug, season_label, format, starts_on, ends_on, start_time, concluded_at, location, primary_color, logo_path, team_size, registration_open, timezone, competition:competitions!inner(name), entries(count), next:matches(kickoff_at)'

/** Narrow the embedded `next` list to the soonest upcoming fixture. */
export function withNextFixture<
  Q extends {
    eq: (c: string, v: string) => Q
    gte: (c: string, v: string) => Q
    order: (c: string, o: { ascending: boolean; referencedTable: string }) => Q
    limit: (n: number, o: { referencedTable: string }) => Q
  },
>(query: Q): Q {
  return query
    .eq('next.status', 'scheduled')
    .gte('next.kickoff_at', new Date().toISOString())
    .order('kickoff_at', { ascending: true, referencedTable: 'next' })
    .limit(1, { referencedTable: 'next' })
}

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

/** "Registration open/closed" while a tournament hasn't finished. */
export function RegistrationChip({
  edition,
  className,
}: {
  edition: {
    registration_open: boolean
    concluded_at?: string | null
    starts_on: string | null
    ends_on: string | null
  }
  className?: string
}) {
  if (editionPhase(edition) === 'completed') return null
  return edition.registration_open ? (
    <Chip className={cx('bg-success/10 text-success', className)}>Registration open</Chip>
  ) : (
    <Chip className={className}>Registration closed</Chip>
  )
}

export function dateRange(start: string | null, end: string | null) {
  const f = (d: string) => formatTime(`${d}T12:00:00Z`, 'date', 'UTC')
  if (!start && !end) return 'Dates TBD'
  if (start && end) return start === end ? f(start) : `${f(start)} – ${f(end)}`
  return start ? `From ${f(start)}` : `Until ${f(end!)}`
}

/** "18:30" from a Postgres time ("18:30:00"). */
export function clockTime(t: string | null | undefined) {
  return t ? t.slice(0, 5) : null
}

/** "5-a-side" etc. */
export function sideLabel(size: number | null | undefined) {
  return size ? `${size}-a-side` : null
}

const FORMAT_LABEL = { league: 'League', groups: 'Groups + knockout', knockout: 'Knockout' } as const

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
    start_time?: string | null
    concluded_at?: string | null
    location: string | null
    primary_color: string
    logo_path?: string | null
    team_size?: number | null
    registration_open?: boolean
    timezone?: string
    next?: { kickoff_at: string | null }[]
    competition: { name: string }
  }
  teamCount: number
}) {
  const start = clockTime(e.start_time)
  const next = e.next?.[0]?.kickoff_at
  const side = sideLabel(e.team_size)
  return (
    <Link
      href={`/tournaments/${e.slug}`}
      className="group relative flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5 transition-transform hover:-translate-y-1 hover:ring-ink/15"
    >
      <div
        className="theme-fixed relative flex items-start justify-between gap-3 overflow-hidden px-5 pb-10 pt-5"
        style={{ background: `linear-gradient(135deg, ${e.primary_color} 0%, #0c0d10 85%)` }}
      >
        <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap gap-1.5">
          <PhaseChip edition={e} />
          {e.registration_open !== undefined && (
            <RegistrationChip
              edition={{ ...e, registration_open: e.registration_open }}
              className={e.registration_open ? 'bg-volt text-ink' : 'bg-white/15 text-white'}
            />
          )}
        </div>
        {side && (
          <span className="relative inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
            <Shirt className="size-3.5" aria-hidden /> {side}
          </span>
        )}
      </div>
      <div className="-mt-7 flex flex-1 flex-col gap-4 px-5 pb-5">
        <TeamBadge
          name={e.competition.name}
          color={e.primary_color}
          logoPath={e.logo_path}
          size="lg"
          className="relative rounded-2xl ring-4 ring-white"
        />
        <div>
          <h3 className="font-display text-2xl font-extrabold uppercase leading-none tracking-tight group-hover:underline">
            {e.competition.name}
          </h3>
          <p className="mt-1 text-xs font-bold uppercase tracking-wider text-ink/65">
            {e.season_label} · {FORMAT_LABEL[e.format]}
          </p>
        </div>
        <ul className="mt-auto grid gap-1.5 text-sm text-ink/75">
          <li className="flex items-center gap-2">
            <CalendarDays className="size-4 shrink-0" aria-hidden />
            <span>
              {dateRange(e.starts_on, e.ends_on)}
              {start && ` · ${start}`}
            </span>
          </li>
          {next && (
            <li className="flex items-center gap-2">
              <Clock className="size-4 shrink-0" aria-hidden />
              <span>Next match {formatTime(next, 'datetime', e.timezone)}</span>
            </li>
          )}
          <li className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{e.location ?? 'Venue TBC'}</span>
          </li>
          <li className="flex items-center gap-2">
            <Users className="size-4 shrink-0" aria-hidden />
            <span>
              {teamCount} {teamCount === 1 ? 'team' : 'teams'}
            </span>
          </li>
        </ul>
      </div>
    </Link>
  )
}
