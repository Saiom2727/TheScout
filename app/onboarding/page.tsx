'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'

export default function Onboarding() {
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    // Quick check to ensure user is logged in
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) router.push('/login')
    })
  }, [router, supabase.auth])

  async function handleOnboarding(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setErrorMsg('')

    const formData = new FormData(e.currentTarget)
    const role = formData.get('role') as string
    const name = formData.get('full_name') as string

    const { data: { user } } = await supabase.auth.getUser()

    if (user) {
      const { error } = await supabase.from('profiles').upsert({ 
          id: user.id, 
          role_type: role,
          full_name: name,
          onboarding_completed: true 
      })

      if (error) {
        console.error("Database Error:", error)
        setErrorMsg(error.message)
        setLoading(false)
      } else {
        router.push('/')
      }
    }
  }

  return (
    <div className="min-h-[calc(100vh-64px)] bg-slate-50 flex flex-col items-center justify-center p-6 text-black">
      <form onSubmit={handleOnboarding} className="max-w-xl w-full">
        <h1 className="text-4xl font-black text-slate-900 mb-2 text-center">Welcome</h1>
        <p className="text-slate-500 mb-8 text-center font-medium">Let's set up your profile.</p>

        <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100 mb-8">
          <div className="mb-8">
            <label className="text-sm font-bold text-slate-700 ml-1">Name or Organization Name</label>
            <input 
              name="full_name" 
              required 
              placeholder="e.g. John Doe or Apex Academy" 
              className="input-field mt-2" 
            />
          </div>

          <p className="text-sm font-bold text-slate-700 ml-1 mb-3">Select Your Role</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <label className="relative cursor-pointer">
              {/* Added defaultChecked to prevent silent HTML5 validation blocks */}
              <input type="radio" name="role" value="athlete" required defaultChecked className="peer sr-only" />
              <div className="p-4 border-2 border-slate-100 rounded-2xl text-center transition-all peer-checked:border-blue-600 peer-checked:bg-blue-50 hover:bg-slate-50 h-full">
                <span className="text-2xl block mb-2">🏃‍♂️</span>
                <span className="font-bold text-slate-700 text-sm">Athlete</span>
              </div>
            </label>

            <label className="relative cursor-pointer">
              <input type="radio" name="role" value="coach" required className="peer sr-only" />
              <div className="p-4 border-2 border-slate-100 rounded-2xl text-center transition-all peer-checked:border-slate-800 peer-checked:bg-slate-100 hover:bg-slate-50 h-full">
                <span className="text-2xl block mb-2">📋</span>
                <span className="font-bold text-slate-700 text-sm">Coach / Staff</span>
              </div>
            </label>

            <label className="relative cursor-pointer">
              <input type="radio" name="role" value="academy" required className="peer sr-only" />
              <div className="p-4 border-2 border-slate-100 rounded-2xl text-center transition-all peer-checked:border-emerald-600 peer-checked:bg-emerald-50 hover:bg-slate-50 h-full">
                <span className="text-2xl block mb-2">🏛️</span>
                <span className="font-bold text-slate-700 text-sm">Academy</span>
              </div>
            </label>

            <label className="relative cursor-pointer">
              <input type="radio" name="role" value="sponsor" required className="peer sr-only" />
              <div className="p-4 border-2 border-slate-100 rounded-2xl text-center transition-all peer-checked:border-amber-500 peer-checked:bg-amber-50 hover:bg-slate-50 h-full">
                <span className="text-2xl block mb-2">🤝</span>
                <span className="font-bold text-slate-700 text-sm">Sponsor</span>
              </div>
            </label>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-600 font-bold text-sm rounded-xl text-center">
            Error: {errorMsg}
          </div>
        )}

        <button type="submit" disabled={loading} className="btn-primary w-full py-4 text-lg disabled:opacity-50">
          {loading ? 'Saving Profile...' : 'Complete Setup'}
        </button>
      </form>
    </div>
  )
}