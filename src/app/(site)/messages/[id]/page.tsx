import { flags } from '@/lib/flags'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { z } from 'zod'
import { requireMe } from '@/lib/auth/viewer'
import { ChatThread } from '@/features/messaging/components'
import { getConversation } from '@/features/messaging/queries'
import { Avatar } from '@/ui/misc'

export const metadata: Metadata = { title: 'Conversation' }

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  if (!flags.social) notFound()
  const { id } = await params
  const me = await requireMe(`/messages/${id}`)
  if (!z.uuid().safeParse(id).success) notFound()
  const conversation = await getConversation(id, me.id)
  if (!conversation) notFound()
  const { other, messages } = conversation
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex items-center gap-3">
        <Link
          href="/messages"
          aria-label="All messages"
          className="grid size-9 place-items-center rounded-full hover:bg-ink/5"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        {other && (
          <Link href={`/u/${other.handle}`} className="flex items-center gap-3 hover:underline">
            <Avatar name={other.display_name} color={other.avatar_color} />
            <span>
              <span className="block font-semibold">{other.display_name}</span>
              <span className="block text-xs text-ink/65">@{other.handle}</span>
            </span>
          </Link>
        )}
      </div>
      <ChatThread conversationId={id} meId={me.id} initial={messages} />
    </div>
  )
}
