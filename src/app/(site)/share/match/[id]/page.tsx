import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { env } from '@/lib/env'
import { getMatch, getMatchEvents } from '@/features/matches/queries'
import { ShareStudio } from '@/features/share/studio'
import type { MatchCardData, TrustLabel } from '@/features/share/render'
import { groupScorers } from '@/features/share/scorers'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Share card' }

const TRUST: Record<string, TrustLabel> = {
  verified: 'Verified',
  confirmed: 'Confirmed',
  disputed: 'Disputed',
}

export default async function ShareMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [m, events] = await Promise.all([getMatch(id), getMatchEvents(id)])
  if (!m) notFound()
  // Every goal is on the card (grouped per scorer), so a 7–0 shows all 7.
  const scorers = (teamId: string) =>
    groupScorers(
      events
        .filter((e) =>
          e.type === 'goal' || e.type === 'penalty_goal'
            ? e.team_id === teamId
            : e.type === 'own_goal' && e.team_id !== teamId,
        )
        .map((e) => ({
          name: e.scorer?.display_name ?? null,
          tag:
            e.type === 'own_goal'
              ? (' (OG)' as const)
              : e.type === 'penalty_goal'
                ? (' (P)' as const)
                : ('' as const),
          minute: e.minute,
        })),
    )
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
    home: { name: m.home.name, short: short(m.home), color: m.home.primary_color, score: m.home_score },
    away: { name: m.away.name, short: short(m.away), color: m.away.primary_color, score: m.away_score },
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
