import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Plus, Trophy, UsersRound } from 'lucide-react'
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

export default async function HomePage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const viewer = await getViewer()
  if (!viewer) return <Landing />
  const me = await getMe()
  if (!me) redirect('/onboarding')

  const { before } = await searchParams
  const supabase = await createClient()
  const [posts, myOrgs, { data: live }] = await Promise.all([
    getFeed({ scope: 'home', before }),
    getMyOrgs(),
    supabase.from('matches').select(MATCH_SELECT).eq('status', 'live').limit(4),
  ])
  const postAs = myOrgs
    .filter((m) => ['owner', 'admin', 'manager', 'editor'].includes(m.role))
    .map((m) => ({ actorId: m.org.actor.id, label: m.org.actor.display_name }))
  const last = posts.at(-1)
  const moreHref = posts.length === 20 && last ? `/?before=${encodeURIComponent(last.created_at)}` : null

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_320px]">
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
