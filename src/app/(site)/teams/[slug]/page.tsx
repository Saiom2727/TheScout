import { flags } from '@/lib/flags'
import type { Metadata } from 'next'
import { avatarUrl } from '@/lib/avatar'
import { IntentLink as Link } from '@/ui/link'
import { notFound } from 'next/navigation'
import { MapPin, Settings } from 'lucide-react'
import { getMe } from '@/lib/auth/viewer'
import { computePlayerStats } from '@/lib/sports/standings'
import { POSITION_LABELS, POSITIONS, type Position } from '@/lib/sports/types'
import { FollowButton } from '@/features/identity/components'
import { isFollowing } from '@/features/identity/queries'
import { getTitles } from '@/features/competitions/queries'
import { TitlesList } from '@/features/competitions/titles'
import { MatchCard } from '@/features/matches/match-card'
import { requestClaim, resolveClaim } from '@/features/teams/actions'
import {
  canManageTeam,
  getRoster,
  getTeamBySlug,
  getTeamEvents,
  getTeamMatches,
  getTeamRecord,
  type RosterRow,
  getTeamPendingFriendlies,
} from '@/features/teams/queries'
import { ButtonLink } from '@/ui/button'
import { ActionButton } from '@/ui/client'
import { Avatar, Chip, SectionTitle } from '@/ui/misc'
import { Fabric } from '@/ui/fabric'
import { fitWords, kitOf, printStyle, shirtName } from '@/ui/kit'
import { Shirt } from '@/ui/shirt'
import { TeamBadge } from '@/ui/team-badge'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const team = await getTeamBySlug(slug)
  return { title: team?.name ?? 'Team' }
}

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const team = await getTeamBySlug(slug)
  if (!team) notFound()
  const me = await getMe()
  const [roster, matches, record, events, manager, following, titles] = await Promise.all([
    getRoster(team.id),
    getTeamMatches(team.id),
    getTeamRecord(team.id),
    getTeamEvents(team.id),
    canManageTeam(team.org_id),
    isFollowing(team.org.actor.id),
    getTitles([team.id]),
  ])
  const stats = new Map(computePlayerStats(events).map((s) => [s.membershipId, s]))
  const active = roster.filter((r) => r.status === 'active')
  const players = active.filter((r) => r.role === 'player')
  const staff = active.filter((r) => r.role !== 'player')
  const former = roster.filter((r) => r.status !== 'active' && r.profile_id)

  const pending = manager ? await getTeamPendingFriendlies(team.id) : null

  const finished = matches.filter((m) => m.status === 'finished')
  const upcoming = matches
    .filter((m) => m.status === 'scheduled' || m.status === 'live')
    .reverse()
    .slice(0, 4)

  const byPosition = new Map<string, RosterRow[]>()
  for (const p of players) {
    const key = p.position ?? 'Other'
    byPosition.set(key, [...(byPosition.get(key) ?? []), p])
  }
  const order = [...POSITIONS, 'Other'].filter((k) => byPosition.has(k))

  return (
    <div>
      <header>
        <Fabric color={kitOf(team)}>
          <div className="mx-auto flex min-h-56 max-w-6xl flex-col justify-between gap-8 px-9 pb-7 pt-7 sm:min-h-80 sm:pb-10">
            <div className="flex items-start justify-between gap-4">
              <div className="relative">
                {team.logo_path && (
                  <TeamBadge
                    name={team.name}
                    shortName={team.short_name}
                    color={kitOf(team)}
                    logoPath={team.logo_path}
                    size="lg"
                  />
                )}
                {manager && !team.logo_path && (
                  <Link
                    href={`/teams/${team.slug}/manage`}
                    className="relative z-[2] block whitespace-nowrap bg-white px-2.5 py-1 text-xs font-bold text-[#0b0b0c]"
                  >
                    Add logo
                  </Link>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                {flags.social && (
                  <FollowButton actorId={team.org.actor.id} following={following} signedIn={!!me} />
                )}
                {manager && (
                  <ButtonLink
                    href={`/teams/${team.slug}/manage`}
                    variant="secondary"
                    size="sm"
                    className="relative z-[2]"
                  >
                    <Settings className="size-4" aria-hidden /> Manage
                  </ButtonLink>
                )}
              </div>
            </div>
            {/* Shirt lettering: capitals, smaller for long names. */}
            <h1
              className="text-center font-display font-black uppercase leading-[0.88] tracking-tight text-balance [overflow-wrap:anywhere]"
              style={{ fontSize: fitWords(team.name, 'min(100vw, 72rem) - 5rem', 'min(17vw, 9rem)', true) }}
            >
              <span className="inline-block" style={printStyle(kitOf(team), '0.12em')}>
                {team.name}
              </span>
            </h1>
          </div>
        </Fabric>
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-4 sm:px-6">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink/70">
            <span>
              <Link href={`/org/${team.org.actor.handle}`} className="font-semibold text-ink hover:underline">
                {team.org.actor.display_name}
              </Link>
              {team.age_group && ` · ${team.age_group}`}
            </span>
            {team.city && (
              <span className="flex items-center gap-1.5">
                <MapPin className="size-4" aria-hidden /> {team.city}
              </span>
            )}
          </p>
          <dl className="flex flex-wrap gap-x-8 gap-y-3 border-y border-ink/15 py-3 sm:gap-x-12">
            {[
              ['Players', players.length],
              ...(titles.length ? [['Titles', titles.length] as const] : []),
              ['Won', record.W],
              ['Drawn', record.D],
              ['Lost', record.L],
            ].map(([k, v]) => (
              <div key={k}>
                <dd className="font-display text-4xl font-extrabold leading-none tabular-nums">{v}</dd>
                <dt className="mt-1 text-[13px] text-ink/65">{k}</dt>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <div className="mx-auto grid grid-cols-1 max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-10">
          <section>
            <SectionTitle count={players.length}>Squad</SectionTitle>
            {players.length === 0 && <p className="text-sm text-ink/65">No players registered yet.</p>}
            <div className="flex flex-col gap-6">
              {order.map((pos) => (
                <div key={pos}>
                  <h3 className="mb-2 text-xs font-medium text-ink/65">
                    {POSITION_LABELS[pos as Position] ?? 'Squad'}
                  </h3>
                  <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4">
                    {byPosition.get(pos)!.map((p) => (
                      <li key={p.id} className="flex min-w-0 flex-col">
                        <Shirt
                          color={kitOf(team)}
                          name={shirtName(p.display_name)}
                          number={p.jersey_number}
                          className="w-full"
                        />
                        <div className="mt-1 flex min-w-0 flex-1 flex-col gap-0.5 text-[15px]">
                          <PersonName row={p} />
                          <p className="text-[13px] text-ink/65">
                            {stats.get(p.id)?.goals ?? 0}G · {stats.get(p.id)?.assists ?? 0}A
                            {p.is_captain && (
                              <span title="Captain" className="ml-1.5 font-bold text-ink">
                                C
                              </span>
                            )}
                          </p>
                          <ClaimControl row={p} meId={me?.id ?? null} manager={manager} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section>
            <SectionTitle count={staff.length}>Coaches & staff</SectionTitle>
            {staff.length === 0 ? (
              <p className="text-sm text-ink/65">No staff listed.</p>
            ) : (
              <ul className="divide-y divide-ink/15 border-y border-ink/15">
                {staff.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-3">
                    <Avatar
                      name={s.display_name}
                      color={s.person?.actor.avatar_color ?? '#6b7280'}
                      src={avatarUrl(s.person?.actor.avatar_path)}
                    />
                    <div className="min-w-0 flex-1">
                      <PersonName row={s} />
                      <p className="text-xs font-medium text-ink/65">{s.staff_title || s.role}</p>
                    </div>
                    <ClaimControl row={s} meId={me?.id ?? null} manager={manager} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {former.length > 0 && (
            <section>
              <SectionTitle count={former.length}>Former</SectionTitle>
              <ul className="flex flex-wrap gap-2">
                {former.map((f) => (
                  <li key={f.id}>
                    <Chip>
                      {f.display_name} · until {f.ended_on}
                    </Chip>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-8">
          <TitlesList titles={titles} />
          {pending && (pending.toConfirm.length > 0 || pending.waiting.length > 0) && (
            <section
              aria-label="Results awaiting confirmation"
              className="rounded-3xl bg-white p-4 ring-2 ring-ink"
            >
              <SectionTitle>Awaiting confirmation</SectionTitle>
              <p className="-mt-2 mb-3 text-xs text-ink/70">Only {team.name}’s admins see this.</p>
              <div className="flex flex-col gap-4">
                {pending.toConfirm.map((m) => (
                  <div key={m.id} className="flex flex-col gap-1.5">
                    <MatchCard match={m} />
                    {m.created_by === me?.id ? (
                      <p className="text-xs text-ink/75">
                        You logged this for the other team, so another {team.name} admin has to confirm it.
                      </p>
                    ) : (
                      <Link
                        href={`/matches/${m.id}`}
                        className="text-sm font-bold underline underline-offset-4"
                      >
                        Confirm or dispute this result
                      </Link>
                    )}
                  </div>
                ))}
                {pending.waiting.map((m) => (
                  <div key={m.id} className="flex flex-col gap-1.5">
                    <MatchCard match={m} />
                    <p className="text-xs text-ink/75">
                      Logged by {team.name}, waiting for the other team.{' '}
                      <Link href={`/matches/${m.id}`} className="font-bold underline underline-offset-4">
                        Open match
                      </Link>
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
          {upcoming.length > 0 && (
            <section>
              <SectionTitle>Next up</SectionTitle>
              <div className="flex flex-col gap-3">
                {upcoming.map((m) => (
                  <MatchCard key={m.id} match={m} showCompetition />
                ))}
              </div>
            </section>
          )}
          <section>
            <SectionTitle>Results</SectionTitle>
            {finished.length === 0 ? (
              <p className="text-sm text-ink/65">No results yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {finished.slice(0, 6).map((m) => (
                  <MatchCard key={m.id} match={m} showCompetition />
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}

function PersonName({ row }: { row: RosterRow }) {
  return row.person ? (
    <Link href={`/u/${row.person.actor.handle}`} className="truncate font-bold leading-tight hover:underline">
      {row.display_name}
    </Link>
  ) : (
    <span className="truncate font-bold leading-tight">{row.display_name}</span>
  )
}

function ClaimControl({ row, meId, manager }: { row: RosterRow; meId: string | null; manager: boolean }) {
  if (row.profile_id) return null
  if (row.claim_profile_id) {
    // The name links to the player's profile once an admin approves the claim,
    // so let admins do that right here rather than only on the Manage page.
    if (manager) {
      return (
        <div className="flex flex-col items-start gap-1">
          <p className="text-xs text-ink/75">
            {row.claimant ? (
              <Link href={`/u/${row.claimant.actor.handle}`} className="font-bold underline">
                @{row.claimant.actor.handle}
              </Link>
            ) : (
              'Someone'
            )}{' '}
            says this is them
          </p>
          <div className="flex gap-1">
            <ActionButton
              action={resolveClaim.bind(null, row.id, true)}
              className="bg-ink px-2.5 py-1 text-xs font-bold text-white"
            >
              Approve
            </ActionButton>
            <ActionButton
              action={resolveClaim.bind(null, row.id, false)}
              confirm={`Reject this claim on “${row.display_name}”?`}
              className="px-2.5 py-1 text-xs font-semibold text-ink/70 hover:bg-ink/5"
            >
              Reject
            </ActionButton>
          </div>
        </div>
      )
    }
    return row.claim_profile_id === meId ? <Chip>Claim pending</Chip> : null
  }
  if (!meId) return null
  return (
    <ActionButton
      action={requestClaim.bind(null, row.id)}
      confirm={`Is this you? We’ll ask the team admins to link “${row.display_name}” to your profile.`}
      className="self-start py-1 text-xs font-semibold text-ink/70 hover:underline"
    >
      This is me
    </ActionButton>
  )
}
