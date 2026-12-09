'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { flags } from '@/lib/flags'
import { ActionForm, Field, FormAlert, SubmitButton } from '@/ui/form'
import { logIn, requestPasswordReset, signUp, updatePassword } from './actions'

export function SignUpForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signUp, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  if (state?.ok) return <FormAlert state={state} />
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <Field label="Email" name="email" type="email" autoComplete="email" required errors={errors?.email} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        errors={errors?.password}
      />
      <FormAlert state={state} />
      <SubmitButton pendingText="Creating account…">Create account</SubmitButton>
      <p className="text-center text-sm text-ink/65">
        Already on The Scout?{' '}
        <Link
          href={next ? `/log-in?next=${encodeURIComponent(next)}` : '/log-in'}
          className="font-semibold text-ink underline underline-offset-4"
        >
          Log in
        </Link>
      </p>
    </ActionForm>
  )
}

export function LogInForm({ next }: { next?: string }) {
  const [state, action] = useActionState(logIn, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <Field label="Email" name="email" type="email" autoComplete="email" required errors={errors?.email} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        errors={errors?.password}
      />
      <div className="-mt-2 text-right">
        {flags.codeLogin && (
          <Link href="/log-in/code" className="mr-4 text-sm font-semibold text-ink/65 hover:text-ink">
            Email me a code
          </Link>
        )}
        <Link href="/forgot-password" className="text-sm font-semibold text-ink/65 hover:text-ink">
          Forgot password?
        </Link>
      </div>
      <FormAlert state={state} />
      <SubmitButton pendingText="Logging in…">Log in</SubmitButton>
      <p className="text-center text-sm text-ink/65">
        New here?{' '}
        <Link
          href={next ? `/sign-up?next=${encodeURIComponent(next)}` : '/sign-up'}
          className="font-semibold text-ink underline underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </ActionForm>
  )
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  if (state?.ok) return <FormAlert state={state} />
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <Field label="Email" name="email" type="email" autoComplete="email" required errors={errors?.email} />
      <FormAlert state={state} />
      <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
    </ActionForm>
  )
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(updatePassword, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        errors={errors?.password}
      />
      <Field
        label="Repeat new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        errors={errors?.confirm}
      />
      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">Save new password</SubmitButton>
    </ActionForm>
  )
}
