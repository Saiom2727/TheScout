import { createClient } from '@/utils/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import PostCard from '../../components/PostCard'
import SaveProspectButton from '../../components/SaveProspectButton'
import EndorsementForm from '../../components/EndorsementForm'
import ProfileTeams from '../../components/sports/ProfileTeams'

function getYouTubeEmbedUrl(url: string) {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? `https://www.youtube.com/embed/${match[2]}` : null;
}

export default async function PublicProfile({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    const supabase = await createClient()

    const { data: { user: currentUser } } = await supabase.auth.getUser()
    const { data: profile, error } = await supabase.from('profiles').select('*').eq('id', id).single()

    if (error || !profile) notFound()

    const isOwner = currentUser?.id === profile.id
    let isViewerCoach = false
    let isSavedByViewer = false

    if (currentUser) {
        const { data: viewerProfile } = await supabase.from('profiles').select('role_type').eq('id', currentUser.id).single()
        isViewerCoach = viewerProfile?.role_type === 'coach'

        if (isViewerCoach) {
            const { data: saved } = await supabase.from('saved_prospects').select('id').eq('coach_id', currentUser.id).eq('athlete_id', id).single()
            isSavedByViewer = !!saved
        }
    }

    let shortlistedAthletes: any[] = []
    if (isOwner && profile.role_type === 'coach') {
        const { data: saved } = await supabase.from('saved_prospects').select('athlete_id').eq('coach_id', profile.id)
        if (saved && saved.length > 0) {
            const ids = saved.map((s: any) => s.athlete_id)
            const { data: athletes } = await supabase.from('profiles').select('id, full_name, sport, position, experience_level, location').in('id', ids)
            shortlistedAthletes = athletes || []
        }
    }

    const { data: posts } = await supabase.from('posts').select(`
            id, content, created_at, user_id, profiles ( id, full_name, role_type, sport ),
            likes ( user_id ), comments ( id, content, created_at, user_id, profiles (id, full_name) )
        `).eq('user_id', id).order('created_at', { ascending: false })

    const { data: achievements } = await supabase.from('achievements').select('*').eq('user_id', id).order('date_achieved', { ascending: false })
    const { data: highlights } = await supabase.from('highlights').select('*').eq('user_id', id).order('created_at', { ascending: false })
    const { data: endorsements } = await supabase.from('endorsements').select(`
        id, content, created_at, coach:profiles!endorsements_coach_id_fkey(id, full_name, team_name)
    `).eq('athlete_id', id).order('created_at', { ascending: false })

    const { data: rawStats } = await supabase.from('player_stats').select('*').eq('user_id', id)
    
    const groupedStats = (rawStats || []).reduce((acc: any, stat: any) => {
        if (!acc[stat.season]) acc[stat.season] = []
        acc[stat.season].push(stat)
        return acc
    }, {})
    const sortedSeasons = Object.entries(groupedStats).sort((a: any, b: any) => b[0].localeCompare(a[0]))

    const isCoachTheme = profile.role_type === 'coach'
    const isAcademyTheme = profile.role_type === 'academy'
    const isSponsorTheme = profile.role_type === 'sponsor'
    const isOrg = isAcademyTheme || isSponsorTheme
    
    // Dynamic Theme Variables
    let bannerBg = 'bg-[#0B1E36]'
    let bannerBorder = 'border-blue-600'
    let themeBg = 'bg-blue-700'
    let themeText = 'text-[#0B1E36]'
    let linkHoverText = 'hover:text-blue-700'
    let groupHoverText = 'group-hover:text-blue-600'
    
    if (isCoachTheme) {
        bannerBg = 'bg-slate-900'; bannerBorder = 'border-red-600'; themeBg = 'bg-red-600'; themeText = 'text-red-600'; linkHoverText = 'hover:text-red-600'; groupHoverText = 'group-hover:text-red-600';
    } else if (isAcademyTheme) {
        bannerBg = 'bg-emerald-950'; bannerBorder = 'border-emerald-500'; themeBg = 'bg-emerald-600'; themeText = 'text-emerald-700'; linkHoverText = 'hover:text-emerald-700'; groupHoverText = 'group-hover:text-emerald-600';
    } else if (isSponsorTheme) {
        bannerBg = 'bg-amber-950'; bannerBorder = 'border-amber-500'; themeBg = 'bg-amber-500'; themeText = 'text-amber-600'; linkHoverText = 'hover:text-amber-600'; groupHoverText = 'group-hover:text-amber-600';
    }

    let badgeLabel = 'Athlete'
    if (isCoachTheme) badgeLabel = 'Coach'
    if (isAcademyTheme) badgeLabel = 'Academy'
    if (isSponsorTheme) badgeLabel = 'Sponsor'

    return (
        <div className="min-h-screen text-slate-900 pb-12 font-sans">
            <div className={`${bannerBg} text-white shadow-md relative border-b-4 ${bannerBorder}`}>
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20">
                    <div className="flex flex-col md:flex-row gap-8 items-center justify-between">
                        <div className="flex flex-col md:flex-row items-center gap-8 text-center md:text-left">
                            <div className="w-32 h-32 md:w-40 md:h-40 bg-white/10 rounded-full border-4 border-white/30 shadow-lg flex items-center justify-center text-6xl">
                                {isAcademyTheme ? '🏛️' : isSponsorTheme ? '🤝' : '👤'}
                            </div>
                            <div>
                                <div className="flex items-center gap-3 justify-center md:justify-start mb-3">
                                    <span className={`${themeBg} text-white text-xs font-black uppercase tracking-widest px-4 py-1.5 rounded-md shadow-sm`}>
                                        {badgeLabel}
                                    </span>
                                    <span className="text-white/90 text-sm font-bold tracking-widest uppercase bg-black/20 px-3 py-1 rounded-md">
                                        {profile.sport} {profile.position && !isOrg && `• ${profile.position}`}
                                    </span>
                                </div>
                                <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-white mb-2 uppercase">
                                    {profile.full_name || 'Anonymous'}
                                </h1>
                                <p className="text-lg text-white/80 font-bold uppercase tracking-wide">
                                    {!isOrg ? (profile.team_name || 'Free Agent') : ''} 
                                    {profile.location && (isOrg ? `📍 ${profile.location}` : ` • 📍 ${profile.location}`)}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-3 w-full md:w-auto justify-center">
                            {isOwner ? (
                                <Link href="/edit-profile" className="bg-white/10 hover:bg-white/20 border-2 border-white/30 text-white font-black uppercase tracking-wide py-3 px-6 rounded-xl transition-all active:scale-95">
                                    Update Profile
                                </Link>
                            ) : (
                                <>
                                    {isViewerCoach && profile.role_type === 'athlete' && currentUser && (
                                        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
                                            <SaveProspectButton athleteId={profile.id} coachId={currentUser.id} initialSaved={isSavedByViewer} />
                                        </div>
                                    )}
                                    <Link href={`/inbox?chat=${profile.id}`} className="bg-white text-slate-900 hover:bg-slate-50 font-black uppercase tracking-wide py-3 px-8 rounded-xl shadow-md hover:shadow-lg transition-all active:scale-95 border-2 border-transparent">
                                        Message
                                    </Link>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
                
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 flex flex-col gap-8">

                        <ProfileTeams profileId={profile.id} />

                        <div className="bg-white border-2 border-slate-100 rounded-2xl shadow-sm p-6 md:p-8">
                            <h2 className={`text-xl font-black uppercase tracking-widest ${themeText} mb-6 flex items-center gap-2`}>
                                <span>{isOrg ? '🏛️' : isCoachTheme ? '📋' : '📊'}</span>
                                {isOrg ? 'Organization Profile' : isCoachTheme ? 'Coaching Profile' : 'Scouting Report'}
                            </h2>

                            <div className={`grid grid-cols-2 md:grid-cols-${isOrg ? '3' : '4'} gap-4 mb-8 pb-8 border-b-2 border-slate-100`}>
                                {!isOrg && (
                                    <div className="bg-slate-50 border-2 border-slate-100 rounded-xl p-5 text-center">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Level</p>
                                        <p className="font-black text-slate-900 leading-tight uppercase">{profile.experience_level || '--'}</p>
                                    </div>
                                )}
                                {!isCoachTheme && !isOrg && (
                                    <>
                                        <div className="bg-slate-50 border-2 border-slate-100 rounded-xl p-5 text-center">
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Height</p>
                                            <p className="font-black text-slate-900 leading-tight">{profile.height || '--'}</p>
                                        </div>
                                        <div className="bg-slate-50 border-2 border-slate-100 rounded-xl p-5 text-center">
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Weight</p>
                                            <p className="font-black text-slate-900 leading-tight">{profile.weight || '--'}</p>
                                        </div>
                                    </>
                                )}
                                {isOrg && (
                                    <>
                                        <div className="bg-slate-50 border-2 border-slate-100 rounded-xl p-5 text-center">
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Email</p>
                                            {profile.contact_email ? (
                                                <a href={`mailto:${profile.contact_email}`} className={`font-black text-slate-900 ${linkHoverText} transition-colors truncate block`}>{profile.contact_email}</a>
                                            ) : <p className="font-black text-slate-300">--</p>}
                                        </div>
                                        <div className="bg-slate-50 border-2 border-slate-100 rounded-xl p-5 text-center">
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Website</p>
                                            {profile.website ? (
                                                <a href={profile.website} target="_blank" rel="noopener noreferrer" className={`font-black text-slate-900 ${linkHoverText} transition-colors truncate block`}>
                                                    {profile.website.replace(/^https?:\/\//, '')}
                                                </a>
                                            ) : <p className="font-black text-slate-300">--</p>}
                                        </div>
                                    </>
                                )}
                                <div className="bg-slate-50 border-2 border-slate-100 rounded-xl p-5 text-center">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Social</p>
                                    <div className="flex justify-center gap-4 mt-1">
                                        {profile.instagram_url && <a href={profile.instagram_url} className={`font-black text-slate-900 ${linkHoverText} transition-colors`}>IG</a>}
                                        {profile.linkedin_url && <a href={profile.linkedin_url} className={`font-black text-slate-900 ${linkHoverText} transition-colors`}>IN</a>}
                                        {!profile.instagram_url && !profile.linkedin_url && <span className="font-black text-slate-300">--</span>}
                                    </div>
                                </div>
                            </div>
                            <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-3">About</h3>
                            <p className="text-slate-700 leading-relaxed font-medium whitespace-pre-wrap">
                                {profile.bio || <span className="text-slate-400 italic font-medium">No description provided yet.</span>}
                            </p>
                        </div>

                        {profile.role_type === 'athlete' && (
                            <div>
                                <h2 className="text-xl font-black uppercase tracking-widest text-slate-900 mb-4 flex items-center gap-2">
                                    <span>🎬</span> Match Footage
                                </h2>
                                {highlights && highlights.length > 0 ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        {highlights.map((vid: any) => {
                                            const embedUrl = getYouTubeEmbedUrl(vid.video_url);
                                            return (
                                                <div key={vid.id} className="bg-slate-900 p-2 rounded-2xl overflow-hidden border-2 border-slate-800 shadow-sm group">
                                                    <div className="rounded-xl overflow-hidden relative">
                                                        {embedUrl ? (
                                                            <iframe className="w-full aspect-video bg-black relative z-10" src={embedUrl} allowFullScreen></iframe>
                                                        ) : (
                                                            <a href={vid.video_url} target="_blank" className="flex flex-col items-center justify-center w-full aspect-video bg-slate-800 text-blue-400 font-bold hover:bg-slate-700 transition-colors uppercase tracking-wider">
                                                                <span className="text-3xl mb-2">↗️</span>
                                                                Watch Video
                                                            </a>
                                                        )}
                                                    </div>
                                                    <div className="p-3 pl-4">
                                                        <p className="text-white font-bold text-sm truncate uppercase tracking-wide">{vid.title}</p>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                ) : (
                                    <div className="bg-white border-2 border-slate-100 rounded-2xl p-10 text-center shadow-sm">
                                        <span className="text-4xl block mb-2 opacity-50">📼</span>
                                        <p className="text-slate-400 font-bold uppercase tracking-wide">No tape available yet.</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {!isOrg && (
                            <div className="bg-white border-2 border-slate-100 rounded-2xl shadow-sm p-6 md:p-8">
                                <h2 className={`text-xl font-black uppercase tracking-widest ${themeText} mb-8 flex items-center gap-2`}>
                                    <span>🏆</span> Career Path and Achievements
                                </h2>
                                {achievements && achievements.length > 0 ? (
                                    <div className="pl-6 border-l-4 border-slate-100 space-y-10 relative">
                                        {achievements.map((ach: any) => (
                                            <div key={ach.id} className="relative pl-6 group">
                                                <div className={`absolute -left-[38px] top-1 w-4 h-4 ${themeBg} rounded-full border-4 border-white shadow-sm`}></div>
                                                
                                                <p className={`text-xs font-black text-slate-400 tracking-widest uppercase mb-1`}>
                                                    {new Date(ach.date_achieved).toLocaleDateString('en-US', { year: 'numeric', month: 'short' })}
                                                </p>
                                                <h3 className={`text-lg font-black uppercase tracking-wide text-slate-900 ${groupHoverText} transition-colors`}>{ach.title}</h3>
                                                {ach.organization && <p className="text-slate-500 font-bold uppercase text-sm mt-1">🏢 {ach.organization}</p>}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-center text-slate-400 font-bold uppercase tracking-wide py-4">
                                        Timeline empty
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col gap-8">
                        
                        {profile.role_type === 'athlete' && (
                            <div className="bg-white border-2 border-slate-100 rounded-2xl shadow-sm p-6 relative">
                                <h2 className="text-lg font-black uppercase tracking-widest text-slate-900 mb-6 flex items-center gap-2">
                                    <span>📈</span> Statistics
                                </h2>
                                
                                {sortedSeasons.length > 0 ? (
                                    <div className="flex flex-col gap-5">
                                        {sortedSeasons.map(([season, seasonStats]: any) => (
                                            <div key={season} className="bg-slate-50 border-2 border-slate-100 rounded-xl p-4">
                                                <h3 className="text-xs font-black bg-slate-800 text-white px-3 py-1 rounded inline-block uppercase tracking-widest mb-3">
                                                    {season}
                                                </h3>
                                                <div className="grid grid-cols-2 gap-3">
                                                    {seasonStats.map((stat: any) => (
                                                        <div key={stat.id} className="bg-white border border-slate-200 rounded-lg p-3 text-center shadow-sm">
                                                            <span className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 truncate">
                                                                {stat.stat_name}
                                                            </span>
                                                            <span className="block text-lg font-black text-slate-900">
                                                                {stat.stat_value}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="bg-slate-50 rounded-xl p-6 text-center border-2 border-slate-100">
                                        <span className="text-2xl block mb-2 opacity-30">📊</span>
                                        <p className="text-slate-400 font-bold text-sm uppercase tracking-wider">No stats reported.</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {profile.role_type === 'athlete' && (
                            <div className="bg-slate-900 text-white rounded-2xl shadow-sm border-2 border-slate-800 p-6 relative">
                                <h2 className="text-lg font-black uppercase tracking-widest mb-6 text-blue-400 flex items-center gap-2">
                                    <span>📝</span> Coach Notes
                                </h2>
                                
                                {endorsements && endorsements.length > 0 ? (
                                    <div className="flex flex-col gap-4">
                                        {endorsements.map((end: any) => (
                                            <div key={end.id} className="bg-slate-800 rounded-xl p-5 border border-slate-700">
                                                <p className="text-slate-200 text-sm font-medium italic mb-4 leading-relaxed">"{end.content}"</p>
                                                <Link href={`/profile/${end.coach.id}`} className="inline-flex items-center gap-2 text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors uppercase tracking-wider">
                                                    <span className="w-5 h-5 bg-slate-700 rounded-full flex items-center justify-center">👤</span>
                                                    {end.coach.full_name}
                                                </Link>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="bg-slate-800/50 rounded-xl p-6 text-center border border-slate-700/50">
                                        <p className="text-slate-400 font-bold text-sm uppercase tracking-wider">No notes yet.</p>
                                    </div>
                                )}

                                {isViewerCoach && !isOwner && currentUser && (
                                    <div className="mt-6 pt-6 border-t border-slate-700">
                                        <EndorsementForm athleteId={profile.id} coachId={currentUser.id} />
                                    </div>
                                )}
                            </div>
                        )}

                        <div>
                            <h2 className="text-lg font-black uppercase tracking-widest text-slate-900 mb-4 flex items-center gap-2">
                                <span>📱</span> Feed
                            </h2>
                            <div className="flex flex-col gap-4">
                                {posts && posts.length > 0 ? (
                                    posts.slice(0, 3).map((post: any) => (
                                        <PostCard key={post.id} post={post} currentUserId={currentUser?.id || ''} />
                                    ))
                                ) : (
                                    <div className="bg-white rounded-2xl border-2 border-slate-100 shadow-sm p-8 text-center">
                                        <span className="text-3xl block mb-2 opacity-30">📭</span>
                                        <p className="text-slate-400 font-bold uppercase tracking-wide text-sm">No recent activity</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {isOwner && profile.role_type === 'coach' && (
                    <div className="mt-12 mb-8">
                        <div className="bg-slate-900 rounded-3xl p-6 md:p-8 shadow-xl border-2 border-slate-800">
                            
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 border-b-2 border-slate-800 pb-4">
                                <div className="flex items-center gap-3">
                                    <h2 className="text-xl font-black uppercase tracking-widest text-white">⭐ My Shortlist</h2>
                                    <span className="bg-yellow-500/20 text-yellow-400 text-[10px] uppercase font-black tracking-widest px-3 py-1 rounded-md border border-yellow-500/30">Private</span>
                                </div>
                                <Link href="/discover" className="text-sm font-black uppercase tracking-wide text-red-400 hover:text-red-300 transition-colors">
                                    Network &rarr;
                                </Link>
                            </div>

                            {shortlistedAthletes.length > 0 ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {shortlistedAthletes.map(athlete => (
                                        <Link href={`/profile/${athlete.id}`} key={athlete.id}>
                                            <div className="bg-slate-800 hover:bg-slate-700 border-2 border-slate-700 rounded-xl p-4 transition-all flex items-center gap-4 group">
                                                <div className="w-12 h-12 bg-slate-700 rounded-full flex items-center justify-center text-xl group-hover:scale-110 transition-transform">👤</div>
                                                <div className="flex-1 min-w-0">
                                                    <h3 className={`font-black uppercase tracking-wide text-white truncate group-hover:text-red-400 transition-colors`}>{athlete.full_name}</h3>
                                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider truncate">{athlete.sport} {athlete.position && `• ${athlete.position}`}</p>
                                                </div>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            ) : (
                                <div className="bg-slate-800/50 rounded-2xl p-8 text-center border-2 border-slate-700/50">
                                    <span className="text-4xl block mb-3 opacity-50">📂</span>
                                    <p className="text-slate-300 font-black uppercase tracking-widest">Shortlist Empty</p>
                                    <p className="text-slate-500 text-sm font-bold uppercase tracking-wide mt-1">Save athletes to keep an eye on.</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}