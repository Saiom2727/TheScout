import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/auth/viewer'
import { SignUpForm } from '@/features/auth/components'
import { AuthHeading } from '@/features/auth/heading'

export const metadata: Metadata = { title: 'Create account' }

export default async function SignUpPage() {
  if (await getViewer()) redirect('/')
  return (
    <>
      <AuthHeading title="Join The Scout" subtitle="Your football identity, teams and stats in one place." />
      <SignUpForm />
    </>
  )
}
