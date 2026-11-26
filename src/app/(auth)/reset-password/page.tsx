import type { Metadata } from 'next'
import { requireViewer } from '@/lib/auth/viewer'
import { ResetPasswordForm } from '@/features/auth/components'
import { AuthHeading } from '@/features/auth/heading'

export const metadata: Metadata = { title: 'Choose a new password' }

// Reached from the password-reset email (via /auth/confirm, which signs the
// user in) or from the account page.
export default async function ResetPasswordPage() {
  await requireViewer('/reset-password')
  return (
    <>
      <AuthHeading title="New password" subtitle="Choose a new password for your account." />
      <ResetPasswordForm />
    </>
  )
}
