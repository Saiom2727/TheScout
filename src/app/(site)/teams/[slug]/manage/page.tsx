import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { avatarUrl } from '@/lib/avatar'
import { requireMe } from '@/lib/auth/viewer'
import { PhotoUpload } from '@/features/identity/photo-upload'
import {
  deleteTeam,
  grantCaptainOwnership,
  removeRosterSpot,
  removeTeamAccess,
  resolveClaim,
  setTeamLogo,
} from '@/features/teams/actions'
import {
  AddSpotForm,
  CaptainPicker,
  EditTeamForm,
  RosterSpotEditor,
  TeamAccessForm,
} from '@/features/teams/components'
import { cancelTeamInvite } from '@/features/notifications/actions'
import { InviteToTeamForm } from '@/features/notifications/components'
import {
  canManageTeam,
  getOpenTeamInvites,
  getRoster,
  getTeamAdmins,
  getTeamBySlug,
  type RosterRow,
} from '@/features/teams/queries'
import { ButtonLink } from '@/ui/button'
import { ActionButton } from '@/ui/client'
import { Avatar, PageHeading, SectionTitle } from '@/ui/misc'
import { kitOf } from '@/ui/kit'

export const metadata: Metadata = { title: 'Manage team' }

export default async function ManageTeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const me = await requireMe(`/teams/${slug}/manage`)
  const team = await getTeamBySlug(slug)
  if (!team) notFound()
  if (!(await canManageTeam(team.org_id))) redirect(`/teams/${slug}`)
  const [all, invites, { admins, myRole }] = await Promise.all([
    getRoster(team.id),
    getOpenTeamInvites(team.id),
    getTeamAdmins(team.org_id),
  ])
  const roster = all.filter((r) => r.status === 'active')
  const players = roster.filter((r) => r.role === 'player')
  const staff = roster.filter((r) => r.role !== 'player')
  const claims = roster.filter((r) => r.claim_profile_id)
  const canGrant = myRole === 'owner' || myRole === 'admin'
  const adminIds = new Set(admins.map((a) => a.profile_id))
  const captain = players.find((p) => p.is_captain && p.profile_id && p.person)
  const captainHandover = myRole === 'owner' && captain && !adminIds.has(captain.profile_id!) ? captain : null

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <Link
        href={`/teams/${slug}`}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> Back to team
      </Link>
      <PageHeading title="Manage" kicker={team.name} />
      <PhotoUpload
        userId={me.id}
        name={team.name}
        color={team.primary_color}
        badge={kitOf(team)}
        shortName={team.short_name}
        current={avatarUrl(team.logo_path)}
        save={setTeamLogo.bind(null, team.id)}
        fileStem="team"
        title="Team logo"
        square
        fit="contain"
        hint="Your crest or badge. PNG with a transparent background works best; the whole image is kept."
      />
      <div className="mb-8 flex flex-wrap gap-2">
        <ButtonLink href="/friendlies/new" variant="primary" size="sm">
          Log a friendly result
        </ButtonLink>
        <ButtonLink href={`/friendlies/poster?team=${team.slug}`} variant="secondary" size="sm">
          Make a match poster
        </ButtonLink>
        <ButtonLink href="#team-details" variant="secondary" size="sm">
          Change team colours or name
        </ButtonLink>
      </div>

      {claims.length > 0 && (
        <section className="mb-10 rounded-3xl bg-ink/5 p-5">
          <h2 className="mb-3 font-display text-xl font-extrabold">Profile claims</h2>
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
                  className="bg-ink px-4 py-1.5 text-sm font-bold text-white"
                >
                  Approve
                </ActionButton>
                <ActionButton
                  action={resolveClaim.bind(null, c.id, false)}
                  className="px-4 py-1.5 text-sm font-semibold hover:bg-ink/5"
                >
                  Reject
                </ActionButton>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-8">
          <div>
            {players.length > 1 && <CaptainPicker players={players} />}
            <RosterList title="Players" rows={players} />
          </div>
          <RosterList title="Coaches & staff" rows={staff} />
        </div>
        <div className="flex flex-col gap-10">
          <section className="rounded-3xl bg-white p-5 ring-1 ring-ink/10">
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
                      className="px-3 py-1 text-xs font-semibold text-live hover:bg-live/10"
                    >
                      Cancel
                    </ActionButton>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-3xl bg-white p-5 ring-1 ring-ink/10">
            <SectionTitle>Add without an account</SectionTitle>
            <AddSpotForm
              teamId={team.id}
              takenNumbers={players.map((p) => p.jersey_number).filter((n): n is number => n != null)}
            />
          </section>
          <section id="team-details" className="scroll-mt-20 rounded-3xl bg-white p-5 ring-1 ring-ink/10">
            <SectionTitle>Team colours & details</SectionTitle>
            <EditTeamForm team={team} />
          </section>
          <section className="rounded-3xl bg-white p-5 ring-1 ring-ink/10" aria-label="Who runs this team">
            <SectionTitle count={admins.length}>Who runs this team</SectionTitle>
            <ul className="mb-4 flex flex-col gap-2">
              {admins.map((a) => (
                <li key={a.profile_id} className="flex items-center gap-3 rounded-2xl bg-paper px-3 py-2">
                  <Avatar
                    name={a.profile.actor.display_name}
                    color={a.profile.actor.avatar_color}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1 text-sm">
                    <Link href={`/u/${a.profile.actor.handle}`} className="font-semibold hover:underline">
                      {a.profile.actor.display_name}
                    </Link>
                    <span className="block text-xs font-medium text-ink/65">
                      {a.role}
                      {a.profile_id === me.id && ' · you'}
                    </span>
                  </span>
                  {(a.profile_id === me.id || (canGrant && (a.role !== 'owner' || myRole === 'owner'))) && (
                    <ActionButton
                      action={removeTeamAccess.bind(null, team.org_id, a.profile_id)}
                      confirm={
                        a.profile_id === me.id
                          ? 'Remove your own access to this team?'
                          : `Remove @${a.profile.actor.handle}’s access?`
                      }
                      className="px-3 py-1 text-xs font-semibold text-live hover:bg-live/10"
                    >
                      {a.profile_id === me.id ? 'Leave' : 'Remove'}
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
            {captainHandover && (
              <div className="mb-4 rounded-2xl bg-ink/5 p-3 text-sm">
                <p className="mb-2">
                  Your captain <b>@{captainHandover.person!.actor.handle}</b> is on The Scout. Hand them the
                  team?
                </p>
                <ActionButton
                  action={grantCaptainOwnership.bind(null, team.id, captainHandover.person!.actor.handle)}
                  confirm={`Make @${captainHandover.person!.actor.handle} an owner of ${team.name}?`}
                  className="bg-ink px-4 py-1.5 text-sm font-bold text-white"
                >
                  Make captain an owner
                </ActionButton>
              </div>
            )}
            {canGrant ? (
              <TeamAccessForm teamId={team.id} canGrantOwner={myRole === 'owner'} />
            ) : (
              <p className="text-sm text-ink/65">Only owners and admins can change who runs the team.</p>
            )}
          </section>
          {myRole === 'owner' && (
            <section aria-labelledby="danger-title" className="rounded-3xl bg-live/5 p-5 ring-1 ring-live/20">
              <h2 id="danger-title" className="font-display text-lg font-extrabold text-live">
                Delete team
              </h2>
              <p className="mt-1 text-sm text-ink/75">
                Removes {team.name}, its roster and the friendlies it logged. Teams that played in a
                tournament, or appear in another team’s results, can’t be deleted.
              </p>
              <ActionButton
                action={deleteTeam.bind(null, team.id)}
                confirm={`Delete ${team.name}? This can’t be undone.`}
                pendingLabel="Deleting…"
                className="mt-4 bg-live px-5 py-2.5 text-sm font-bold text-white hover:bg-live/90"
              >
                Delete team
              </ActionButton>
            </section>
          )}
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
        <ul className="divide-y divide-ink/10 rounded-3xl bg-white ring-1 ring-ink/10">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 p-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink font-display text-lg font-extrabold text-white">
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
              {r.role === 'player' && <RosterSpotEditor spot={r} />}
              <ActionButton
                action={removeRosterSpot.bind(null, r.id)}
                confirm={`Remove ${r.display_name}? Their past goals and cards stay on record.`}
                className="px-3 py-1.5 text-sm font-semibold text-live hover:bg-live/10"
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
