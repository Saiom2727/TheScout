'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

export async function markChatAsRead(chatPartnerId: string) {
  const supabase = await createClient()
  
  // Securely get the current user on the server
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  // Update messages where the current user is the receiver
  await supabase
    .from('messages')
    .update({ is_read: true })
    .eq('receiver_id', user.id)
    .eq('sender_id', chatPartnerId)
    .eq('is_read', false)

  // This is the magic command: it forces the Navbar to re-render instantly
  revalidatePath('/', 'layout')
}