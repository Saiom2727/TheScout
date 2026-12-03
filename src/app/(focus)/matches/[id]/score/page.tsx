import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { requireMe } from '@/lib/auth/viewer'
import { LiveRefresher } from '@/features/matches/components'
import { getActivePlayers, getMatch, getMatchPermission } from '@/features/matches/queries'
import { TapPad } from '@/features/matches/tap-pad'

export const metadata: Metadata = { title: 'Tap-Pad' }

export default async function TapPadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await requireMe(`/matches/${id}/score`)
  if (!z.uuid().safeParse(id).success) notFound()
  const match = await getMatch(id)
  if (!match) notFound()
  if (!(await getMatchPermission(match))) redirect(`/matches/${id}`)
  const [home, away] = await Promise.all([getActivePlayers(match.home.id), getActivePlayers(match.away.id)])
  return (
    <>
      <LiveRefresher matchId={match.id} />
      <TapPad match={match} homePlayers={home} awayPlayers={away} />
    </>
  )
}
