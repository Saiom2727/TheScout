import { flags } from '@/lib/flags'
import type { Metadata } from 'next'
import { avatarUrl } from '@/lib/avatar'
import { IntentLink as Link } from '@/ui/link'
import { notFound } from 'next/navigation'
import { MapPin, Settings } from 'lucide-react'
import { getMe } from '@/lib/auth/viewer'
import { computePlayerStats } from '@/lib/sports/standings'
import { POSITION_LABELS, POSITIONS, type Position } from '@/lib/sports/types'
import { readableOn } from '@/ui/color'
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
  const fg = readableOn(team.primary_color)

  const byPosition = new Map<string, RosterRow[]>()
  for (const p of players) {
    const key = p.position ?? 'Other'
    byPosition.set(key, [...(byPosition.get(key) ?? []), p])
  }
  const order = [...POSITIONS, 'Other'].filter((k) => byPosition.has(k))

  return (
    <div>
      <header
        className="theme-fixed relative overflow-hidden"
        style={{ background: team.primary_color, color: fg }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
        <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
            <div className="relative self-start">
              <TeamBadge
                name={team.name}
                shortName={team.short_name}
                color={team.primary_color}
                logoPath={team.logo_path}
                size="xl"
                className="ring-4 ring-white/25"
              />
              {manager && !team.logo_path && (
                <Link
                  href={`/teams/${team.slug}/manage`}
                  className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-volt px-2.5 py-1 text-[11px] font-bold text-[#0c0d10] shadow"
                >
                  Add logo
                </Link>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.25em] opacity-85">
                <Link href={`/org/${team.org.actor.handle}`} className="hover:underline">
                  {team.org.actor.display_name}
                </Link>
                {team.age_group && ` · ${team.age_group}`}
              </p>
              <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight sm:text-7xl">
                {team.name}
              </h1>
              {team.city && (
                <p className="mt-2 flex items-center gap-1.5 text-sm opacity-85">
                  <MapPin className="size-4" aria-hidden /> {team.city}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              {flags.social && (
                <FollowButton actorId={team.org.actor.id} following={following} signedIn={!!me} />
              )}
              {manager && (
                <ButtonLink href={`/teams/${team.slug}/manage`} variant="secondary" size="sm">
                  <Settings className="size-4" aria-hidden /> Manage
                </ButtonLink>
              )}
            </div>
          </div>
          <dl
            className={`mt-8 grid gap-2 ${titles.length ? 'max-w-xl grid-cols-5' : 'max-w-lg grid-cols-4'}`}
          >
            {[
              ['Players', players.length],
              ...(titles.length ? [['Titles', titles.length] as const] : []),
              ['Won', record.W],
              ['Drawn', record.D],
              ['Lost', record.L],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-black/20 px-3 py-2 text-white">
                <dd className="font-display text-3xl font-extrabold tabular-nums leading-none">{v}</dd>
                <dt className="text-[10px] font-bold uppercase tracking-widest">{k}</dt>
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
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-ink/65">
                    {POSITION_LABELS[pos as Position] ?? 'Squad'}
                  </h3>
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {byPosition.get(pos)!.map((p) => (
                      <li
                        key={p.id}
                        className="flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5"
                      >
                        <div
                          className="relative flex h-20 items-end px-4 pb-1"
                          style={{ background: team.primary_color, color: fg }}
                        >
                          <span className="font-display text-6xl font-extrabold italic leading-none tabular-nums">
                            {p.jersey_number ?? '–'}
                          </span>
                          {p.is_captain && (
                            <span
                              title="Captain"
                              className="absolute left-3 top-3 grid size-6 place-items-center rounded-full bg-volt font-display text-xs font-extrabold text-ink"
                            >
                              C
                            </span>
                          )}
                          <Avatar
                            name={p.display_name}
                            color={p.person?.actor.avatar_color ?? '#6b7280'}
                            src={avatarUrl(p.person?.actor.avatar_path)}
                            size="lg"
                            className="absolute -bottom-6 right-3 ring-4 ring-white"
                          />
                        </div>
                        <div className="flex flex-1 flex-col gap-1 p-3 pr-20">
                          <PersonName row={p} />
                          <p className="text-xs text-ink/65">
                            {stats.get(p.id)?.goals ?? 0}G · {stats.get(p.id)?.assists ?? 0}A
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
              <ul className="divide-y divide-ink/5 rounded-3xl bg-white ring-1 ring-ink/5">
                {staff.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 p-4">
                    <Avatar
                      name={s.display_name}
                      color={s.person?.actor.avatar_color ?? '#6b7280'}
                      src={avatarUrl(s.person?.actor.avatar_path)}
                    />
                    <div className="min-w-0 flex-1">
                      <PersonName row={s} />
                      <p className="text-xs font-bold uppercase tracking-wider text-ink/65">
                        {s.staff_title || s.role}
                      </p>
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
              className="rounded-3xl bg-white p-4 ring-2 ring-volt"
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
              className="rounded-full bg-ink px-2.5 py-1 text-xs font-bold text-white"
            >
              Approve
            </ActionButton>
            <ActionButton
              action={resolveClaim.bind(null, row.id, false)}
              confirm={`Reject this claim on “${row.display_name}”?`}
              className="rounded-full px-2.5 py-1 text-xs font-semibold text-ink/70 hover:bg-ink/5"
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
      className="self-start rounded-full px-2 py-1 text-xs font-semibold text-ink/70 hover:bg-ink/5"
    >
      This is me
    </ActionButton>
  )
}
