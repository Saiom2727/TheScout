'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { ActionForm, Field, FormAlert, SubmitButton } from '@/ui/form'
import { sendLoginCode, verifyLoginCode } from './actions'

/** Two steps on one screen: email → 6-digit code. Works inside the installed iOS app. */
export function CodeLoginForm({ next }: { next?: string }) {
  const [sent, sendAction] = useActionState(sendLoginCode, null)
  const [verified, verifyAction] = useActionState(verifyLoginCode, null)
  const email = sent?.ok ? sent.data.email : ''
  const codeSent = sent?.ok === true

  if (!codeSent) {
    const errors = sent && !sent.ok ? sent.fieldErrors : undefined
    return (
      <ActionForm action={sendAction} className="flex flex-col gap-5" noValidate>
        <Field label="Email" name="email" type="email" autoComplete="email" required errors={errors?.email} />
        <FormAlert state={sent} />
        <SubmitButton pendingText="Sending…">Send code</SubmitButton>
        <p className="text-center text-sm text-ink/65">
          <Link href="/log-in" className="font-semibold text-ink underline underline-offset-4">
            Use password instead
          </Link>
        </p>
      </ActionForm>
    )
  }

  const errors = verified && !verified.ok ? verified.fieldErrors : undefined
  return (
    <div className="flex flex-col gap-5">
      <ActionForm action={verifyAction} className="flex flex-col gap-5" noValidate>
        <p role="status" className="rounded-xl bg-volt/50 px-4 py-3 text-sm font-semibold">
          We emailed a 6-digit code to {email}.
        </p>
        <input type="hidden" name="email" value={email} />
        {next && <input type="hidden" name="next" value={next} />}
        <Field
          label="Code"
          name="token"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          className="text-center text-2xl font-bold tracking-[0.5em]"
          errors={errors?.token}
        />
        {verified && !verified.ok && !errors && <FormAlert state={verified} />}
        <SubmitButton pendingText="Checking…">Sign in</SubmitButton>
      </ActionForm>
      <ActionForm action={sendAction}>
        <input type="hidden" name="email" value={email} />
        <button
          type="submit"
          className="w-full text-center text-sm font-semibold text-ink/65 underline underline-offset-4"
        >
          Send a new code
        </button>
      </ActionForm>
    </div>
  )
}
