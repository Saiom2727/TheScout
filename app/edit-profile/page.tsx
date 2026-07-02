import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import ProfileForm from '../components/ProfileForm'
import HighlightForm from '../components/HighlightForm'
import AchievementAndStatsForm from '../components/AchievementForm' 
import Link from 'next/link'

export default async function EditProfilePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  // Fetch basic profile
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  // Fetch highlights, achievements, AND stats
  const { data: highlights } = await supabase.from('highlights').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
  const { data: achievements } = await supabase.from('achievements').select('*').eq('user_id', user.id).order('date_achieved', { ascending: false })
  const { data: stats } = await supabase.from('player_stats').select('*').eq('user_id', user.id).order('created_at', { ascending: false })

  const isAthlete = profile?.role_type === 'athlete'

  return (
    <div className="min-h-screen pb-12 pt-8 px-4 font-sans text-slate-900">
      <div className="max-w-4xl mx-auto flex flex-col gap-8">
        
        {/* Header */}
        <div className="flex justify-between items-end mb-4 border-b-4 border-blue-600 pb-4">
          <div>
            <h1 className="text-4xl font-black uppercase tracking-tighter">Edit Dashboard</h1>
            <p className="text-slate-500 font-bold uppercase tracking-widest text-sm mt-1">Keep your scouting report sharp.</p>
          </div>
          <Link href={`/profile/${user.id}`} className="btn-secondary bg-slate-900 text-white px-4 py-2 rounded-lg font-bold">
            View Profile ↗
          </Link>
        </div>

        {/* 1. Core Profile Stats */}
        <div className="bg-white border-2 border-slate-200 p-8 shadow-[4px_4px_0px_0px_rgba(15,23,42,0.1)]">
          <ProfileForm profile={profile} />
        </div>

        {/* 2. Athlete-Only Forms (Videos) */}
        {isAthlete && (
          <HighlightForm userId={user.id} initialHighlights={highlights || []} />
        )}

        {/* 3. Career Timeline & Stats (Hidden for Academies/Sponsors) */}
        {(profile?.role_type === 'athlete' || profile?.role_type === 'coach') && (
          <AchievementAndStatsForm 
            userId={user.id} 
            initialAchievements={achievements || []} 
            initialStats={stats || []} 
          />
        )}

      </div>
    </div>
  )
}