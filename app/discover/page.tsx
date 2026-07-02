import { createClient } from '@/utils/supabase/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import DiscoverFilters from '../components/DiscoverFilters'

function getLevelBadge(level: string) {
  switch (level) {
    case 'Professional': return 'bg-purple-100 text-purple-700 border-purple-200'
    case 'Semi-Pro': return 'bg-blue-100 text-blue-700 border-blue-200'
    case 'High School/College': return 'bg-orange-100 text-orange-700 border-orange-200'
    case 'Youth/Academy': return 'bg-emerald-100 text-emerald-700 border-emerald-200'
    default: return 'bg-slate-100 text-slate-700 border-slate-200'
  }
}

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; sport?: string; level?: string }>
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const params = await searchParams

  let query = supabase
    .from('profiles')
    .select('*')
    .eq('onboarding_completed', true)
    .order('updated_at', { ascending: false })

  if (params.q) query = query.ilike('full_name', `%${params.q}%`)
  if (params.role) query = query.eq('role_type', params.role)
  if (params.sport) query = query.ilike('sport', `%${params.sport}%`)
  if (params.level) query = query.eq('experience_level', params.level)

  const { data: profiles } = await query

  return (
    <div className="min-h-screen py-10 px-4 text-black">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-4xl font-black text-slate-900 mb-2 tracking-tight">Discover Network</h1>
        <p className="text-slate-500 font-medium mb-8">Find athletes and coaches to build your network.</p>
        
        <DiscoverFilters />

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {profiles?.map((profile) => {
             const isCoach = profile.role_type === 'coach'
             const isAcademy = profile.role_type === 'academy'
             const isSponsor = profile.role_type === 'sponsor'
             
             let headerBg = 'bg-blue-600'
             if (isCoach) headerBg = 'bg-slate-800'
             if (isAcademy) headerBg = 'bg-emerald-600'
             if (isSponsor) headerBg = 'bg-amber-500'
             
             let roleLabel = profile.sport
             if (isCoach) roleLabel = 'Coach'
             if (isAcademy) roleLabel = 'Academy'
             if (isSponsor) roleLabel = 'Sponsor'

             return (
              <Link href={`/profile/${profile.id}`} key={profile.id} className="block group">
                <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden hover:shadow-lg hover:-translate-y-1 transition-all duration-300 h-full flex flex-col">
                  
                  {/* Card Header Solid Color */}
                  <div className={`h-20 ${headerBg} w-full`}></div>
                  
                  {/* Avatar */}
                  <div className="px-4 relative flex justify-center -mt-10 mb-2">
                    <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center border-4 border-white shadow-sm text-4xl relative z-10 group-hover:scale-110 transition-transform duration-300">
                      {isAcademy ? '🏛️' : isSponsor ? '🤝' : '👤'}
                    </div>
                  </div>

                  {/* Body */}
                  <div className="px-5 pb-6 text-center flex-grow flex flex-col">
                    <h2 className="text-lg font-black text-slate-900 capitalize truncate group-hover:text-blue-600 transition-colors">
                      {profile.full_name || 'Anonymous'}
                    </h2>
                    
                    <p className={`text-[11px] font-black uppercase tracking-widest mt-1 ${isCoach ? 'text-slate-600' : isAcademy ? 'text-emerald-700' : isSponsor ? 'text-amber-600' : 'text-blue-600'}`}>
                      {roleLabel} {profile.position && !isCoach && !isAcademy && !isSponsor && `• ${profile.position}`}
                    </p>

                    <div className="mt-auto pt-5 flex flex-wrap justify-center gap-2">
                      {profile.location && (
                        <span className="px-2.5 py-1 bg-slate-50 border border-slate-100 rounded-lg text-[10px] font-bold text-slate-600 truncate max-w-[120px]">
                          📍 {profile.location}
                        </span>
                      )}
                      {profile.experience_level && !isAcademy && !isSponsor && (
                        <span className={`px-2.5 py-1 border rounded-lg text-[10px] font-bold ${getLevelBadge(profile.experience_level)}`}>
                          🏆 {profile.experience_level}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            )
          })}

          {profiles?.length === 0 && (
            <div className="col-span-full bg-white rounded-3xl border border-slate-100 p-12 text-center shadow-sm">
              <span className="text-4xl block mb-3 opacity-30">🔍</span>
              <h3 className="text-lg font-bold text-slate-900">No profiles found</h3>
              <p className="text-slate-500 mt-1">Try adjusting your filters.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}