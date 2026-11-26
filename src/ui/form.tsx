'use client'

import { useId } from 'react'
import { useFormStatus } from 'react-dom'
import { Loader2 } from 'lucide-react'
import { buttonClasses, type ButtonSize, type ButtonVariant } from './button'
import { cx } from './cx'
import type { FormState } from '@/lib/result'

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string
  name: string
  errors?: string[]
  hint?: string
}

/** Labelled input with accessible hint and error text. */
export function Field({ label, name, errors, hint, className, ...props }: FieldProps) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, errors?.length && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-bold uppercase tracking-widest text-ink/65">
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cx(
          'h-12 w-full rounded-xl border-2 bg-white px-4 text-base font-medium text-ink outline-none transition-colors',
          'placeholder:text-ink/30 focus:border-ink focus:ring-4 focus:ring-volt/60',
          errors?.length ? 'border-live' : 'border-ink/10',
          className,
        )}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-ink/65">
          {hint}
        </p>
      )}
      {errors?.length ? (
        <p id={`${id}-error`} className="text-xs font-semibold text-live">
          {errors[0]}
        </p>
      ) : null}
    </div>
  )
}

export function SubmitButton({
  children,
  pendingText = 'Working…',
  variant = 'primary',
  size = 'lg',
  className,
}: {
  children: React.ReactNode
  pendingText?: string
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
}) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClasses(variant, size, cx('w-full', className))}
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {pending ? pendingText : children}
    </button>
  )
}

/** Form-level success or error message from an ActionResult. */
export function FormAlert({ state }: { state: FormState<unknown> }) {
  if (!state) return null
  if (!state.ok) {
    return (
      <p role="alert" className="rounded-xl bg-live/10 px-4 py-3 text-sm font-semibold text-live">
        {state.error}
      </p>
    )
  }
  if (state.message) {
    return (
      <p role="status" className="rounded-xl bg-volt/50 px-4 py-3 text-sm font-semibold text-ink">
        {state.message}
      </p>
    )
  }
  return null
}
