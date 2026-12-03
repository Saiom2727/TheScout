import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getMe, requireViewer } from '@/lib/auth/viewer'
import { safeNextPath } from '@/lib/redirect'
import { isoDateYearsAgo } from '@/lib/time'
import { createClient } from '@/lib/supabase/server'
import { OnboardingForm } from '@/features/identity/components'

export const metadata: Metadata = { title: 'Set up your profile' }

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const viewer = await requireViewer('/onboarding')
  const { next } = await searchParams
  if (await getMe()) redirect(safeNextPath(next, '/'))
  // Latest date of birth allowed (13+, D-11); the database enforces it too.
  const supabase = await createClient()
  const { data: minAge } = await supabase.rpc('min_signup_age')
  const maxDob = isoDateYearsAgo(minAge ?? 18)
  const suggested =
    (viewer.email ?? '')
      .split('@')[0]
      ?.toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .slice(0, 30) ?? ''
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <p className="font-display text-sm font-bold uppercase tracking-[0.25em] text-ink/65">Welcome</p>
      <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">
        Set up your profile
      </h1>
      <p className="mb-8 mt-3 text-ink/70">This is how teammates, coaches and fans will find you.</p>
      <OnboardingForm
        next={next ? safeNextPath(next) : undefined}
        suggestedHandle={suggested.length >= 3 ? suggested : ''}
        maxDob={maxDob}
      />
    </div>
  )
}
