import { Fragment } from 'react'
import { IntentLink as Link } from '@/ui/link'
import { redirect } from 'next/navigation'
import { CircleCheck, Megaphone, Plus, Swords, Trophy, UsersRound } from 'lucide-react'
import { getMe, getViewer } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import type { MatchRow } from '@/lib/sports/types'
import { getMyOrgs } from '@/features/identity/queries'
import { MATCH_SELECT, MatchCard } from '@/features/matches/match-card'
import { getLatestResults, getMyFeedScope } from '@/features/matches/queries'
import { ResultPost } from '@/features/matches/result-post'
import { buildResultsFeed, caughtUpIndex, FEED_PAGE } from '@/features/matches/results-feed'
import { Composer } from '@/features/social/components'
import { FeedList } from '@/features/social/post-card'
import { getFeed } from '@/features/social/queries'
import { Landing } from '@/features/shell/landing'
import { EmptyState } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'
import { flags } from '@/lib/flags'
import { getMyManagedTeams } from '@/features/teams/queries'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ before?: string; results?: string }>
}) {
  const viewer = await getViewer()
  if (!viewer) return <Landing />
  const me = await getMe()
  if (!me) redirect('/onboarding')

  const { before, results } = await searchParams
  const mine = results === 'mine'
  const supabase = await createClient()
  const [posts, myOrgs, { data: live }, myTeams, { data: myEditions }, latest, scope] = await Promise.all([
    flags.social ? getFeed({ scope: 'home', before }) : Promise.resolve([]),
    getMyOrgs(),
    supabase.from('matches').select(MATCH_SELECT).eq('status', 'live').limit(4),
    getMyManagedTeams(),
    supabase
      .from('competition_staff')
      .select(
        'role, edition:competition_editions!inner(slug, season_label, competition:competitions!inner(name))',
      )
      .eq('profile_id', me.id)
      .limit(20),
    flags.social ? Promise.resolve([]) : getLatestResults({ before, mine, limit: FEED_PAGE }),
    flags.social ? Promise.resolve(null) : getMyFeedScope(),
  ])
  const myTeamIds = new Set(scope?.teamIds)
  const myEditionIds = new Set(scope?.editionIds)
  const feed = buildResultsFeed(
    latest.map((m) => ({
      ...m,
      mine:
        myTeamIds.has(m.home.id) ||
        myTeamIds.has(m.away.id) ||
        (!!m.edition_id && myEditionIds.has(m.edition_id)),
    })),
  )
  const dividerAt = before ? -1 : caughtUpIndex(feed)
  const lastResult = latest.at(-1)
  const olderHref =
    latest.length === FEED_PAGE && lastResult
      ? `/?${new URLSearchParams({ ...(mine ? { results: 'mine' } : {}), before: lastResult.finalized_at })}`
      : null
  const hasScope = !!scope && (scope.teamIds.length > 0 || scope.editionIds.length > 0)
  const postAs = myOrgs
    .filter((m) => ['owner', 'admin', 'manager', 'editor'].includes(m.role))
    .map((m) => ({ actorId: m.org.actor.id, label: m.org.actor.display_name }))
  const last = posts.at(-1)
  const moreHref = posts.length === 20 && last ? `/?before=${encodeURIComponent(last.created_at)}` : null

  return (
    // Feed and sidebar as one centred pair (32rem + 320px), not spread across the page.
    <div className="mx-auto grid w-full max-w-[57rem] grid-cols-1 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,32rem)_320px]">
      {!flags.social ? (
        <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-6">
          {!before && (
            <>
              <h1 className="font-display text-4xl font-extrabold uppercase italic leading-none">
                Hi, {me.displayName.split(' ')[0]}
              </h1>
              {myTeams.length > 0 && <TeamStrip teams={myTeams} />}
            </>
          )}
          <section aria-labelledby="latest-results" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="latest-results" className="font-display text-xl font-extrabold uppercase">
                Latest results
              </h2>
              {hasScope && (
                <nav
                  aria-label="Filter results"
                  className="flex gap-1 rounded-full bg-ink/5 p-1 text-sm font-semibold"
                >
                  {(
                    [
                      ['all', 'Everyone', '/'],
                      ['mine', 'My teams', '/?results=mine'],
                    ] as const
                  ).map(([key, label, href]) => (
                    <Link
                      key={key}
                      href={href}
                      aria-current={(mine ? 'mine' : 'all') === key ? 'page' : undefined}
                      className="rounded-full px-3 py-1 text-ink/65 aria-[current=page]:bg-white aria-[current=page]:text-ink aria-[current=page]:shadow-sm"
                    >
                      {label}
                    </Link>
                  ))}
                </nav>
              )}
            </div>
            {feed.length ? (
              <>
                {feed.map((item, i) => (
                  <Fragment key={item.key}>
                    {i === dividerAt && (
                      <div role="separator" className="flex items-center gap-3 py-2 text-ink/65">
                        <span className="h-px flex-1 bg-ink/10" />
                        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                          <CircleCheck className="size-4 text-success" aria-hidden /> You’re all caught up ·
                          older results
                        </span>
                        <span className="h-px flex-1 bg-ink/10" />
                      </div>
                    )}
                    <ResultPost item={item} />
                  </Fragment>
                ))}
                {olderHref ? (
                  <Link
                    href={olderHref}
                    className="self-center rounded-full px-5 py-2 text-sm font-semibold text-ink/70 hover:bg-ink/5"
                  >
                    Show older results
                  </Link>
                ) : (
                  <p className="self-center py-2 text-sm text-ink/65">That’s every result so far.</p>
                )}
              </>
            ) : (
              <EmptyState
                icon={<Swords className="size-6" />}
                title={mine ? 'No results for your teams yet' : 'No results yet'}
                hint="Finished matches show up here, with their photos."
              >
                <Link href="/friendlies/new" className="font-semibold underline">
                  Log a friendly result
                </Link>
              </EmptyState>
            )}
          </section>
        </div>
      ) : (
        <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-5">
          <h1 className="font-display text-4xl font-extrabold uppercase italic leading-none">Feed</h1>
          {!before && <Composer postAs={postAs} />}
          {posts.length ? (
            <FeedList posts={posts} me={me} orgActorIds={postAs.map((p) => p.actorId)} moreHref={moreHref} />
          ) : (
            <EmptyState
              icon={<UsersRound className="size-6" />}
              title="Nothing here yet"
              hint="Post something, or follow players and clubs from Discover to fill your feed."
            >
              <Link href="/discover" className="font-semibold underline underline-offset-4">
                Go to Discover
              </Link>
            </EmptyState>
          )}
        </div>
      )}

      {/* Below the feed on smaller screens: the same width as the feed. */}
      <aside className="mx-auto flex w-full max-w-[32rem] flex-col gap-6 lg:max-w-none">
        {!flags.social && (
          <section>
            <h2 className="mb-3 font-display text-xl font-extrabold uppercase">Your tournaments</h2>
            {myEditions?.length ? (
              <ul className="flex flex-col gap-2">
                {myEditions.map((s) => (
                  <li key={s.edition.slug}>
                    <Link
                      href={`/tournaments/${s.edition.slug}${s.role === 'organizer' ? '/manage' : ''}`}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink/5 hover:ring-ink/20"
                    >
                      <span className="min-w-0 truncate text-sm font-semibold">
                        {s.edition.competition.name} {s.edition.season_label}
                      </span>
                      <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-ink/65">
                        {s.role}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={<Trophy className="size-6" />}
                title="No tournaments yet"
                hint="Host one in about a minute."
              >
                <Link href="/tournaments/new" className="font-semibold underline">
                  Host a tournament
                </Link>
              </EmptyState>
            )}
          </section>
        )}
        {(live as unknown as MatchRow[] | null)?.length ? (
          <section>
            <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-extrabold uppercase">
              <span className="live-dot" /> Live now
            </h2>
            <div className="flex flex-col gap-3">
              {(live as unknown as MatchRow[]).map((m) => (
                <MatchCard key={m.id} match={m} showCompetition />
              ))}
            </div>
          </section>
        ) : null}
        <section className="rounded-3xl bg-ink p-5 text-white">
          <h2 className="font-display text-xl font-extrabold uppercase text-volt">Get started</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            <li>
              <Link href="/tournaments/new" className="flex items-center gap-2 hover:underline">
                <Trophy className="size-4" aria-hidden /> Host a tournament
              </Link>
            </li>
            <li>
              <Link href="/friendlies/new" className="flex items-center gap-2 hover:underline">
                <Swords className="size-4" aria-hidden /> Log a friendly result
              </Link>
            </li>
            <li>
              <Link href="/friendlies/poster" className="flex items-center gap-2 hover:underline">
                <Megaphone className="size-4" aria-hidden /> Make a friendly match poster
              </Link>
            </li>
            <li>
              <Link href="/teams/new" className="flex items-center gap-2 hover:underline">
                <Plus className="size-4" aria-hidden /> Create a team
              </Link>
            </li>
            <li>
              <Link href={`/u/${me.handle}`} className="flex items-center gap-2 hover:underline">
                <UsersRound className="size-4" aria-hidden /> Your profile
              </Link>
            </li>
          </ul>
        </section>
      </aside>
    </div>
  )
}

/** "Your teams" as a story-style strip of badges (horizontal, swipeable) above the feed. */
function TeamStrip({
  teams,
}: {
  teams: {
    id: string
    slug: string
    name: string
    short_name: string | null
    primary_color: string
    logo_path: string | null
  }[]
}) {
  return (
    <nav
      aria-label="Your teams"
      className="-mx-4 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      <ul className="flex gap-4">
        {teams.map((t) => (
          <li key={t.id} className="w-[4.5rem] shrink-0">
            <Link href={`/teams/${t.slug}`} className="flex flex-col items-center gap-1.5 text-center">
              {/* A block box: as an inline span, an image logo's baseline added
                  descender space and made its ring taller than a monogram's. */}
              <span className="flex rounded-[1.1rem] p-0.5 ring-2 ring-volt">
                <TeamBadge
                  name={t.name}
                  shortName={t.short_name}
                  color={t.primary_color}
                  logoPath={t.logo_path}
                  size="lg"
                />
              </span>
              <span className="w-full truncate text-xs font-semibold">{t.short_name ?? t.name}</span>
            </Link>
          </li>
        ))}
        <li className="w-[4.5rem] shrink-0">
          <Link href="/teams/new" className="flex flex-col items-center gap-1.5 text-center text-ink/65">
            <span className="grid size-[4.25rem] place-items-center rounded-[1.1rem] border-2 border-dashed border-ink/15">
              <Plus className="size-5" aria-hidden />
            </span>
            <span className="text-xs font-semibold">New</span>
          </Link>
        </li>
      </ul>
    </nav>
  )
}
