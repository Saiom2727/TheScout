import { flags } from '@/lib/flags'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { z } from 'zod'
import { getMe } from '@/lib/auth/viewer'
import { CommentForm, DeleteCommentButton } from '@/features/social/components'
import { PostCard } from '@/features/social/post-card'
import { getComments, getPost } from '@/features/social/queries'
import { LocalTime } from '@/ui/client'
import { Avatar } from '@/ui/misc'

export const metadata: Metadata = { title: 'Post' }

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  if (!flags.social) notFound()
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [post, comments, me] = await Promise.all([getPost(id), getComments(id), getMe()])
  if (!post) notFound()

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <Link
        href="/"
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> Feed
      </Link>
      <PostCard post={post} me={me} />
      <section className="mt-6" aria-label="Comments">
        <h2 className="mb-3 font-display text-xl font-extrabold uppercase">Comments ({comments.length})</h2>
        {me ? (
          <CommentForm postId={post.id} />
        ) : (
          <p className="text-sm text-ink/70">
            <Link href={`/log-in?next=/p/${post.id}`} className="font-semibold underline">
              Log in
            </Link>{' '}
            to comment.
          </p>
        )}
        <ul className="mt-4 flex flex-col gap-3">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink/5">
              <Avatar name={c.author.actor.display_name} color={c.author.actor.avatar_color} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <Link href={`/u/${c.author.actor.handle}`} className="font-semibold hover:underline">
                    {c.author.actor.display_name}
                  </Link>{' '}
                  <span className="text-xs text-ink/65">
                    <LocalTime iso={c.created_at} mode="ago" />
                  </span>
                </p>
                <p className="whitespace-pre-wrap break-words text-[15px]">{c.body}</p>
              </div>
              {me && (me.id === c.profile_id || post.author_actor_id === me.actorId) && (
                <DeleteCommentButton commentId={c.id} postId={post.id} />
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
