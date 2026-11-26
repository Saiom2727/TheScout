import type { Metadata } from 'next'
import Link from 'next/link'
import { ForgotPasswordForm } from '@/features/auth/components'
import { AuthHeading } from '@/features/auth/heading'

export const metadata: Metadata = { title: 'Reset password' }

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Forgot password" subtitle="We’ll email you a link to choose a new one." />
      <ForgotPasswordForm />
      <p className="mt-6 text-center text-sm text-ink/65">
        <Link href="/log-in" className="font-semibold text-ink underline underline-offset-4">
          Back to log in
        </Link>
      </p>
    </>
  )
}
