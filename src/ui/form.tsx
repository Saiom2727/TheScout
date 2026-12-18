'use client'

import { createContext, useContext, useEffect, useId, useRef, useState, useTransition } from 'react'
import { useFormStatus } from 'react-dom'
import { ChevronDown, Loader2 } from 'lucide-react'
import { buttonClasses, type ButtonSize, type ButtonVariant } from './button'
import { cx } from './cx'
import type { FormState } from '@/lib/result'

const PendingContext = createContext(false)

/**
 * <form> for server actions (useActionState dispatchers). Submits inside a
 * transition instead of via the native `action` prop, because React resets
 * uncontrolled fields after every native form action, including ones that
 * return validation errors, which would wipe what the user typed.
 * Forms that should clear after success reset themselves explicitly.
 */
export function ActionForm({
  action,
  children,
  ref,
  ...props
}: Omit<React.FormHTMLAttributes<HTMLFormElement>, 'action' | 'onSubmit'> & {
  action: (formData: FormData) => void
  ref?: React.Ref<HTMLFormElement>
}) {
  const [pending, start] = useTransition()
  return (
    <form
      ref={ref}
      {...props}
      onSubmit={(e) => {
        e.preventDefault()
        const formData = new FormData(e.currentTarget)
        start(() => action(formData))
      }}
    >
      <PendingContext.Provider value={pending}>{children}</PendingContext.Provider>
    </form>
  )
}

const controlClasses = (invalid: boolean, className?: string) =>
  cx(
    'w-full rounded-xl border-2 bg-white px-4 text-base font-medium text-ink outline-none transition-colors',
    'placeholder:text-ink/40 focus:border-ink focus:ring-4 focus:ring-volt/60',
    invalid ? 'border-live' : 'border-ink/10',
    className,
  )

type A11y = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }
type ShellProps = {
  label: string
  errors?: string[]
  hint?: string
  children: (a11y: A11y) => React.ReactNode
}

function FieldShell({ label, errors, hint, children }: ShellProps) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, errors?.length && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-bold uppercase tracking-widest text-ink/65">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': errors?.length ? true : undefined,
        'aria-describedby': describedBy || undefined,
      })}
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

type Common = { label: string; name: string; errors?: string[]; hint?: string }

/** Labelled input with accessible hint and error text. */
export function Field({
  label,
  name,
  errors,
  hint,
  className,
  ...props
}: Common & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} errors={errors} hint={hint}>
      {(a11y) => (
        <input
          name={name}
          className={controlClasses(!!errors?.length, cx('h-12', className))}
          {...a11y}
          {...props}
        />
      )}
    </FieldShell>
  )
}

export function TextAreaField({
  label,
  name,
  errors,
  hint,
  className,
  ...props
}: Common & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} errors={errors} hint={hint}>
      {(a11y) => (
        <textarea
          name={name}
          rows={3}
          className={controlClasses(!!errors?.length, cx('resize-y py-3', className))}
          {...a11y}
          {...props}
        />
      )}
    </FieldShell>
  )
}

/**
 * Native <select> with our own chevron. The browser's arrow is tiny and pinned
 * to the edge on phones, so the field didn't read as tappable; the select still
 * covers the whole box, so tapping anywhere opens the native picker.
 * Style the box via className; `compact` for h-10 controls.
 */
export function Select({
  className,
  compact = false,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { compact?: boolean }) {
  return (
    <div className="relative">
      <select
        className={cx(
          'w-full cursor-pointer appearance-none truncate',
          className,
          compact ? 'pr-10' : 'pr-12',
        )}
        {...props}
      >
        {children}
      </select>
      <span
        aria-hidden
        className={cx(
          'pointer-events-none absolute right-1.5 flex items-center justify-center rounded-lg bg-ink/5 text-ink/70',
          compact ? 'inset-y-1 w-7' : 'inset-y-1.5 w-9',
        )}
      >
        <ChevronDown className={compact ? 'size-4' : 'size-5'} strokeWidth={2.5} />
      </span>
    </div>
  )
}

export function SelectField({
  label,
  name,
  errors,
  hint,
  className,
  children,
  ...props
}: Common & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldShell label={label} errors={errors} hint={hint}>
      {(a11y) => (
        <Select
          name={name}
          className={controlClasses(!!errors?.length, cx('h-12', className))}
          {...a11y}
          {...props}
        >
          {children}
        </Select>
      )}
    </FieldShell>
  )
}

export function SubmitButton({
  children,
  pendingText = 'Working…',
  variant = 'primary',
  size = 'lg',
  className,
  fullWidth = true,
}: {
  children: React.ReactNode
  pendingText?: string
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
  fullWidth?: boolean
}) {
  const { pending: nativePending } = useFormStatus()
  const pending = useContext(PendingContext) || nativePending
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClasses(variant, size, cx(fullWidth && 'w-full', className))}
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

const SWATCHES = [
  '#0c0d10',
  '#b42318',
  '#ea580c',
  '#facc15',
  '#16a34a',
  '#0891b2',
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#ffffff',
]

export function ColorPicker({
  name = 'color',
  label = 'Colour',
  defaultValue = '#0c0d10',
}: {
  name?: string
  label?: string
  defaultValue?: string
}) {
  const [color, setColor] = useState(defaultValue)
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">{label}</legend>
      <input type="hidden" name={name} value={color} />
      <div className="flex flex-wrap items-center gap-2">
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Colour ${c}`}
            aria-pressed={color.toLowerCase() === c}
            onClick={() => setColor(c)}
            className={cx(
              'size-8 rounded-full ring-1 ring-ink/15 transition-transform hover:scale-110',
              color.toLowerCase() === c && 'outline-2 outline-offset-2 outline-ink',
            )}
            style={{ background: c }}
          />
        ))}
        <label
          className="relative grid size-8 cursor-pointer place-items-center rounded-full bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] ring-1 ring-ink/15"
          title="Custom colour"
        >
          <span className="sr-only">Custom colour</span>
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
    </fieldset>
  )
}

/** Sends the browser's IANA timezone so the server can convert datetime-local inputs. */
export function TimezoneField({ name = 'timezone' }: { name?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone
  }, [])
  return <input ref={ref} type="hidden" name={name} defaultValue="UTC" />
}
