import type { Metadata } from 'next'
import { requireMe } from '@/lib/auth/viewer'
import { CreateOrgForm } from '@/features/orgs/components'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Create an organisation' }

export default async function NewOrgPage() {
  await requireMe('/orgs/new')
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <PageHeading title="New organisation" kicker="Club · college · academy" />
      <p className="-mt-4 mb-8 text-ink/70">
        An organisation can run several teams (first team, U18s, women’s…) and have several admins. You’ll be
        its owner.
      </p>
      <CreateOrgForm />
    </div>
  )
}
