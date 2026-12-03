import { flags } from '@/lib/flags'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import { MessageCircle } from 'lucide-react'
import { requireMe } from '@/lib/auth/viewer'
import { getMyConversations } from '@/features/messaging/queries'
import { LocalTime } from '@/ui/client'
import { Avatar, EmptyState, PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Messages' }

export default async function MessagesPage() {
  if (!flags.social) notFound()
  const me = await requireMe('/messages')
  const conversations = await getMyConversations()
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <PageHeading title="Messages" />
      {conversations.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="size-6" />}
          title="No conversations yet"
          hint="Open someone’s profile and tap Message."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {conversations.map((c) => (
            <li key={c.conversation_id}>
              <Link
                href={`/messages/${c.conversation_id}`}
                className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink/5 hover:ring-ink/20"
              >
                <Avatar name={c.other_name} color={c.other_color} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2">
                    <span className={c.unread ? 'font-bold' : 'font-semibold'}>{c.other_name}</span>
                    <span className="text-xs text-ink/65">@{c.other_handle}</span>
                  </p>
                  <p className={c.unread ? 'truncate text-sm font-semibold' : 'truncate text-sm text-ink/70'}>
                    {c.last_sender === me.id && 'You: '}
                    {c.last_body ?? 'No messages yet'}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 text-xs text-ink/65">
                  <LocalTime iso={c.last_message_at} mode="ago" />
                  {c.unread > 0 && (
                    <span
                      className="grid min-w-5 place-items-center rounded-full bg-volt px-1.5 font-bold text-ink"
                      aria-label={`${c.unread} unread`}
                    >
                      {c.unread}
                    </span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
