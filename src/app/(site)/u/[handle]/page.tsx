import { flags } from '@/lib/flags'
import type { Metadata } from 'next'
import { IntentLink as Link } from '@/ui/link'
import { avatarUrl } from '@/lib/avatar'
import { notFound } from 'next/navigation'
import { MapPin, Pencil } from 'lucide-react'
import { getMe } from '@/lib/auth/viewer'
import { POSITION_LABELS } from '@/lib/sports/types'
import { FollowButton } from '@/features/identity/components'
import {
  getFollowCounts,
  getPerson,
  getPersonCareerTotals,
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
import { Chip, EmptyState, SectionTitle } from '@/ui/misc'
import { cx } from '@/ui/cx'
import { kitOf, shirtName } from '@/ui/kit'
import { Shirt } from '@/ui/shirt'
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

export default async function PersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>
  searchParams: Promise<{ saved?: string; matches?: string }>
}) {
  const { handle } = await params
  const { saved, matches } = await searchParams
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
  const [totals, teamTitles, involved, squad] = await Promise.all([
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
  // The shirt they wear now; without a team, a plain one in their own colour.
  const shirtTeam = playerSpots.find((m) => m.status === 'active')
  const photo = avatarUrl(actor.avatar_path)
  const current = memberships.filter((m) => m.status === 'active')
  const former = memberships.filter((m) => m.status !== 'active')

  return (
    <div>
      {isMe && saved === '1' && (
        <p role="status" className="bg-white px-4 py-2 text-center text-sm font-semibold text-ink">
          Profile saved.
        </p>
      )}
      {/* The shirt is the picture; the photo, when there is one, is a card tucked over its hem. */}
      <header className="mx-auto w-full max-w-6xl lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-14 lg:px-6 lg:pt-8">
        <div className="studio relative">
          <Shirt
            detail
            color={shirtTeam ? kitOf(shirtTeam.team) : actor.avatar_color}
            name={shirtName(actor.display_name)}
            number={shirtTeam?.jersey_number}
            className="mx-auto w-[min(92vw,27rem)] pt-3 drop-shadow-[0_18px_18px_rgb(0_0_0/0.28)] lg:w-full lg:max-w-[30rem]"
          />
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element -- small public storage image; no optimiser needed
            <img
              src={photo}
              alt=""
              className="absolute -bottom-20 left-4 h-[186px] w-[148px] border-[5px] border-white object-cover shadow-[0_8px_24px_rgb(0_0_0/0.3)] sm:left-6 lg:-bottom-5 lg:-left-5"
              style={{ background: actor.avatar_color }}
            />
          )}
        </div>
        <div className="px-4 pt-4 sm:px-6 lg:px-0 lg:pb-2 lg:pt-0">
          <div className={cx('min-w-0', photo && 'min-h-20 pl-[164px] lg:min-h-0 lg:pl-0')}>
            <h1 className="font-display text-4xl font-extrabold leading-[0.95] [overflow-wrap:anywhere] sm:text-6xl">
              {actor.display_name}
            </h1>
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
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {roles.map((r) => (
              <Chip key={r} tone="strong" className="capitalize">
                {r}
              </Chip>
            ))}
          </div>
          {actor.bio && <p className="mt-4 max-w-2xl text-ink/80">{actor.bio}</p>}
          <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3 border-t border-ink/15 pt-4">
            {[
              ['Goals', totals.goals],
              ['Assists', totals.assists],
              ...(flags.social
                ? [
                    ['Followers', counts.followers],
                    ['Following', counts.following],
                  ]
                : [['Cards', totals.yellow + totals.red]]),
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse">
                <dt className="mt-1 text-sm text-ink/65">{k}</dt>
                <dd className="font-display text-6xl font-black leading-none tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[13px] text-ink/65">
            Verified tournament results and confirmed friendlies only.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 empty:hidden">
            {isMe ? (
              <>
                <ButtonLink href={`/share/player/${actor.handle}`} variant="primary" size="sm">
                  Share card
                </ButtonLink>
                <ButtonLink href="/settings/profile" variant="secondary" size="sm">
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
      </header>

      <div className="mx-auto grid grid-cols-1 max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-10">
          <PersonMatches handle={actor.handle} tab={matchesTab} involved={involved} squad={squad} />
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
              <ul className="flex flex-col border-b border-ink/15">
                {[...current, ...former].map((m) => (
                  <li key={m.id}>
                    <Link
                      href={`/teams/${m.team.slug}`}
                      className="flex items-center gap-3 border-t border-ink/15 py-3 hover:bg-ink/[0.03]"
                    >
                      <TeamBadge
                        name={m.team.name}
                        shortName={m.team.short_name}
                        color={kitOf(m.team)}
                        logoPath={m.team.logo_path}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{m.team.name}</p>
                        <p className="text-xs font-medium text-ink/65">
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
          <section>
            <h2 className="font-display text-2xl font-extrabold">Match record</h2>
            <dl className="mt-3 grid grid-cols-4 gap-2 border-t border-ink/15 pt-3">
              {[
                ['Goals', totals.goals],
                ['Assists', totals.assists],
                ['Yellow', totals.yellow],
                ['Red', totals.red],
              ].map(([k, v]) => (
                <div key={k}>
                  <dd className="font-display text-2xl font-extrabold tabular-nums">{v}</dd>
                  <dt className="text-xs font-medium text-ink/65">{k}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-ink/65">
              From verified tournament results and friendlies confirmed by both teams. Results still waiting
              for confirmation don’t count yet.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
