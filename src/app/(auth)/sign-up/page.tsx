import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/auth/viewer'
import { safeNextPath } from '@/lib/redirect'
import { SignUpForm } from '@/features/auth/components'
import { GoogleSignIn } from '@/features/auth/google-button'
import { flags } from '@/lib/flags'
import { AuthHeading } from '@/features/auth/heading'

export const metadata: Metadata = { title: 'Create account' }

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const nextPath = safeNextPath(next, '/')
  if (await getViewer()) redirect(nextPath)
  return (
    <>
      <AuthHeading title="Join The Scout" subtitle="Your football identity, teams and stats in one place." />
      {flags.googleLogin && <GoogleSignIn next={nextPath === '/' ? undefined : nextPath} />}
      <SignUpForm next={nextPath === '/' ? undefined : nextPath} />
    </>
  )
}
