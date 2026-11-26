'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getMe } from '@/lib/auth/viewer'
import { reportError } from '@/lib/errors'
import { dbErrorMessage, formFields, invalid } from '@/lib/forms'
import { fail, ok, type ActionResult } from '@/lib/result'
import { createClient } from '@/lib/supabase/server'

type State = ActionResult | null

async function requireMeOrRedirect() {
  const me = await getMe()
  if (!me) redirect('/log-in')
  return me
}

const postSchema = z.object({
  body: z.string().trim().min(1, 'Write something first.').max(2000, 'Keep it under 2000 characters.'),
  as_actor: z
    .uuid()
    .optional()
    .or(z.literal('').transform(() => undefined)),
})

export async function createPost(_: State, formData: FormData): Promise<State> {
  const me = await requireMeOrRedirect()
  const parsed = postSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { error } = await supabase
    .from('posts')
    .insert({ author_actor_id: parsed.data.as_actor ?? me.actorId, body: parsed.data.body })
  if (error) {
    reportError(error, { where: 'social.createPost', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  revalidatePath('/', 'layout')
  return ok(undefined, 'Posted.')
}

export async function editPost(postId: string, body: string): Promise<ActionResult> {
  await requireMeOrRedirect()
  const parsed = postSchema.pick({ body: true }).safeParse({ body })
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid post.')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('posts')
    .update({ body: parsed.data.body })
    .eq('id', postId)
    .select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('You can only edit your own posts.')
  revalidatePath('/', 'layout')
  return ok(undefined)
}

export async function deletePost(postId: string): Promise<ActionResult> {
  await requireMeOrRedirect()
  const supabase = await createClient()
  const { error } = await supabase.from('posts').delete().eq('id', postId)
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined)
}

export async function setLike(postId: string, like: boolean): Promise<ActionResult> {
  const me = await requireMeOrRedirect()
  const supabase = await createClient()
  const { error } = like
    ? await supabase.from('post_likes').insert({ post_id: postId })
    : await supabase.from('post_likes').delete().eq('post_id', postId).eq('profile_id', me.id)
  if (error && error.code !== '23505') return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined)
}

const commentSchema = z.object({
  post_id: z.uuid(),
  body: z.string().trim().min(1, 'Write a comment first.').max(1000),
})

export async function addComment(_: State, formData: FormData): Promise<State> {
  await requireMeOrRedirect()
  const parsed = commentSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const supabase = await createClient()
  const { error } = await supabase.from('post_comments').insert(parsed.data)
  if (error) return fail(dbErrorMessage(error))
  revalidatePath(`/p/${parsed.data.post_id}`)
  return ok(undefined)
}

export async function deleteComment(commentId: string, postId: string): Promise<ActionResult> {
  await requireMeOrRedirect()
  const supabase = await createClient()
  const { error } = await supabase.from('post_comments').delete().eq('id', commentId)
  if (error) return fail(dbErrorMessage(error))
  revalidatePath(`/p/${postId}`)
  return ok(undefined)
}
