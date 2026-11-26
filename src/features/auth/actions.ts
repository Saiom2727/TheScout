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
import { forgotPasswordSchema, formFields, logInSchema, resetPasswordSchema, signUpSchema } from './schemas'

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

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { emailRedirectTo: confirmUrl('/') },
  })

  if (error) {
    const known = authErrorMessage(error.code)
    if (!known) reportError(error, { where: 'auth.signUp', code: error.code ?? 'none' })
    return fail(known ?? GENERIC_AUTH_ERROR)
  }

  // Email confirmation off (shared demo project, local stack): signed in now.
  if (data.session) {
    revalidatePath('/', 'layout')
    redirect('/')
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
  redirect('/account?password=updated')
}
