'use client'

import { useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'

export default function HighlightForm({ userId, initialHighlights }: { userId: string, initialHighlights: any[] }) {
  const [highlights, setHighlights] = useState(initialHighlights)
  const [title, setTitle] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const supabase = createClient()
  const router = useRouter()

  async function handleAddHighlight(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    const { data, error } = await supabase.from('highlights').insert({
      user_id: userId,
      title,
      video_url: videoUrl
    }).select().single()

    if (!error && data) {
      setHighlights([data, ...highlights])
      setTitle('')
      setVideoUrl('')
      router.refresh()
    }
    setLoading(false)
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this highlight?')) return
    await supabase.from('highlights').delete().eq('id', id)
    setHighlights(highlights.filter((h) => h.id !== id))
    router.refresh()
  }

  return (
    <div className="bg-white border border-slate-100 rounded-2xl p-6 md:p-8 shadow-sm mb-8">
      <h2 className="section-title">Manage Tape & Highlights</h2>
      
      {/* Add New Highlight */}
      <form onSubmit={handleAddHighlight} className="flex flex-col md:flex-row gap-4 mb-8">
        <input 
          required placeholder="Video Title (e.g. 2023 Season Highlights)" 
          value={title} onChange={(e) => setTitle(e.target.value)}
          className="input-field flex-1"
        />
        <input 
          required placeholder="YouTube / Video URL" type="url"
          value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)}
          className="input-field flex-1"
        />
        <button type="submit" disabled={loading || !title || !videoUrl} className="btn-primary py-3 px-8 whitespace-nowrap">
          {loading ? 'Adding...' : 'Add Tape +'}
        </button>
      </form>

      {/* List Existing Highlights */}
      <div className="flex flex-col gap-3">
        {highlights.length === 0 ? (
          <p className="text-slate-500 font-bold uppercase tracking-wider text-sm">No highlights added yet.</p>
        ) : (
          highlights.map((h) => (
            <div key={h.id} className="flex justify-between items-center bg-slate-50 border-2 border-slate-200 p-4">
              <div>
                <p className="font-black text-slate-900 uppercase tracking-wide">{h.title}</p>
                <a href={h.video_url} target="_blank" className="text-sm font-bold text-blue-600 hover:underline">{h.video_url}</a>
              </div>
              <button onClick={() => handleDelete(h.id)} className="text-red-600 font-bold uppercase text-sm hover:underline">
                Delete
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}