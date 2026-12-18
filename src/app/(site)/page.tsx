import { IntentLink as Link } from '@/ui/link'
import { redirect } from 'next/navigation'
import { Plus, Swords, Trophy, UsersRound } from 'lucide-react'
import { getMe, getViewer } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import type { MatchRow } from '@/lib/sports/types'
import { getMyOrgs } from '@/features/identity/queries'
import { MATCH_SELECT, MatchCard } from '@/features/matches/match-card'
import { Composer } from '@/features/social/components'
import { FeedList } from '@/features/social/post-card'
import { getFeed } from '@/features/social/queries'
import { Landing } from '@/features/shell/landing'
import { EmptyState } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'
import { flags } from '@/lib/flags'
import { getMyManagedTeams } from '@/features/teams/queries'

export default async function HomePage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const viewer = await getViewer()
  if (!viewer) return <Landing />
  const me = await getMe()
  if (!me) redirect('/onboarding')

  const { before } = await searchParams
  const supabase = await createClient()
  const [posts, myOrgs, { data: live }, myTeams, { data: myEditions }] = await Promise.all([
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
  ])
  const postAs = myOrgs
    .filter((m) => ['owner', 'admin', 'manager', 'editor'].includes(m.role))
    .map((m) => ({ actorId: m.org.actor.id, label: m.org.actor.display_name }))
  const last = posts.at(-1)
  const moreHref = posts.length === 20 && last ? `/?before=${encodeURIComponent(last.created_at)}` : null

  return (
    <div className="mx-auto grid grid-cols-1 w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      {!flags.social ? (
        <div className="flex flex-col gap-8">
          <h1 className="font-display text-4xl font-extrabold uppercase italic leading-none">
            Hi, {me.displayName.split(' ')[0]}
          </h1>
          <section>
            <h2 className="mb-3 font-display text-2xl font-extrabold uppercase">Your tournaments</h2>
            {myEditions?.length ? (
              <ul className="flex flex-col gap-2">
                {myEditions.map((s) => (
                  <li key={s.edition.slug}>
                    <Link
                      href={`/tournaments/${s.edition.slug}${s.role === 'organizer' ? '/manage' : ''}`}
                      className="flex items-center justify-between rounded-2xl bg-white p-4 ring-1 ring-ink/5 hover:ring-ink/20"
                    >
                      <span className="font-semibold">
                        {s.edition.competition.name} {s.edition.season_label}
                      </span>
                      <span className="text-xs font-bold uppercase tracking-wider text-ink/65">{s.role}</span>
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
          <section>
            <h2 className="mb-3 font-display text-2xl font-extrabold uppercase">Your teams</h2>
            {myTeams.length ? (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {myTeams.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={`/teams/${t.slug}`}
                      className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink/5 hover:ring-ink/20"
                    >
                      <TeamBadge
                        name={t.name}
                        shortName={t.short_name}
                        color={t.primary_color}
                        logoPath={t.logo_path}
                        size="md"
                      />
                      <span className="font-semibold">{t.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink/65">You don’t manage a team yet.</p>
            )}
          </section>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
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

      <aside className="flex flex-col gap-6">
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
