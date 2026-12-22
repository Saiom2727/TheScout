import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { avatarUrl } from '@/lib/avatar'
import { isPlayed } from '@/lib/sports/types'
import { env } from '@/lib/env'
import { getMatch, getMatchEvents } from '@/features/matches/queries'
import { ShareStudio } from '@/features/share/studio'
import type { MatchCardData, TrustLabel } from '@/features/share/render'
import { teamScorers } from '@/features/share/scorers'
import { PageHeading } from '@/ui/misc'
import { kitOf } from '@/ui/kit'

export const metadata: Metadata = { title: 'Share card' }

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
  // Nothing to share before kick-off (or for a postponed/cancelled match).
  if (!isPlayed(m.status)) redirect(`/matches/${m.id}`)
  const events = await getMatchEvents(id)
  // Every goal is on the card (grouped per scorer), so a 7–0 shows all 7.
  const scorers = (teamId: string) => teamScorers(events, teamId)
  const short = (t: { name: string; short_name: string | null }) =>
    t.short_name ?? t.name.slice(0, 3).toUpperCase()
  const data: MatchCardData = {
    kind: 'match',
    competition: m.edition ? `${m.edition.competition.name} ${m.edition.season_label}` : 'Friendly',
    round: m.round_label,
    date: m.kickoff_at
      ? new Intl.DateTimeFormat('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: m.timezone || 'UTC',
        }).format(new Date(m.kickoff_at))
      : '',
    home: {
      name: m.home.name,
      short: short(m.home),
      color: kitOf(m.home),
      logo: avatarUrl(m.home.logo_path),
      score: m.home_score,
    },
    away: {
      name: m.away.name,
      short: short(m.away),
      color: kitOf(m.away),
      logo: avatarUrl(m.away.logo_path),
      score: m.away_score,
    },
    pens: m.home_pens != null && m.away_pens != null ? `${m.home_pens}–${m.away_pens}` : null,
    scorers: { home: scorers(m.home.id), away: scorers(m.away.id) },
    trust: TRUST[m.trust] ?? 'Pending',
    url: `${env.NEXT_PUBLIC_SITE_URL}/matches/${m.id}`,
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <Link
        href={`/matches/${m.id}`}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> Back to match
      </Link>
      <PageHeading title="Share card" kicker={`${m.home.name} v ${m.away.name}`} />
      <ShareStudio data={data} fileName={`scout-${m.home.slug}-${m.away.slug}`} />
    </div>
  )
}
