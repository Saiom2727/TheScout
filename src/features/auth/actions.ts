'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { env } from '@/lib/env'
import { reportError } from '@/lib/errors'
import { safeNextPath } from '@/lib/redirect'
import { fail, ok, type ActionResult } from '@/lib/result'
import { createClient } from '@/lib/supabase/server'
import { authErrorMessage, GENERIC_AUTH_ERROR } from './errors'
import {
  emailSchema,
  forgotPasswordSchema,
  formFields,
  logInSchema,
  resetPasswordSchema,
  signUpSchema,
} from './schemas'

type State = ActionResult | null

function invalid(error: z.ZodError): ActionResult<never> {
  return fail('Check the highlighted fields.', z.flattenError(error).fieldErrors)
}

function confirmUrl(next: string) {
  return `${env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=${encodeURIComponent(next)}`
}

export async function signUp(_: State, formData: FormData): Promise<State> {
  const parsed = signUpSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)

  // New accounts go through profile setup, then on to where they were headed (e.g. an invite link).
  const next = safeNextPath(parsed.data.next, '/')
  const after = next === '/' ? '/' : `/onboarding?next=${encodeURIComponent(next)}`
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { emailRedirectTo: confirmUrl(after) },
  })

  if (error) {
    const known = authErrorMessage(error.code)
    if (!known) reportError(error, { where: 'auth.signUp', code: error.code ?? 'none' })
    return fail(known ?? GENERIC_AUTH_ERROR)
  }

  // Email confirmation off (shared demo project, local stack): signed in now.
  if (data.session) {
    revalidatePath('/', 'layout')
    redirect(after)
  }
  // Email confirmation on: Supabase returns no session (and, by design, the
  // same response whether or not the address was already registered).
  return ok(undefined, 'Check your email for a link to confirm your account.')
}

export async function logIn(_: State, formData: FormData): Promise<State> {
  const parsed = logInSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  })

  if (error) {
    const known = authErrorMessage(error.code)
    if (!known) reportError(error, { where: 'auth.logIn', code: error.code ?? 'none' })
    return fail(known ?? GENERIC_AUTH_ERROR)
  }

  revalidatePath('/', 'layout')
  redirect(safeNextPath(parsed.data.next, '/'))
}

/**
 * Start "Continue with Google". Returns the Google sign-in address; the button sends the browser there.
 * Google returns through Supabase to /auth/confirm, which signs the person in. A first-time person
 * goes through profile setup (onboarding passes existing people straight on to `next`).
 */
export async function signInWithGoogle(next?: string): Promise<ActionResult<{ url: string }>> {
  const nextPath = safeNextPath(next, '/')
  const after = `/onboarding?next=${encodeURIComponent(nextPath)}`
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: confirmUrl(after), queryParams: { prompt: 'select_account' } },
  })
  if (error || !data.url) {
    if (error) reportError(error, { where: 'auth.signInWithGoogle', code: error.code ?? 'none' })
    return fail('Couldn’t start Google sign-in. Try again, or use your email.')
  }
  return ok({ url: data.url })
}

export async function logOut(): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.auth.signOut()
  if (error) reportError(error, { where: 'auth.logOut', code: error.code ?? 'none' })
  revalidatePath('/', 'layout')
  redirect('/')
}

export async function requestPasswordReset(_: State, formData: FormData): Promise<State> {
  const parsed = forgotPasswordSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: confirmUrl('/reset-password'),
  })

  if (error && error.code?.startsWith('over_'))
    return fail(authErrorMessage(error.code) ?? GENERIC_AUTH_ERROR)
  if (error) reportError(error, { where: 'auth.requestPasswordReset', code: error.code ?? 'none' })

  // Same answer whether or not the account exists (no account enumeration).
  return ok(undefined, 'If an account exists for that email, a reset link is on its way.')
}

export async function updatePassword(_: State, formData: FormData): Promise<State> {
  const parsed = resetPasswordSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return fail('Your reset link has expired. Request a new one.')

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) {
    const known = authErrorMessage(error.code)
    if (!known) reportError(error, { where: 'auth.updatePassword', code: error.code ?? 'none' })
    return fail(known ?? GENERIC_AUTH_ERROR)
  }

  revalidatePath('/', 'layout')
  redirect('/settings?password=updated')
}

const codeEmailSchema = z.object({ email: emailSchema, next: z.string().optional() })

/** Step 1 of code sign-in: email a 6-digit code (creates the account if new). */
export async function sendLoginCode(
  _: ActionResult<{ email: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ email: string }> | null> {
  const parsed = codeEmailSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: true },
  })
  if (error) {
    const known = authErrorMessage(error.code)
    if (!known) reportError(error, { where: 'auth.sendLoginCode', code: error.code ?? 'none' })
    return fail(known ?? GENERIC_AUTH_ERROR)
  }
  return ok({ email: parsed.data.email }, 'Code sent. Check your email.')
}

const verifyCodeSchema = z.object({
  email: emailSchema,
  token: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code.'),
  next: z.string().optional(),
})

/** Step 2: verify the code; the session is created in this browser (or installed app). */
export async function verifyLoginCode(_: State, formData: FormData): Promise<State> {
  const parsed = verifyCodeSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: 'email',
  })
  if (error) {
    return fail(
      error.code === 'otp_expired'
        ? 'That code has expired. Send a new one.'
        : 'That code isn’t right. Check it and try again.',
      {
        token: ['Wrong or expired code.'],
      },
    )
  }
  revalidatePath('/', 'layout')
  redirect(safeNextPath(parsed.data.next, '/'))
}
