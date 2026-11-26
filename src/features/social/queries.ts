import 'server-only'
import { createClient } from '@/lib/supabase/server'
import type { MatchRow } from '@/lib/sports/types'
import { MATCH_SELECT } from '@/features/matches/match-card'

export type FeedPost = {
  id: string
  kind: 'post' | 'activity'
  body: string
  match_id: string | null
  created_at: string
  edited_at: string | null
  author_actor_id: string
  author_kind: 'person' | 'organization'
  author_handle: string
  author_name: string
  author_color: string
  author_verified: boolean
  posted_by: string | null
  like_count: number
  comment_count: number
  liked_by_me: boolean
  match?: MatchRow | null
}

/** Posts (newest first) with match cards attached to activity posts. */
export async function getFeed(opts: {
  scope: 'home' | 'actor' | 'all'
  actorId?: string
  before?: string
  limit?: number
  postId?: string
}) {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('feed', {
    p_scope: opts.scope,
    p_actor: opts.actorId,
    p_before: opts.before,
    p_limit: opts.limit ?? 20,
    p_post: opts.postId,
  })
  if (error) throw error
  const posts = (data ?? []).map((p) => ({
    ...p,
    like_count: Number(p.like_count),
    comment_count: Number(p.comment_count),
  })) as FeedPost[]

  const matchIds = posts.map((p) => p.match_id).filter((id): id is string => !!id)
  if (matchIds.length) {
    const { data: matches } = await supabase.from('matches').select(MATCH_SELECT).in('id', matchIds)
    const byId = new Map((matches as unknown as MatchRow[] | null)?.map((m) => [m.id, m]))
    for (const p of posts) if (p.match_id) p.match = byId.get(p.match_id) ?? null
  }
  return posts
}

export async function getPost(id: string) {
  const [post] = await getFeed({ scope: 'all', postId: id, limit: 1 })
  return post ?? null
}

export async function getComments(postId: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('post_comments')
    .select(
      'id, body, created_at, profile_id, author:profiles!inner(actor:actors!profiles_actor_id_fkey!inner(handle, display_name, avatar_color))',
    )
    .eq('post_id', postId)
    .order('created_at', { ascending: true })
    .limit(200)
  return data ?? []
}
