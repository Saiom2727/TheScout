import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getMe, getViewer } from '@/lib/auth/viewer'
import { RequestToJoinForm } from '@/features/competitions/components'
import { MAX_TEAMS_PER_PERSON } from '@/features/competitions/limits'
import {
  getEditionBySlug,
  getEntries,
  getMyEntryRequest,
  getMyStaffRole,
} from '@/features/competitions/queries'
import { getMyManagedTeams } from '@/features/teams/queries'
import { ButtonLink } from '@/ui/button'

export const metadata: Metadata = { title: 'Ask to join', robots: { index: false } }

/** Anyone can ask the organisers to let their team in; organisers accept from Manage. */
export default async function RequestToJoinPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  const here = `/tournaments/${e.slug}/request`
  const viewer = await getViewer()
  const me = viewer ? await getMe() : null
  if (viewer && !me) redirect(`/onboarding?next=${encodeURIComponent(here)}`)

  let body: React.ReactNode
  if (e.concluded_at) {
    body = <p className="text-sm">This tournament has finished, so it can’t take new teams.</p>
  } else if (!e.registration_open) {
    body = (
      <p className="text-sm">
        Registration is closed: the organiser isn’t taking new teams right now. Check back later, or contact
        them directly.
      </p>
    )
  } else if (!me) {
    body = (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink/70">
          Sign in so the organiser knows who’s asking. New here? It takes a minute.
        </p>
        <ButtonLink href={`/sign-up?next=${encodeURIComponent(here)}`}>Create account</ButtonLink>
        <ButtonLink href={`/log-in?next=${encodeURIComponent(here)}`} variant="secondary">
          I already have an account
        </ButtonLink>
      </div>
    )
  } else if (await getMyStaffRole(e.id)) {
    body = (
      <p className="text-sm">
        You help run this tournament. Add teams from{' '}
        <Link href={`/tournaments/${e.slug}/manage`} className="font-semibold underline">
          Manage
        </Link>
        .
      </p>
    )
  } else {
    const [mine, entries, teams] = await Promise.all([
      getMyEntryRequest(e.id),
      getEntries(e.id),
      getMyManagedTeams(),
    ])
    const entered = new Set(entries.map((x) => x.team.id))
    const myEntered = teams.filter((t) => entered.has(t.id))
    if (myEntered.length >= MAX_TEAMS_PER_PERSON) {
      body = (
        <p role="status" className="rounded-2xl bg-ink/5 p-4 text-sm">
          You’ve already entered {myEntered.map((t) => t.name).join(' and ')}. One person can enter up to{' '}
          {MAX_TEAMS_PER_PERSON} teams in a tournament.
        </p>
      )
    } else if (mine?.status === 'pending') {
      body = (
        <p role="status" className="rounded-2xl bg-volt p-4 font-semibold">
          Your request for {mine.team?.name ?? mine.team_name} is waiting for the organiser. They’ll review it
          and may call you.
        </p>
      )
    } else {
      body = (
        <>
          {mine?.status === 'declined' && (
            <p className="mb-4 rounded-2xl bg-ink/5 p-4 text-sm">
              Your last request was declined. You can ask again.
            </p>
          )}
          {myEntered.length > 0 && (
            <p className="mb-4 rounded-2xl bg-ink/5 p-4 text-sm">
              {myEntered.map((t) => t.name).join(' and ')} {myEntered.length === 1 ? 'is' : 'are'} already in.
              You can enter {MAX_TEAMS_PER_PERSON - myEntered.length} more team.
            </p>
          )}
          <RequestToJoinForm
            editionId={e.id}
            slug={e.slug}
            myTeams={teams.filter((t) => !entered.has(t.id))}
            defaultName={me.displayName}
          />
        </>
      )
    }
  }

  return (
    <div className="mx-auto w-full max-w-lg">
      <h2 className="font-display text-3xl font-extrabold uppercase">Ask to join</h2>
      <p className="mb-6 mt-1 text-sm text-ink/70">
        Send your team and contact details to the organisers. They’ll review it and may call you.
      </p>
      <div className="rounded-3xl bg-white p-6 ring-1 ring-ink/5">{body}</div>
    </div>
  )
}
