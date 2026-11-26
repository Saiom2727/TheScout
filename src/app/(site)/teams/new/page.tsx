import type { Metadata } from 'next'
import { requireMe } from '@/lib/auth/viewer'
import { getMyOrgs } from '@/features/identity/queries'
import { CreateTeamForm } from '@/features/teams/components'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Create a team' }

export default async function NewTeamPage({ searchParams }: { searchParams: Promise<{ org?: string }> }) {
  await requireMe('/teams/new')
  const { org } = await searchParams
  const orgs = (await getMyOrgs())
    .filter((m) => ['owner', 'admin', 'manager'].includes(m.role) && m.org.kind !== 'community')
    .map((m) => ({ id: m.org.id, name: m.org.actor.display_name }))
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <PageHeading title="Create a team" />
      <CreateTeamForm orgs={orgs} defaultOrg={orgs.some((o) => o.id === org) ? org : undefined} />
    </div>
  )
}
