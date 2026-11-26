import type { Metadata } from 'next'
import { requireMe } from '@/lib/auth/viewer'
import { CreateCompetitionForm } from '@/features/competitions/components'
import { getMyOrgs } from '@/features/identity/queries'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Host a tournament' }

export default async function NewTournamentPage() {
  await requireMe('/tournaments/new')
  const orgs = (await getMyOrgs())
    .filter((m) => ['owner', 'admin', 'manager'].includes(m.role) && m.org.kind !== 'community')
    .map((m) => ({ id: m.org.id, name: m.org.actor.display_name }))
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <PageHeading title="Host a tournament" kicker="Step 1 of 3" />
      <p className="-mt-4 mb-8 text-ink/70">
        Set up the basics. Next you’ll enter teams, then generate fixtures. You can change everything later.
      </p>
      <CreateCompetitionForm orgs={orgs} />
    </div>
  )
}
