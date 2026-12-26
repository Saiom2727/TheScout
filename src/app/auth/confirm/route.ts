import { NextResponse, type NextRequest } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { reportError } from '@/lib/errors'
import { safeNextPath } from '@/lib/redirect'
import { createClient } from '@/lib/supabase/server'

const OTP_TYPES: EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']

/**
 * Landing point for links in auth emails (sign-up confirmation, password reset).
 * Supports both the PKCE `code` flow (default email templates) and the
 * `token_hash` flow (custom templates).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const next = safeNextPath(searchParams.get('next'), '/')
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null

  // Google (or another provider) sent the person back with an error, e.g. they cancelled.
  if (searchParams.get('error')) return NextResponse.redirect(new URL('/log-in?error=oauth', origin))

  const supabase = await createClient()

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(next, origin))
    reportError(error, { where: 'auth.confirm.code', code: error.code ?? 'none' })
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    if (!error) return NextResponse.redirect(new URL(next, origin))
    reportError(error, { where: 'auth.confirm.otp', code: error.code ?? 'none' })
  }

  return NextResponse.redirect(new URL('/log-in?error=link', origin))
}
