

'use client'

import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

function getInitials(name: string) {
    if (!name) return 'U'
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
}

export default function ChatBox({ currentUser, chatPartner, initialMessages }: { currentUser: any, chatPartner: any, initialMessages: any[] }) {
  const [messages, setMessages] = useState(initialMessages)
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const supabase = createClient()
  const router = useRouter()
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function handleSend(e: React.FormEvent) {
    e.preventDefault()
    if (!content.trim()) return
    setLoading(true)

    const newMsg = {
      sender_id: currentUser.id,
      receiver_id: chatPartner.id,
      content: content.trim()
    }

    const { data, error } = await supabase.from('messages').insert(newMsg).select().single()

    if (!error && data) {
      setMessages([...messages, data])
      setContent('')
      router.refresh()
    }
    setLoading(false)
  }

  return (
    <div className="flex flex-col h-[600px] bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-3">
        <div className="w-10 h-10 bg-white border border-slate-200 rounded-full flex items-center justify-center text-slate-500 font-bold text-xs">
            {getInitials(chatPartner.full_name)}
        </div>
        <div>
          <Link href={`/profile/${chatPartner.id}`} className="font-semibold text-slate-900 hover:text-blue-700">
            {chatPartner.full_name}
          </Link>
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{chatPartner.role_type}</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4 bg-white">
        {messages.length === 0 ? (
          <p className="text-center text-slate-400 font-medium text-sm mt-10">Start the conversation</p>
        ) : (
          messages.map((msg) => {
            const isMe = msg.sender_id === currentUser.id
            return (
              <div key={msg.id} className={`flex flex-col max-w-[75%] ${isMe ? 'self-end items-end' : 'self-start items-start'}`}>
                <div className={`px-4 py-2.5 rounded-lg ${isMe ? 'bg-slate-800 text-white rounded-tr-none' : 'bg-slate-100 text-slate-900 rounded-tl-none'}`}>
                  <p className="font-medium text-sm">{msg.content}</p>
                </div>
                <span className="text-[10px] font-semibold text-slate-400 mt-1 px-1">
                  {new Date(msg.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            )
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="p-4 border-t border-slate-200 bg-slate-50 flex gap-2">
        <input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Type a message..."
          className="input-field py-2 flex-1"
        />
        <button type="submit" disabled={loading || !content.trim()} className="btn-primary px-6 py-2">
          Send
        </button>
      </form>
    </div>
  )
}