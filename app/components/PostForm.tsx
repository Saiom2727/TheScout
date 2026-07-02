
'use client'

import { useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'

export default function PostForm({ userId }: { userId: string }) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!content.trim()) return

    setLoading(true)
    const { error } = await supabase.from('posts').insert({
      user_id: userId,
      content: content.trim()
    })

    setLoading(false)
    if (!error) {
      setContent('')
      router.refresh()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border-2 border-slate-100 p-5 mb-8">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="SHARE AN UPDATE, HIGHLIGHT, OR THOUGHT..."
        className="w-full resize-none outline-none text-slate-900 placeholder:text-slate-400 placeholder:font-black placeholder:uppercase placeholder:tracking-wide font-medium text-lg bg-transparent"
        rows={3}
      />
      <div className="flex justify-end border-t-2 border-slate-50 pt-4 mt-2">
        <button 
          type="submit" 
          disabled={loading || !content.trim()} 
          className="btn-primary rounded-xl px-8 py-2.5 text-sm disabled:opacity-50"
        >
          {loading ? 'POSTING...' : 'POST UPDATE'}
        </button>
      </div>
    </form>
  )
}