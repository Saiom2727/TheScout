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
  const glow = luminance(tint) > 0.4 ? 0.45 : 0.8 // light colours glow softer so white text stays readable
  const current = memberships.filter((m) => m.status === 'active')
  const former = memberships.filter((m) => m.status !== 'active')

  return (
    <div>
      {isMe && saved === '1' && (
        <p role="status" className="bg-volt px-4 py-2 text-center text-sm font-semibold text-ink">
          Profile saved.
        </p>
      )}
      <header className="relative overflow-hidden bg-ink text-white">
        {/* Banner tinted with the person's colour, with faint pitch lines. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background: `linear-gradient(160deg, ${tint}33 0%, transparent 60%)`,
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, #fff 0 2px, transparent 2px 120px), radial-gradient(circle at 85% 50%, transparent 0 88px, #fff 88px 90px, transparent 90px)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-ink to-transparent"
        />
        <div className="relative isolate mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-10 pt-16 sm:flex-row sm:items-end sm:px-6">
          <div
            aria-hidden
            className="pointer-events-none absolute -left-24 -top-20 -z-10 size-[26rem] rounded-full blur-3xl"
            style={{ background: tint, opacity: glow }}
          />
          <Avatar
            name={actor.display_name}
            color={actor.avatar_color}
            src={avatarUrl(actor.avatar_path)}
            size="xl"
            className="relative size-28 shadow-2xl ring-4 ring-white/90 sm:size-32"
          />
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {roles.map((r) => (
                <Chip key={r} tone="volt">
                  {r}
                </Chip>
              ))}
            </div>
            <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">
              {actor.display_name}
            </h1>
            <p className="mt-1 text-white/75">
              @{actor.handle}
              {profile.primary_position &&
                ` · ${POSITION_LABELS[profile.primary_position].replace(/s$/, '')}`}
            </p>
            {(profile.city || profile.country) && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-white/75">
                <MapPin className="size-4" aria-hidden />{' '}
                {[profile.city, profile.country].filter(Boolean).join(', ')}
              </p>
            )}
            {actor.bio && <p className="mt-3 max-w-xl text-white/85">{actor.bio}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {isMe ? (
              <>
                <ButtonLink href={`/share/player/${actor.handle}`} variant="volt" size="sm">
                  Share card
                </ButtonLink>
                <ButtonLink href="/settings/profile" variant="outlineLight" size="sm">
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
        <div className="relative mx-auto max-w-6xl px-4 pb-6 sm:px-6">
          <nav aria-label="Stats by trust" className="mb-3 flex flex-wrap gap-1.5">
            {BUCKETS.map((b) => (
              <Link
                key={b.key}
                href={`/u/${actor.handle}?stats=${b.key}${matches === 'involved' || matches === 'squad' ? `&matches=${matches}` : ''}`}
                scroll={false}
                title={b.hint}
                aria-current={b.key === bucket ? 'true' : undefined}
                className={
                  b.key === bucket
                    ? 'rounded-full bg-volt px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink'
                    : 'rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white/80 hover:bg-white/20'
                }
              >
                {b.label}
              </Link>
            ))}
          </nav>
          <dl className={`grid max-w-xl gap-2 ${flags.social ? 'grid-cols-4' : 'grid-cols-3'}`}>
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
              <div key={k} className="rounded-2xl bg-white/10 px-3 py-2">
                <dd className="font-display text-3xl font-extrabold tabular-nums leading-none">{v}</dd>
                <dt className="text-[10px] font-bold uppercase tracking-widest text-white/75">{k}</dt>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_340px]">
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
