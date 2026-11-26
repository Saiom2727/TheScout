import 'server-only'
import { createClient } from '@/lib/supabase/server'

export async function getMyConversations() {
  const supabase = await createClient()
  const { data } = await supabase.rpc('my_conversations')
  return (data ?? []).map((c) => ({ ...c, unread: Number(c.unread) }))
}

export async function getUnreadTotal() {
  const conversations = await getMyConversations()
  return conversations.reduce((sum, c) => sum + c.unread, 0)
}

export async function getConversation(id: string, meId: string) {
  const supabase = await createClient()
  const { data: members } = await supabase
    .from('conversation_members')
    .select(
      'profile_id, profile:profiles!inner(actor:actors!profiles_actor_id_fkey!inner(handle, display_name, avatar_color))',
    )
    .eq('conversation_id', id)
  if (!members?.length) return null // not a member (RLS) or no such conversation
  const other = members.find((m) => m.profile_id !== meId)
  const { data: messages } = await supabase
    .from('messages')
    .select('id, sender_id, body, created_at')
    .eq('conversation_id', id)
    .order('created_at', { ascending: false })
    .limit(100)
  return { other: other?.profile.actor ?? null, messages: (messages ?? []).reverse() }
}
