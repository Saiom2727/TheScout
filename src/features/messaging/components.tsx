'use client'

import { ActionForm } from '@/ui/form'
import { useActionState, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MessageCircle, SendHorizontal } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { buttonClasses } from '@/ui/button'
import { formatTime } from '@/lib/format-time'
import { cx } from '@/ui/cx'
import { markRead, sendMessage, startConversation } from './actions'

export function MessageButton({ profileId }: { profileId: string }) {
  const [state, action, pending] = useActionState(startConversation, null)
  return (
    <ActionForm action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="profile_id" value={profileId} />
      <button type="submit" disabled={pending} className={buttonClasses('outlineLight', 'sm')}>
        <MessageCircle className="size-4" aria-hidden /> Message
      </button>
      {state && !state.ok && (
        <p role="alert" className="max-w-56 text-xs text-white/85">
          {state.error}
        </p>
      )}
    </ActionForm>
  )
}

export type ChatMessage = { id: string; sender_id: string; body: string; created_at: string }

export function ChatThread({
  conversationId,
  meId,
  initial,
}: {
  conversationId: string
  meId: string
  initial: ChatMessage[]
}) {
  const [messages, setMessages] = useState(initial)
  // When the server sends a fresh list (after router.refresh), adopt it.
  const [prevInitial, setPrevInitial] = useState(initial)
  if (initial !== prevInitial) {
    setPrevInitial(initial)
    setMessages(initial)
  }
  const [state, action, pending] = useActionState(sendMessage, null)
  const endRef = useRef<HTMLLIElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const router = useRouter()

  // Live delivery via Supabase Realtime (RLS limits it to conversation members).
  useEffect(() => {
    const supabase = createClient()
    let channel: ReturnType<typeof supabase.channel> | null = null
    let cancelled = false
    void (async () => {
      // Messages are members-only (RLS), so the Realtime connection must carry
      // the user's session before subscribing, or every row is filtered out.
      const { data } = await supabase.auth.getSession()
      if (cancelled) return
      if (data.session) await supabase.realtime.setAuth(data.session.access_token)
      channel = supabase
        .channel(`conversation-${conversationId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'v2',
            table: 'messages',
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => {
            const m = payload.new as ChatMessage
            setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
            if (m.sender_id !== meId) void markRead(conversationId)
          },
        )
        .subscribe()
    })()
    void markRead(conversationId)
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [conversationId, meId])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages])

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset()
      router.refresh() // fallback if Realtime is unavailable
    }
  }, [state, router])

  return (
    <div className="flex h-[min(70vh,640px)] flex-col overflow-hidden rounded-3xl border border-ink/5 bg-white">
      <ol className="flex flex-1 flex-col gap-2 overflow-y-auto p-4" aria-live="polite" aria-label="Messages">
        {messages.length === 0 && <li className="m-auto text-sm text-ink/65">Say hello 👋</li>}
        {messages.map((m) => {
          const mine = m.sender_id === meId
          return (
            <li
              key={m.id}
              className={cx(
                'flex max-w-[80%] flex-col',
                mine ? 'self-end items-end' : 'self-start items-start',
              )}
            >
              <span
                className={cx(
                  'whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-[15px]',
                  mine ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-ink/5',
                )}
              >
                {m.body}
              </span>
              <span className="mt-0.5 text-[10px] text-ink/65" suppressHydrationWarning>
                {formatTime(m.created_at, 'time')}
              </span>
            </li>
          )
        })}
        <li ref={endRef} aria-hidden className="h-px" />
      </ol>
      <ActionForm ref={formRef} action={action} className="flex gap-2 border-t border-ink/5 p-3">
        <input type="hidden" name="conversation_id" value={conversationId} />
        <label htmlFor="message-body" className="sr-only">
          Message
        </label>
        <input
          id="message-body"
          name="body"
          autoComplete="off"
          maxLength={2000}
          placeholder="Type a message…"
          className="h-11 min-w-0 flex-1 rounded-full border-2 border-ink/10 px-4 outline-none focus:border-ink"
        />
        <button
          type="submit"
          disabled={pending}
          aria-label="Send"
          className={buttonClasses('primary', 'md', 'px-4')}
        >
          <SendHorizontal className="size-4" aria-hidden />
        </button>
      </ActionForm>
      {state && !state.ok && (
        <p role="alert" className="px-4 pb-3 text-xs font-semibold text-live">
          {state.error}
        </p>
      )}
    </div>
  )
}
