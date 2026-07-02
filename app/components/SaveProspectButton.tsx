

'use client'

import { useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'

export default function SaveProspectButton({ 
  athleteId, coachId, initialSaved 
}: { 
  athleteId: string, coachId: string, initialSaved: boolean 
}) {
  const [isSaved, setIsSaved] = useState(initialSaved)
  const [loading, setLoading] = useState(false)
  const supabase = createClient()
  const router = useRouter()

  async function toggleSave() {
    setLoading(true)
    if (isSaved) {
      await supabase.from('saved_prospects').delete().match({ coach_id: coachId, athlete_id: athleteId })
      setIsSaved(false)
    } else {
      await supabase.from('saved_prospects').insert({ coach_id: coachId, athlete_id: athleteId })
      setIsSaved(true)
    }
    setLoading(false)
    router.refresh()
  }

  return (
    <button 
      onClick={toggleSave} 
      disabled={loading}
      className={`font-black uppercase tracking-wide py-3 px-6 rounded-none transition-all active:scale-95 border-x-0 border-y-0 ${
        isSaved 
          ? 'bg-yellow-400 text-slate-900 hover:bg-yellow-500' 
          : 'bg-white text-slate-900 hover:bg-slate-50'
      }`}
    >
      {isSaved ? '★ Shortlisted' : '☆ Add to Shortlist'}
    </button>
  )
}