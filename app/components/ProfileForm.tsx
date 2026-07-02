'use client'

import { useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'

export default function ProfileForm({ profile }: { profile: any }) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const router = useRouter()
  const supabase = createClient()

  const isCoach = profile?.role_type === 'coach'
  const isAcademy = profile?.role_type === 'academy'
  const isSponsor = profile?.role_type === 'sponsor'
  const isOrg = isAcademy || isSponsor

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setMessage('')

    const formData = new FormData(e.currentTarget)
    
    const updates = {
      id: profile.id,
      full_name: formData.get('full_name'),
      sport: formData.get('sport'),
      position: formData.get('position') || null,
      height: (isCoach || isOrg) ? null : (formData.get('height') || null),
      weight: (isCoach || isOrg) ? null : (formData.get('weight') || null),
      location: formData.get('location') || null,
      bio: formData.get('bio') || null,
      experience_level: formData.get('experience_level') || (isCoach ? 'Youth/Academy' : 'Amateur'),
      team_name: formData.get('team_name') || null,
      instagram_url: formData.get('instagram_url') || null,
      linkedin_url: formData.get('linkedin_url') || null,
      contact_email: formData.get('contact_email') || null,
      website: formData.get('website') || null,
      updated_at: new Date().toISOString(),
    }

    const { error } = await supabase.from('profiles').upsert(updates)
    
    setLoading(false)
    if (error) {
      setMessage('❌ Error: ' + error.message)
    } else {
      setMessage('✅ Changes saved! Redirecting...')
      router.refresh()
      
      // Redirect back to public profile after 1.5 seconds
      setTimeout(() => {
        router.push(`/profile/${profile.id}`)
      }, 1500)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8 w-full text-black">
      <section>
        <h3 className="text-lg font-bold text-slate-900 mb-4 border-b pb-2">Basic Info</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-bold text-slate-700 ml-1">{isOrg ? 'Organization Name *' : 'Full Name *'}</label>
            <input name="full_name" required defaultValue={profile?.full_name || ''} className="input-field" />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-bold text-slate-700 ml-1">Location</label>
            <input name="location" defaultValue={profile?.location || ''} placeholder="City, Country" className="input-field" />
          </div>
        </div>

        {isOrg && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-bold text-slate-700 ml-1">Contact Email</label>
              <input name="contact_email" type="email" defaultValue={profile?.contact_email || ''} placeholder="hello@organization.com" className="input-field" />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-bold text-slate-700 ml-1">Website</label>
              <input name="website" type="url" defaultValue={profile?.website || ''} placeholder="https://..." className="input-field" />
            </div>
          </div>
        )}
      </section>

      <section>
        <h3 className="text-lg font-bold text-slate-900 mb-4 border-b pb-2">
          {isAcademy ? 'Academy Details' : isSponsor ? 'Sponsor Details' : isCoach ? 'Coaching Details' : 'Sports Stats'}
        </h3>
        <div className={`grid grid-cols-1 md:grid-cols-2 ${!isCoach && !isOrg && 'lg:grid-cols-4'} gap-4`}>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-bold text-slate-700 ml-1">{isSponsor ? 'Sports Interested In *' : 'Sport *'}</label>
            <input name="sport" required defaultValue={profile?.sport || ''} placeholder="e.g. Football" className="input-field" />
          </div>
          
          {!isOrg && (
            <div className="flex flex-col gap-2">
              <label className="text-sm font-bold text-slate-700 ml-1">
                {isCoach ? 'Coaching Role' : 'Position'}
              </label>
              <input name="position" defaultValue={profile?.position || ''} placeholder={isCoach ? "e.g. Head Coach" : "e.g. Striker"} className="input-field" />
            </div>
          )}

          {/* Only show Height & Weight for Athletes */}
          {!isCoach && !isOrg && (
            <>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Height</label>
                <input name="height" defaultValue={profile?.height || ''} placeholder="185cm" className="input-field" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Weight</label>
                <input name="weight" defaultValue={profile?.weight || ''} placeholder="75kg" className="input-field" />
              </div>
            </>
          )}
        </div>
      </section>

      {!isOrg && (
        <section>
          <h3 className="text-lg font-bold text-slate-900 mb-4 border-b pb-2">Career</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-bold text-slate-700 ml-1">Level</label>
              <select name="experience_level" defaultValue={profile?.experience_level || (isCoach ? 'Youth/Academy' : 'Amateur')} className="input-field">
                {isCoach ? (
                  <>
                    <option value="Youth/Academy">Youth / Academy</option>
                    <option value="High School/College">High School / College</option>
                    <option value="Amateur/Semi-Pro">Amateur / Semi-Pro</option>
                    <option value="Professional">Professional</option>
                  </>
                ) : (
                  <>
                    <option value="Amateur">Amateur</option>
                    <option value="Semi-Pro">Semi-Pro</option>
                    <option value="Professional">Professional</option>
                  </>
                )}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-bold text-slate-700 ml-1">
                {isCoach ? 'Current Club / Organization' : 'Team / Academy'}
              </label>
              <input name="team_name" defaultValue={profile?.team_name || ''} className="input-field" />
            </div>
          </div>
        </section>
      )}

      <section>
        <h3 className="text-lg font-bold text-slate-900 mb-4 border-b pb-2">Socials</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-bold text-slate-700 ml-1">Instagram URL</label>
            <input name="instagram_url" defaultValue={profile?.instagram_url || ''} placeholder="https://..." className="input-field" />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-bold text-slate-700 ml-1">LinkedIn URL</label>
            <input name="linkedin_url" defaultValue={profile?.linkedin_url || ''} placeholder="https://..." className="input-field" />
          </div>
        </div>
      </section>

      <section>
        <h3 className="text-lg font-bold text-slate-900 mb-4 border-b pb-2">{isOrg ? 'Description' : 'About Me'}</h3>
        <textarea name="bio" defaultValue={profile?.bio || ''} rows={4} className="input-field py-3" placeholder={isOrg ? "Describe your organization..." : isCoach ? "Tell us about your coaching philosophy..." : "Tell us about your playing style..."} />
      </section>

      <div className="flex items-center gap-6">
        <button type="submit" disabled={loading} className="btn-primary min-w-[200px] py-4">
          {loading ? 'Saving...' : 'Save Profile'}
        </button>
        {message && <p className="text-sm font-bold text-green-600">{message}</p>}
      </div>
    </form>
  )
}