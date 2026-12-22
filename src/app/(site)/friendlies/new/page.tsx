import type { Metadata } from 'next'
import Link from 'next/link'
import { requireMe } from '@/lib/auth/viewer'
import { LogFriendlyForm } from '@/features/notifications/components'
import { getMyManagedTeams } from '@/features/teams/queries'
import { ButtonLink } from '@/ui/button'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Log a friendly' }

export default async function LogFriendlyPage() {
  await requireMe('/friendlies/new')
  const teams = await getMyManagedTeams()
  const today = new Date().toISOString().slice(0, 10)
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
      <PageHeading title="Log a friendly" kicker="Result" />
      {teams.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-3xl bg-white p-6 ring-1 ring-ink/10">
          <p className="text-sm text-ink/75">You need a team you run before you can log its results.</p>
          <ButtonLink href="/teams/new">Create a team</ButtonLink>
        </div>
      ) : (
        <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/10 sm:p-6">
          <LogFriendlyForm myTeams={teams.map((t) => ({ id: t.id, name: t.name }))} today={today} />
        </div>
      )}
      <p className="mt-6 text-sm text-ink/65">
        Not played yet?{' '}
        <Link href="/friendlies/poster" className="font-semibold underline">
          Make a match poster
        </Link>
        .
      </p>
      <p className="mt-2 text-sm text-ink/65">
        Running a tournament instead?{' '}
        <Link href="/tournaments/new" className="font-semibold underline">
          Create one
        </Link>
        .
      </p>
    </div>
  )
}
