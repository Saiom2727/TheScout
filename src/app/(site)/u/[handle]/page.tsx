import { flags } from '@/lib/flags'
import type { Metadata } from 'next'
import { IntentLink as Link } from '@/ui/link'
import { avatarUrl } from '@/lib/avatar'
import { luminance } from '@/ui/color'
import { notFound } from 'next/navigation'
import { MapPin, Pencil } from 'lucide-react'
import { getMe } from '@/lib/auth/viewer'
import { POSITION_LABELS } from '@/lib/sports/types'
import { FollowButton } from '@/features/identity/components'
import {
  getFollowCounts,
  getPerson,
  defaultBucket,
  getPersonCareerTotals,
  type StatBucket,
  getPersonMemberships,
  getPersonInvolvedMatches,
  getPersonSquadMatches,
  isFollowing,
} from '@/features/identity/queries'
import { PersonMatches, type MatchesTab } from '@/features/identity/person-matches'
import { getTitles } from '@/features/competitions/queries'
import { TitlesList } from '@/features/competitions/titles'
import { MessageButton } from '@/features/messaging/components'
import { FeedList } from '@/features/social/post-card'
import { getFeed } from '@/features/social/queries'
import { ButtonLink } from '@/ui/button'
import { Avatar, Chip, EmptyState, SectionTitle } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>
}): Promise<Metadata> {
  const { handle } = await params
  const person = await getPerson(handle)
  return { title: person ? `${person.actor.display_name} (@${person.actor.handle})` : 'Not found' }
}

const BUCKETS: { key: StatBucket; label: string; hint: string }[] = [
  { key: 'verified', label: 'Verified', hint: 'Locked by a tournament organiser' },
  { key: 'confirmed', label: 'Confirmed', hint: 'Friendlies confirmed by both teams' },
  { key: 'pending', label: 'Pending', hint: 'Not yet locked or confirmed' },
]

