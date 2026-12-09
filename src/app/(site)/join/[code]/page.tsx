import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Trophy } from 'lucide-react'
import { getMe, getViewer } from '@/lib/auth/viewer'
import { getEditionForInvite } from '@/features/competitions/queries'
import { JoinTournamentForm } from '@/features/competitions/components'
import { getMyManagedTeams } from '@/features/teams/queries'
import { ButtonLink } from '@/ui/button'
import { Avatar, EmptyState } from '@/ui/misc'

export const metadata: Metadata = { title: 'Join a tournament', robots: { index: false } }

const FORMAT = { league: 'League', groups: 'Group stage + knockouts', knockout: 'Knockout' } as const

/** Where a tournament invite link lands. Works for teams already on The Scout and new ones. */
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!/^[a-f0-9]{32}$/i.test(code)) notFound()
  const e = await getEditionForInvite(code)
  const here = `/join/${code}`

  if (!e)
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-16">
        <EmptyState
          icon={<Trophy className="size-6" />}
          title="This invite link no longer works"
          hint="Ask the organiser for a new link."
        />
      </div>
    )

  const viewer = await getViewer()
  const me = viewer ? await getMe() : null
  if (viewer && !me) redirect(`/onboarding?next=${encodeURIComponent(here)}`)
  const myTeams = me ? await getMyManagedTeams() : []

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:py-16">
      <div className="mb-8 flex items-center gap-4">
        <Avatar name={e.name} color={e.primary_color} size="xl" square />
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-ink/65">You’re invited to</p>
          <h1 className="font-display text-4xl font-extrabold uppercase italic leading-none">{e.name}</h1>
          <p className="mt-1 text-sm text-ink/70">
            {[e.season_label, FORMAT[e.format], e.location, `${e.team_count} teams so far`]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      </div>

      {e.concluded ? (
        <p className="rounded-2xl bg-ink/5 p-4 text-sm">
          This tournament has finished, so it can’t take new teams.
        </p>
      ) : !me ? (
        <div className="flex flex-col gap-3 rounded-3xl bg-white p-6 ring-1 ring-ink/5">
          <p className="font-semibold">Enter your team in a minute.</p>
          <p className="text-sm text-ink/70">
            Not on The Scout yet? Create a free account, then create your team on the next screen.
          </p>
          <ButtonLink href={`/sign-up?next=${encodeURIComponent(here)}`}>Create account</ButtonLink>
          <ButtonLink href={`/log-in?next=${encodeURIComponent(here)}`} variant="secondary">
            I already have an account
          </ButtonLink>
        </div>
      ) : (
        <div className="rounded-3xl bg-white p-6 ring-1 ring-ink/5">
          <JoinTournamentForm code={code.toLowerCase()} myTeams={myTeams} />
          <p className="mt-4 text-xs text-ink/65">
            Your team goes straight into the tournament. The organiser can move it to another group or remove
            it.
          </p>
        </div>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href={`/tournaments/${e.slug}`} className="font-semibold underline">
          See the tournament
        </Link>
      </p>
    </div>
  )
}
