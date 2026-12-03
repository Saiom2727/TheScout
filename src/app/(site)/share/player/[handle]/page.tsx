import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { env } from '@/lib/env'
import { getPerson, getPersonCareerTotals, getPersonMemberships } from '@/features/identity/queries'
import { ShareStudio } from '@/features/share/studio'
import type { PlayerCardData } from '@/features/share/render'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Player card' }

export default async function SharePlayerPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  const person = await getPerson(handle)
  if (!person) notFound()
  const memberships = await getPersonMemberships(person.profile.id)
  const totals = await getPersonCareerTotals(memberships.filter((m) => m.role === 'player').map((m) => m.id))
  const current = memberships.find((m) => m.status === 'active')
  const data: PlayerCardData = {
    kind: 'player',
    name: person.actor.display_name,
    handle: person.actor.handle,
    team: current?.team.name ?? null,
    stats: [
      { label: 'Apps', value: totals.apps },
      { label: 'Goals', value: totals.goals },
      { label: 'Assists', value: totals.assists },
    ],
    filterLabel: 'All logged matches · includes pending results',
    url: `${env.NEXT_PUBLIC_SITE_URL}/u/${person.actor.handle}`,
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <PageHeading title="Player card" kicker={`@${person.actor.handle}`} />
      <ShareStudio data={data} fileName={`scout-${person.actor.handle}`} />
    </div>
  )
}
