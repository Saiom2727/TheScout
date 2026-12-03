import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { requireMe } from '@/lib/auth/viewer'
import { removeRosterSpot, resolveClaim } from '@/features/teams/actions'
import { AddSpotForm, EditTeamForm } from '@/features/teams/components'
import { cancelTeamInvite } from '@/features/notifications/actions'
import { InviteToTeamForm } from '@/features/notifications/components'
import {
  canManageTeam,
  getOpenTeamInvites,
  getRoster,
  getTeamBySlug,
  type RosterRow,
} from '@/features/teams/queries'
import { ButtonLink } from '@/ui/button'
import { ActionButton } from '@/ui/client'
import { PageHeading, SectionTitle } from '@/ui/misc'

export const metadata: Metadata = { title: 'Manage team' }

export default async function ManageTeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  await requireMe(`/teams/${slug}/manage`)
  const team = await getTeamBySlug(slug)
  if (!team) notFound()
  if (!(await canManageTeam(team.org_id))) redirect(`/teams/${slug}`)
  const [all, invites] = await Promise.all([getRoster(team.id), getOpenTeamInvites(team.id)])
  const roster = all.filter((r) => r.status === 'active')
  const players = roster.filter((r) => r.role === 'player')
  const staff = roster.filter((r) => r.role !== 'player')
  const claims = roster.filter((r) => r.claim_profile_id)

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <Link
        href={`/teams/${slug}`}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> Back to team
      </Link>
      <PageHeading title="Manage" kicker={team.name} />
      <div className="mb-8">
        <ButtonLink href="/friendlies/new" variant="volt" size="sm">
          Log a friendly result
        </ButtonLink>
      </div>

      {claims.length > 0 && (
        <section className="mb-10 rounded-3xl bg-volt p-5">
          <h2 className="mb-3 font-display text-xl font-extrabold uppercase">Profile claims</h2>
          <ul className="flex flex-col gap-2">
            {claims.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3">
                <span className="flex-1 text-sm">
                  <Link href={`/u/${c.claimant?.actor.handle}`} className="font-bold underline">
                    @{c.claimant?.actor.handle}
                  </Link>{' '}
                  says they are <b>{c.display_name}</b>
                </span>
                <ActionButton
                  action={resolveClaim.bind(null, c.id, true)}
                  className="rounded-full bg-ink px-4 py-1.5 text-sm font-bold text-white"
                >
                  Approve
                </ActionButton>
                <ActionButton
                  action={resolveClaim.bind(null, c.id, false)}
                  className="rounded-full px-4 py-1.5 text-sm font-semibold hover:bg-ink/5"
                >
                  Reject
                </ActionButton>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-10 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-8">
          <RosterList title="Players" rows={players} />
          <RosterList title="Coaches & staff" rows={staff} />
        </div>
        <div className="flex flex-col gap-10">
          <section className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
            <SectionTitle>Invite by @handle</SectionTitle>
            <InviteToTeamForm teamId={team.id} />
            {invites.length > 0 && (
              <ul className="mt-5 flex flex-col gap-2" aria-label="Pending invites">
                {invites.map((i) => (
                  <li key={i.id} className="flex items-center gap-2 rounded-2xl bg-paper px-3 py-2 text-sm">
                    <span className="flex-1">
                      @{i.person?.actor.handle ?? i.display_name} · {i.role} ·{' '}
                      <span className="text-ink/65">invited</span>
                    </span>
                    <ActionButton
                      action={cancelTeamInvite.bind(null, i.id)}
                      className="rounded-full px-3 py-1 text-xs font-semibold text-live hover:bg-live/10"
                    >
                      Cancel
                    </ActionButton>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
            <SectionTitle>Add without an account</SectionTitle>
            <AddSpotForm
              teamId={team.id}
              takenNumbers={players.map((p) => p.jersey_number).filter((n): n is number => n != null)}
            />
          </section>
          <section>
            <SectionTitle>Team details</SectionTitle>
            <EditTeamForm team={team} />
          </section>
        </div>
      </div>
    </div>
  )
}

function RosterList({ title, rows }: { title: string; rows: RosterRow[] }) {
  return (
    <section>
      <SectionTitle count={rows.length}>{title}</SectionTitle>
      {rows.length === 0 ? (
        <p className="text-sm text-ink/65">Nobody yet. Add them with the form.</p>
      ) : (
        <ul className="divide-y divide-ink/5 rounded-3xl bg-white ring-1 ring-ink/5">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 p-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink font-display text-lg font-extrabold italic text-white">
                {r.role === 'player' ? (r.jersey_number ?? '–') : r.display_name[0]?.toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {r.display_name} {r.is_captain && <span className="text-xs font-bold">(C)</span>}
                </p>
                <p className="text-xs text-ink/65">
                  {[
                    r.position,
                    r.staff_title,
                    r.person ? `linked to @${r.person.actor.handle}` : 'no account linked',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <ActionButton
                action={removeRosterSpot.bind(null, r.id)}
                confirm={`Remove ${r.display_name}? Their past goals and cards stay on record.`}
                className="rounded-full px-3 py-1.5 text-sm font-semibold text-live hover:bg-live/10"
              >
                Remove
              </ActionButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
