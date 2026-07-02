'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useTransition } from 'react'

export default function DiscoverFilters() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()

  function handleFilterChange(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString())
    if (value) {
      params.set(key, value)
    } else {
      params.delete(key)
    }
    startTransition(() => {
      router.push(`/discover?${params.toString()}`)
    })
  }

  return (
    <div className="bg-white p-4 rounded-2xl shadow-sm border-2 border-slate-100 mb-8 grid grid-cols-1 md:grid-cols-4 gap-4">
      <input
        type="text"
        placeholder="SEARCH NAMES..."
        defaultValue={searchParams.get('q') || ''}
        onChange={(e) => handleFilterChange('q', e.target.value)}
        className="input-field py-3 uppercase tracking-wide"
      />
      <select 
        defaultValue={searchParams.get('role') || ''} 
        onChange={(e) => handleFilterChange('role', e.target.value)}
        className="input-field py-3 uppercase tracking-wide font-bold text-slate-600"
      >
        <option value="">All Roles</option>
        <option value="athlete">Athletes</option>
        <option value="coach">Coaches</option>
        <option value="academy">Academies</option>
        <option value="sponsor">Sponsors</option>
      </select>
      <input
        type="text"
        placeholder="SPORT (E.G. FOOTBALL)"
        defaultValue={searchParams.get('sport') || ''}
        onChange={(e) => handleFilterChange('sport', e.target.value)}
        className="input-field py-3 uppercase tracking-wide"
      />
      <select 
        defaultValue={searchParams.get('level') || ''} 
        onChange={(e) => handleFilterChange('level', e.target.value)}
        className="input-field py-3 uppercase tracking-wide font-bold text-slate-600"
      >
        <option value="">All Levels</option>
        <option value="Amateur">Amateur</option>
        <option value="Semi-Pro">Semi-Pro</option>
        <option value="Professional">Professional</option>
      </select>
    </div>
  )
}