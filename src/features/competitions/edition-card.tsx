import { IntentLink as Link } from '@/ui/link'
import { CalendarDays, Clock, MapPin, Users } from 'lucide-react'
import { formatTime } from '@/lib/format-time'
import { cx } from '@/ui/cx'
import { Fabric } from '@/ui/fabric'
import { fitWords, kitOf, printStyle } from '@/ui/kit'
import { Chip } from '@/ui/misc'
import { editionPhase } from './queries'

/** Columns an EditionCard needs. `next` is the next scheduled fixture (see withNextFixture). */
export const EDITION_CARD_SELECT =
  'id, slug, season_label, format, starts_on, ends_on, start_time, concluded_at, location, primary_color, secondary_color, kit_pattern, team_size, registration_open, timezone, competition:competitions!inner(name), entries(count), next:matches(kickoff_at)'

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
  return <Chip tone="strong">Upcoming</Chip>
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
    secondary_color: string
    kit_pattern: string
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
    <Link href={`/tournaments/${e.slug}`} className="group flex flex-col">
      <Fabric color={kitOf(e)} className="@container flex h-36 items-end px-8 pb-4">
        <h3
          className="line-clamp-3 font-display font-extrabold leading-[1.1] [overflow-wrap:anywhere] group-hover:underline"
          style={{ ...printStyle(kitOf(e)), fontSize: fitWords(e.competition.name, '100cqw', '1.7rem') }}
        >
          {e.competition.name}
        </h3>
      </Fabric>
      <div className="flex flex-1 flex-col gap-2.5 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <PhaseChip edition={e} />
          {e.registration_open !== undefined && (
            <RegistrationChip edition={{ ...e, registration_open: e.registration_open }} />
          )}
        </div>
        <p className="text-sm font-semibold">
          {e.season_label} · {FORMAT_LABEL[e.format]}
          {side && ` · ${side}`}
        </p>
        <ul className="grid gap-1.5 text-sm text-ink/75">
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
