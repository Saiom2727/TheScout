import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import { env } from '@/lib/env'
import {
  defaultBucket,
  getPerson,
  getPersonCareerTotals,
  getPersonMemberships,
} from '@/features/identity/queries'
import { ShareStudio } from '@/features/share/studio'
import type { PlayerCardData } from '@/features/share/render'
import { PageHeading } from '@/ui/misc'

const BUCKET_LABEL = { verified: 'Verified', confirmed: 'Confirmed', pending: 'Pending' } as const

export const metadata: Metadata = { title: 'Player card' }

export default async function SharePlayerPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  const person = await getPerson(handle)
  if (!person) notFound()
  const memberships = await getPersonMemberships(person.profile.id)
  const byTrust = await getPersonCareerTotals(memberships.filter((m) => m.role === 'player').map((m) => m.id))
  const bucket = defaultBucket(byTrust)
  const totals = byTrust[bucket]
  const current = memberships.find((m) => m.status === 'active')
  const data: PlayerCardData = {
    kind: 'player',
    name: person.actor.display_name,
    handle: person.actor.handle,
    team: current?.team.name ?? null,
    stats: [
      { label: 'Goals', value: totals.goals },
      { label: 'Assists', value: totals.assists },
    ],
    filterLabel: `${BUCKET_LABEL[bucket]} matches only`,
    url: `${env.NEXT_PUBLIC_SITE_URL}/u/${person.actor.handle}`,
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <Link
        href={`/u/${person.actor.handle}`}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> Back to profile
      </Link>
      <PageHeading title="Player card" kicker={`@${person.actor.handle}`} />
      <ShareStudio data={data} fileName={`scout-${person.actor.handle}`} />
    </div>
  )
}
