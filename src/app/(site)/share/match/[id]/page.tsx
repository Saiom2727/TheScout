import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { avatarUrl } from '@/lib/avatar'
import { formatTime } from '@/lib/format-time'
import { isPlayed } from '@/lib/sports/types'
import { env } from '@/lib/env'
import { getMatch, getMatchEvents } from '@/features/matches/queries'
import { ShareStudio } from '@/features/share/studio'
import type { CardData, TrustLabel } from '@/features/share/render'
import { teamScorers } from '@/features/share/scorers'
import { PageHeading } from '@/ui/misc'
import { kitOf } from '@/ui/kit'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const m = z.uuid().safeParse(id).success ? await getMatch(id) : null
  return { title: m?.status === 'scheduled' ? 'Match poster' : 'Share card' }
}

const TRUST: Record<string, TrustLabel> = {
  verified: 'Verified',
  confirmed: 'Confirmed',
  disputed: 'Disputed',
}

export default async function ShareMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const m = await getMatch(id)
  if (!m) notFound()
  // Before kick-off it's a match poster; nothing to share for a postponed or cancelled match.
  const upcoming = m.status === 'scheduled'
  if (!upcoming && !isPlayed(m.status)) redirect(`/matches/${m.id}`)
  const events = upcoming ? [] : await getMatchEvents(id)
  // Every goal is on the card (grouped per scorer), so a 7–0 shows all 7.
  const scorers = (teamId: string) => teamScorers(events, teamId)
  const short = (t: { name: string; short_name: string | null }) =>
    t.short_name ?? t.name.slice(0, 3).toUpperCase()
  const side = (t: typeof m.home) => ({
    name: t.name,
    short: short(t),
    color: kitOf(t),
    logo: avatarUrl(t.logo_path),
  })
  const common = {
    competition: m.edition ? `${m.edition.competition.name} ${m.edition.season_label}` : 'Friendly',
    round: m.round_label,
    url: `${env.NEXT_PUBLIC_SITE_URL}/matches/${m.id}`,
  }
  const zone = m.timezone || 'UTC'
  const data: CardData = upcoming
    ? {
        ...common,
        kind: 'poster',
        day: m.kickoff_at && formatTime(m.kickoff_at, 'day', zone),
        time: m.kickoff_at && formatTime(m.kickoff_at, 'time', zone),
        venue: m.venue,
        home: side(m.home),
        away: side(m.away),
      }
    : {
        ...common,
        kind: 'match',
        date: m.kickoff_at
          ? new Intl.DateTimeFormat('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              timeZone: zone,
            }).format(new Date(m.kickoff_at))
          : '',
        home: { ...side(m.home), score: m.home_score },
        away: { ...side(m.away), score: m.away_score },
        pens: m.home_pens != null && m.away_pens != null ? `${m.home_pens}–${m.away_pens}` : null,
        scorers: { home: scorers(m.home.id), away: scorers(m.away.id) },
        trust: TRUST[m.trust] ?? 'Pending',
      }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <Link
        href={`/matches/${m.id}`}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> Back to match
      </Link>
      <PageHeading
        title={upcoming ? 'Match poster' : 'Share card'}
        kicker={`${m.home.name} v ${m.away.name}`}
      />
      <ShareStudio
        data={data}
        fileName={`scout-${upcoming ? 'matchday-' : ''}${m.home.slug}-${m.away.slug}`}
      />
    </div>
  )
}
