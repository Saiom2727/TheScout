import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import { avatarUrl } from '@/lib/avatar'
import { env } from '@/lib/env'
import { formatTime } from '@/lib/format-time'
import type { TeamLite } from '@/lib/sports/types'
import { utcToZonedLocal } from '@/lib/time'
import { getEditionBySlug, getEditionMatches } from '@/features/competitions/queries'
import type { ScheduleCardData } from '@/features/share/render'
import { matchDays, NO_DATE, pickDay } from '@/features/share/schedule'
import { ShareStudio } from '@/features/share/studio'
import { cx } from '@/ui/cx'
import { kitOf } from '@/ui/kit'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Match day card' }

const side = (t: TeamLite) => ({
  name: t.name,
  short: t.short_name ?? t.name.slice(0, 3).toUpperCase(),
  color: kitOf(t),
  logo: avatarUrl(t.logo_path),
})

/** A tournament's fixtures for one day (`?day=YYYY-MM-DD`, else the next one) as a share card. */
export default async function ShareSchedulePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ day?: string | string[] }>
}) {
  const { slug } = await params
  const { day: wanted } = await searchParams
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  const zone = e.timezone || 'UTC'
  const days = matchDays(await getEditionMatches(e.id), zone)
  const today = utcToZonedLocal(new Date().toISOString(), zone).slice(0, 10)
  const day = pickDay(days, typeof wanted === 'string' ? wanted : undefined, today)
  // Nothing left to play.
  if (!day) redirect(`/tournaments/${e.slug}`)

  // One ground for the whole day goes in the heading; otherwise each match names its own.
  const venues = new Set(day.matches.map((m) => m.venue))
  const venue = venues.size === 1 ? day.matches[0]!.venue : null
  const name = [e.competition.name, e.season_label].filter(Boolean).join(' ')
  const label = (d: (typeof days)[number]) =>
    d.key === NO_DATE ? 'No date yet' : formatTime(d.matches[0]!.kickoff_at, 'day', zone)
  const data: ScheduleCardData = {
    kind: 'schedule',
    tournament: name,
    color: kitOf(e),
    day: day.key === NO_DATE ? null : label(day),
    venue,
    matches: day.matches.map((m) => ({
      time: m.kickoff_at && formatTime(m.kickoff_at, 'time', zone),
      round: m.round_label,
      venue: venue ? null : m.venue,
      home: side(m.home),
      away: side(m.away),
    })),
    url: `${env.NEXT_PUBLIC_SITE_URL}/tournaments/${e.slug}`,
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <Link
        href={`/tournaments/${e.slug}`}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> Back to tournament
      </Link>
      <PageHeading title="Match day card" kicker={name} />
      {days.length > 1 && (
        <nav aria-label="Match day" className="mb-6 flex gap-2 overflow-x-auto pb-1">
          {days.map((d) => (
            <Link
              key={d.key}
              href={`/share/tournament/${e.slug}/schedule?day=${d.key}`}
              aria-current={d.key === day.key ? 'page' : undefined}
              replace
              scroll={false}
              className={cx(
                'shrink-0 rounded-xl border-2 px-4 py-2 text-sm font-semibold',
                d.key === day.key ? 'border-ink bg-ink text-white' : 'border-ink/10',
              )}
            >
              {label(d)}
            </Link>
          ))}
        </nav>
      )}
      <ShareStudio data={data} fileName={`scout-${e.slug}-${day.key}`} />
    </div>
  )
}
