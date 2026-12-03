import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { flags } from '@/lib/flags'
import { getViewer } from '@/lib/auth/viewer'
import { safeNextPath } from '@/lib/redirect'
import { CodeLoginForm } from '@/features/auth/code-login'
import { AuthHeading } from '@/features/auth/heading'

export const metadata: Metadata = { title: 'Sign in with a code' }

export default async function CodeLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!flags.codeLogin) notFound()
  const { next } = await searchParams
  const nextPath = safeNextPath(next, '/')
  if (await getViewer()) redirect(nextPath)
  return (
    <>
      <AuthHeading
        title="Sign in"
        subtitle="We’ll email you a 6-digit code. New here? This creates your account."
      />
      <CodeLoginForm next={nextPath === '/' ? undefined : nextPath} />
    </>
  )
}
