'use client'

import { useState, useMemo } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'

export default function AchievementAndStatsForm({ 
  userId, 
  initialAchievements, 
  initialStats 
}: { 
  userId: string, 
  initialAchievements: any[],
  initialStats: any[] 
}) {
  const supabase = createClient()
  const router = useRouter()

  // --- ACHIEVEMENTS STATE ---
  const [achievements, setAchievements] = useState(initialAchievements || [])
  const [title, setTitle] = useState('')
  const [organization, setOrganization] = useState('')
  const [dateAchieved, setDateAchieved] = useState('')
  const [type, setType] = useState('award')
  const [loadingAch, setLoadingAch] = useState(false)

  // --- STATS STATE ---
  const [stats, setStats] = useState(initialStats || [])
  const [season, setSeason] = useState('')
  const [statName, setStatName] = useState('')
  const [statValue, setStatValue] = useState('')
  const [loadingStats, setLoadingStats] = useState(false)

  // Group Stats by Season for clean UI display
  const groupedStats = useMemo(() => {
    const groups: Record<string, any[]> = {}
    stats.forEach(s => {
      if (!groups[s.season]) groups[s.season] = []
      groups[s.season].push(s)
    })
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]))
  }, [stats])

  // ==========================================
  // ACHIEVEMENTS LOGIC
  // ==========================================
  async function handleAddAchievement(e: React.FormEvent) {
    e.preventDefault()
    setLoadingAch(true)

    const { data, error } = await supabase.from('achievements').insert({
      user_id: userId,
      title,
      organization,
      date_achieved: dateAchieved,
      type
    }).select().single()

    if (!error && data) {
      const newArr = [data, ...achievements].sort((a, b) => new Date(b.date_achieved).getTime() - new Date(a.date_achieved).getTime())
      setAchievements(newArr)
      setTitle(''); setOrganization(''); setDateAchieved(''); setType('award');
      router.refresh()
    }
    setLoadingAch(false)
  }

  async function handleDeleteAchievement(id: string) {
    if (!window.confirm('Delete this achievement?')) return
    await supabase.from('achievements').delete().eq('id', id)
    setAchievements(achievements.filter((a) => a.id !== id))
    router.refresh()
  }

  // ==========================================
  // STATS LOGIC
  // ==========================================
  async function handleAddStat(e: React.FormEvent) {
    e.preventDefault()
    setLoadingStats(true)

    const { data, error } = await supabase.from('player_stats').insert({
      user_id: userId,
      season,
      stat_name: statName,
      stat_value: statValue
    }).select().single()

    if (!error && data) {
      setStats([data, ...stats])
      setStatName('')
      setStatValue('')
      document.getElementById('statNameInput')?.focus()
      router.refresh()
    }
    setLoadingStats(false)
  }

  async function handleDeleteStat(id: string) {
    if (!window.confirm('Delete this stat?')) return
    await supabase.from('player_stats').delete().eq('id', id)
    setStats(stats.filter((s) => s.id !== id))
    router.refresh()
  }

  function handleSelectSeason(selectedSeason: string) {
    setSeason(selectedSeason)
    document.getElementById('statNameInput')?.focus()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Helper function to safely format dates and avoid Next.js Hydration errors
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      timeZone: 'UTC', // Forces server and client to use same timezone
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  return (
    <div className="flex flex-col gap-8 mb-8">
      
      {/* ========================================== */}
      {/* CAREER TIMELINE SECTION                    */}
      {/* ========================================== */}
      <div className="bg-white border border-slate-100 rounded-2xl p-6 md:p-8 shadow-sm">
        <h2 className="section-title mb-6 text-xl font-black uppercase text-slate-800">Manage Career Timeline</h2>
        
        <form onSubmit={handleAddAchievement} className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8 border-b-2 border-slate-100 pb-8">
          <input required placeholder="Title (e.g. State Champion, Signed Pro)" value={title} onChange={(e) => setTitle(e.target.value)} className="input-field border border-slate-300 rounded-lg p-3" />
          <input placeholder="Organization / Team (e.g. Manchester City)" value={organization} onChange={(e) => setOrganization(e.target.value)} className="input-field border border-slate-300 rounded-lg p-3" />
          <input required type="date" value={dateAchieved} onChange={(e) => setDateAchieved(e.target.value)} className="input-field border border-slate-300 rounded-lg p-3" />
          <div className="flex gap-4">
            <select value={type} onChange={(e) => setType(e.target.value)} className="input-field flex-1 border border-slate-300 rounded-lg p-3 bg-white">
              <option value="award">Award / Trophy</option>
              <option value="team_joined">Joined Team</option>
              <option value="championship">Championship</option>
            </select>
            <button type="submit" disabled={loadingAch || !title || !dateAchieved} className="btn-primary bg-blue-600 text-white font-bold rounded-lg py-3 px-8 hover:bg-blue-700 disabled:opacity-50">
              {loadingAch ? '...' : 'Add +'}
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-3">
          {achievements.length === 0 ? (
            <p className="text-slate-500 font-bold uppercase tracking-wider text-sm">No timeline events added yet.</p>
          ) : (
            achievements.map((a) => (
              <div key={a.id} className="flex justify-between items-center bg-slate-50 border-2 border-slate-100 p-4 rounded-xl">
                <div>
                  <p className="font-black text-slate-900 uppercase tracking-wide">{a.title}</p>
                  <p className="text-sm font-bold text-slate-500 uppercase">
                    {/* Fixed date formatting right here */}
                    {formatDate(a.date_achieved)} {a.organization && `• ${a.organization}`}
                  </p>
                </div>
                <button onClick={() => handleDeleteAchievement(a.id)} className="text-red-500 font-bold uppercase text-sm hover:text-red-700">
                  Delete
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ========================================== */}
      {/* PLAYER STATS SECTION                       */}
      {/* ========================================== */}
      <div className="bg-white border border-slate-100 rounded-2xl p-6 md:p-8 shadow-sm">
        <h2 className="section-title mb-6 text-xl font-black uppercase text-slate-800">Manage Player Statistics</h2>
        
        <form onSubmit={handleAddStat} className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 border-b-2 border-slate-100 pb-8">
          <input required placeholder="Season / Year (e.g. 2023-24)" value={season} onChange={(e) => setSeason(e.target.value)} className="input-field border border-slate-300 rounded-lg p-3" />
          <input required id="statNameInput" placeholder="Stat Name (e.g.Matches, Goals, Runs)" value={statName} onChange={(e) => setStatName(e.target.value)} className="input-field border border-slate-300 rounded-lg p-3" />
          <div className="flex gap-4">
            <input required placeholder="Value (e.g. 15)" type="text" value={statValue} onChange={(e) => setStatValue(e.target.value)} className="input-field flex-1 border border-slate-300 rounded-lg p-3" />
            <button type="submit" disabled={loadingStats || !season || !statName || !statValue} className="btn-primary bg-blue-600 text-white font-bold rounded-lg py-3 px-8 hover:bg-blue-700 disabled:opacity-50">
              {loadingStats ? '...' : 'Add +'}
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-6">
          {groupedStats.length === 0 ? (
            <p className="text-slate-500 font-bold uppercase tracking-wider text-sm">No statistics added yet.</p>
          ) : (
            groupedStats.map(([seasonName, seasonStats]) => (
              <div key={seasonName} className="bg-slate-50 border-2 border-slate-100 p-5 rounded-xl">
                
                {/* Season Header */}
                <div className="flex justify-between items-center border-b-2 border-slate-200 pb-3 mb-4">
                  <h3 className="font-black text-slate-900 text-lg uppercase tracking-wider bg-slate-200 px-3 py-1 rounded inline-block">
                    {seasonName}
                  </h3>
                  <button 
                    onClick={() => handleSelectSeason(seasonName)}
                    className="text-blue-600 text-sm font-bold uppercase hover:underline"
                  >
                    + Add to this season
                  </button>
                </div>

                {/* Grid of Stats for this specific season */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {seasonStats.map((s) => (
                    <div key={s.id} className="bg-white border border-slate-200 p-3 rounded-lg flex justify-between items-center shadow-sm">
                      <div>
                        <span className="text-slate-400 text-xs font-bold uppercase block tracking-wider">{s.stat_name}</span>
                        <span className="font-black text-slate-800 text-lg">{s.stat_value}</span>
                      </div>
                      <button 
                        onClick={() => handleDeleteStat(s.id)} 
                        className="text-red-400 hover:text-red-600 text-sm font-bold bg-red-50 w-8 h-8 rounded-full flex items-center justify-center transition-colors"
                        title="Delete Stat"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                
              </div>
            ))
          )}
        </div>
      </div>

    </div>
  )
}