import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/auth/viewer'
import { safeNextPath } from '@/lib/redirect'
import { LogInForm } from '@/features/auth/components'
import { AuthHeading } from '@/features/auth/heading'

export const metadata: Metadata = { title: 'Log in' }

export default async function LogInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const { next, error } = await searchParams
  const nextPath = safeNextPath(next, '/')
  if (await getViewer()) redirect(nextPath)

  return (
    <>
      <AuthHeading title="Welcome back" subtitle="Log in to The Scout." />
      {error === 'link' && (
        <p role="alert" className="mb-5 rounded-xl bg-live/10 px-4 py-3 text-sm font-semibold text-live">
          That link is invalid or has expired. Log in, or request a new link.
        </p>
      )}
      <LogInForm next={nextPath === '/' ? undefined : nextPath} />
    </>
  )
}
