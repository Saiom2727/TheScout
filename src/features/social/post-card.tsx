import { IntentLink as Link } from '@/ui/link'
import { BadgeCheck } from 'lucide-react'
import type { Me } from '@/lib/auth/viewer'
import { LocalTime } from '@/ui/client'
import { Avatar } from '@/ui/misc'
import { MatchCard } from '@/features/matches/match-card'
import { CommentsLink, LikeButton, PostMenu } from './components'
import type { FeedPost } from './queries'

export function PostCard({
  post,
  me,
  orgActorIds = [],
}: {
  post: FeedPost
  me: Me | null
  orgActorIds?: string[]
}) {
  const href = post.author_kind === 'person' ? `/u/${post.author_handle}` : `/org/${post.author_handle}`
  const isMine = !!me && (post.author_actor_id === me.actorId || orgActorIds.includes(post.author_actor_id))
  return (
    <article className="rounded-3xl border border-ink/5 bg-white p-4 shadow-[0_8px_24px_-12px_rgba(12,13,16,0.12)] sm:p-5">
      <header className="flex items-start gap-3">
        <Link href={href} aria-label={post.author_name}>
          <Avatar
            name={post.author_name}
            color={post.author_color}
            square={post.author_kind === 'organization'}
          />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Link href={href} className="truncate font-semibold hover:underline">
              {post.author_name}
            </Link>
            {post.author_verified && (
              <BadgeCheck className="size-4 shrink-0 text-ink" aria-label="Verified" />
            )}
          </div>
          <p className="text-xs text-ink/65">
            @{post.author_handle} · <LocalTime iso={post.created_at} mode="ago" />
            {post.edited_at && ' · edited'}
            {post.kind === 'activity' && ' · Result'}
          </p>
        </div>
        {isMine && post.kind === 'post' && <PostMenu postId={post.id} body={post.body} canEdit />}
      </header>

      {post.kind === 'activity' && post.match ? (
        <div className="mt-3">
          <MatchCard match={post.match} showCompetition />
        </div>
      ) : (
        <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{post.body}</p>
      )}

      <footer className="mt-3 flex items-center gap-1 border-t border-ink/5 pt-2">
        <LikeButton postId={post.id} liked={post.liked_by_me} count={post.like_count} signedIn={!!me} />
        <CommentsLink postId={post.id} count={post.comment_count} />
      </footer>
    </article>
  )
}

export function FeedList({
  posts,
  me,
  orgActorIds,
  moreHref,
}: {
  posts: FeedPost[]
  me: Me | null
  orgActorIds?: string[]
  moreHref?: string | null
}) {
  return (
    <div className="flex flex-col gap-4">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} me={me} orgActorIds={orgActorIds} />
      ))}
      {moreHref && (
        <Link
          href={moreHref}
          className="self-center rounded-full px-5 py-2 text-sm font-semibold text-ink/70 hover:bg-ink/5"
        >
          Load older posts
        </Link>
      )}
    </div>
  )
}
