'use client'

import { useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'

export default function EndorsementForm({ athleteId, coachId }: { athleteId: string, coachId: string }) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const supabase = createClient()
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!content.trim()) return
    setLoading(true)

    await supabase.from('endorsements').insert({
      athlete_id: athleteId,
      coach_id: coachId,
      content: content.trim()
    })

    setContent('')
    setLoading(false)
    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 border-t-2 border-slate-700 pt-6">
      <label className="text-sm font-black uppercase tracking-widest text-blue-400 mb-2 block">Leave a Coach Note</label>
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Endorse this athlete's skills, work ethic, etc..."
        className="w-full bg-slate-800 border-2 border-slate-700 text-white p-3 outline-none focus:border-blue-500 transition-colors resize-none placeholder:text-slate-500"
        rows={3}
        required
      />
      <div className="flex justify-end mt-2">
        <button type="submit" disabled={loading} className="bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-widest text-xs py-2 px-4 transition-colors">
          {loading ? 'Posting...' : 'Submit Note'}
        </button>
      </div>
    </form>
  )
}