export default async function PersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>
  searchParams: Promise<{ stats?: string; saved?: string; matches?: string }>
}) {
  const { handle } = await params
  const { stats, saved, matches } = await searchParams
  const [person, me] = await Promise.all([getPerson(handle), getMe()])
  if (!person) notFound()
  const { actor, profile, roles } = person

  const isMe = me?.id === profile.id
  const [counts, following, memberships, posts] = await Promise.all([
    getFollowCounts(actor.id, profile.id),
    isFollowing(actor.id),
    getPersonMemberships(profile.id),
    getFeed({ scope: 'actor', actorId: actor.id }),
  ])
  const playerSpots = memberships.filter((m) => m.role === 'player')
  const [byTrust, teamTitles, involved, squad] = await Promise.all([
    getPersonCareerTotals(playerSpots.map((m) => m.id)),
    getTitles([...new Set(playerSpots.map((m) => m.team.id))]),
    getPersonInvolvedMatches(playerSpots.map((m) => m.id)),
    getPersonSquadMatches(playerSpots),
  ])
  // Open on "Involved" unless it's empty and the squad tab isn't.
  const matchesTab: MatchesTab =
    matches === 'involved' || matches === 'squad'
      ? matches
      : involved.length === 0 && squad.length > 0
        ? 'squad'
        : 'involved'
  // A title counts when they were in the squad as the tournament finished.
  const titles = teamTitles.filter((t) => {
    const day = t.concluded_at!.slice(0, 10)
    return playerSpots.some(
      (m) =>
        m.team.id === t.champion_team_id &&
        (!m.started_on || m.started_on <= day) &&
        (!m.ended_on || m.ended_on >= (t.starts_on ?? day)),
    )
  })
  const teamNames = new Map(playerSpots.map((m) => [m.team.id, m.team.name]))
  const bucket = BUCKETS.find((b) => b.key === stats)?.key ?? defaultBucket(byTrust)
  const totals = byTrust[bucket]
  // Near-black default colour → use the brand volt so the banner still has life.
  const tint = luminance(actor.avatar_color) < 0.01 ? '#c6f432' : actor.avatar_color
  const current = memberships.filter((m) => m.status === 'active')
  const former = memberships.filter((m) => m.status !== 'active')

  return (
    <div>
      {isMe && saved === '1' && (
        <p role="status" className="bg-volt px-4 py-2 text-center text-sm font-semibold text-ink">
          Profile saved.
        </p>
      )}
      <header>
        {/* Team-colour banner; the profile card overlaps its lower edge. */}
        <div
          aria-hidden
          className="h-36 sm:h-48"
          style={{
            backgroundColor: tint,
            backgroundImage:
              'repeating-linear-gradient(-45deg, rgb(0 0 0 / 0.12) 0 24px, transparent 24px 48px)',
          }}
        />
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="relative -mt-16 rounded-3xl bg-white px-5 pb-6 shadow-[0_10px_30px_rgb(12_13_16/0.08)] ring-1 ring-ink/5 sm:-mt-20 sm:px-10 sm:pb-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-7">
              <Avatar
                name={actor.display_name}
                color={actor.avatar_color}
                src={avatarUrl(actor.avatar_path)}
                size="xl"
                className="-mt-14 size-28 ring-[6px] ring-white sm:-mt-16 sm:size-36"
              />
              <div className="min-w-0 flex-1 sm:pb-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-tight sm:text-5xl">
                    {actor.display_name}
                  </h1>
                  {roles.map((r) => (
                    <Chip key={r} tone="volt">
                      {r}
                    </Chip>
                  ))}
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink/65">
                  <span>
                    @{actor.handle}
                    {profile.primary_position &&
                      ` · ${POSITION_LABELS[profile.primary_position].replace(/s$/, '')}`}
                  </span>
                  {(profile.city || profile.country) && (
                    <span className="flex items-center gap-1">
                      <MapPin className="size-4" aria-hidden />
                      {[profile.city, profile.country].filter(Boolean).join(', ')}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 sm:pb-2">
                {isMe ? (
                  <>
                    <ButtonLink href={`/share/player/${actor.handle}`} variant="volt" size="sm">
                      Share card
                    </ButtonLink>
                    <ButtonLink href="/settings/profile" variant="primary" size="sm">
                      <Pencil className="size-4" aria-hidden /> Edit profile
                    </ButtonLink>
                  </>
                ) : (
                  flags.social && (
                    <>
                      <FollowButton actorId={actor.id} following={following} signedIn={!!me} />
                      {me && <MessageButton profileId={profile.id} />}
                    </>
                  )
                )}
              </div>
            </div>
            {actor.bio && <p className="mt-4 max-w-2xl text-ink/80">{actor.bio}</p>}
            <div className="mt-6 flex flex-col gap-4 border-t border-ink/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <dl className="flex flex-wrap gap-2 sm:gap-3">
                {[
                  ...(flags.social
                    ? [
                        ['Followers', counts.followers],
                        ['Following', counts.following],
                      ]
                    : [['Cards', totals.yellow + totals.red]]),
                  ['Goals', totals.goals],
                  ['Assists', totals.assists],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="flex min-w-24 flex-col-reverse rounded-2xl bg-paper px-4 py-3 sm:min-w-28 sm:px-5"
                  >
                    <dt className="text-[11px] font-bold uppercase tracking-widest text-ink/65">{k}</dt>
                    <dd className="font-display text-4xl font-extrabold tabular-nums leading-none">{v}</dd>
                  </div>
                ))}
              </dl>
              <nav
                aria-label="Stats by trust"
                className="flex self-start rounded-xl bg-ink/5 p-1 sm:self-auto"
              >
                {BUCKETS.map((b) => (
                  <Link
                    key={b.key}
                    href={`/u/${actor.handle}?stats=${b.key}${matches === 'involved' || matches === 'squad' ? `&matches=${matches}` : ''}`}
                    scroll={false}
                    title={b.hint}
                    aria-current={b.key === bucket ? 'true' : undefined}
                    className={
                      b.key === bucket
                        ? 'rounded-lg bg-ink px-3.5 py-2 text-sm font-semibold text-white'
                        : 'rounded-lg px-3.5 py-2 text-sm font-semibold text-ink/65 hover:text-ink'
                    }
                  >
                    {b.label}
                  </Link>
                ))}
              </nav>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto grid grid-cols-1 max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-10">
          <PersonMatches
            handle={actor.handle}
            tab={matchesTab}
            stats={BUCKETS.some((b) => b.key === stats) ? stats : undefined}
            involved={involved}
            squad={squad}
          />
          {flags.social && (
            <section>
              <SectionTitle count={posts.length}>Posts</SectionTitle>
              {posts.length ? <FeedList posts={posts} me={me} /> : <EmptyState title="No posts yet" />}
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-8">
          <TitlesList titles={titles} teamNames={teamNames} />
          <section>
            <SectionTitle>Teams</SectionTitle>
            {current.length === 0 && former.length === 0 ? (
              <p className="text-sm text-ink/65">Not on any team yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {[...current, ...former].map((m) => (
                  <li key={m.id}>
                    <Link
                      href={`/teams/${m.team.slug}`}
                      className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink/5 hover:ring-ink/20"
                    >
                      <TeamBadge
                        name={m.team.name}
                        shortName={m.team.short_name}
                        color={m.team.primary_color}
                        logoPath={m.team.logo_path}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{m.team.name}</p>
                        <p className="text-xs font-bold uppercase tracking-wider text-ink/65">
                          {m.role === 'player'
                            ? [
                                'Player',
                                m.position,
                                m.jersey_number != null ? `#${m.jersey_number}` : null,
                                m.is_captain ? 'Captain' : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')
                            : m.staff_title || m.role}
                          {m.status !== 'active' && ` · until ${m.ended_on ?? ''}`}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
            <h2 className="font-display text-xl font-extrabold uppercase">Match record</h2>
            <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
              {[
                ['Goals', totals.goals],
                ['Assists', totals.assists],
                ['Yellow', totals.yellow],
                ['Red', totals.red],
              ].map(([k, v]) => (
                <div key={k}>
                  <dd className="font-display text-2xl font-extrabold tabular-nums">{v}</dd>
                  <dt className="text-[10px] font-bold uppercase tracking-widest text-ink/65">{k}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-ink/65">
              From matches logged on The Scout, counted separately for Verified, Confirmed and Pending
              results.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
