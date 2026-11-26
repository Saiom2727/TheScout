'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getMe } from '@/lib/auth/viewer'
import { reportError } from '@/lib/errors'
import { dbErrorMessage, formFields, invalid } from '@/lib/forms'
import { fail, ok, type ActionResult } from '@/lib/result'
import { createClient } from '@/lib/supabase/server'

type State = ActionResult<{ id: string }> | null

/** Opens (or reuses) a direct conversation, then navigates to it. */
export async function startConversation(
  _: ActionResult | null,
  formData: FormData,
): Promise<ActionResult | null> {
  const me = await getMe()
  if (!me) redirect('/log-in')
  const parsed = z.uuid().safeParse(formData.get('profile_id'))
  if (!parsed.success) return fail('Invalid person.')

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('start_direct_conversation', { p_other: parsed.data })
  if (error) {
    if (error.code !== '42501') reportError(error, { where: 'messaging.start', code: error.code ?? 'none' })
    return fail(error.code === '42501' ? error.message : dbErrorMessage(error))
  }
  redirect(`/messages/${data}`)
}

const messageSchema = z.object({
  conversation_id: z.uuid(),
  body: z.string().trim().min(1, 'Type a message.').max(2000),
})

export async function sendMessage(_: State, formData: FormData): Promise<State> {
  const me = await getMe()
  if (!me) redirect('/log-in')
  const parsed = messageSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { data, error } = await supabase.from('messages').insert(parsed.data).select('id').single()
  if (error) {
    reportError(error, { where: 'messaging.send', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  revalidatePath('/messages', 'layout')
  return ok({ id: data.id })
}

export async function markRead(conversationId: string): Promise<void> {
  const me = await getMe()
  if (!me || !z.uuid().safeParse(conversationId).success) return
  const supabase = await createClient()
  await supabase
    .from('conversation_members')
    .update({ last_read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('profile_id', me.id)
}
