'use client'

import { formatTime, type Mode } from '@/lib/format-time'
export { formatTime }

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { cx } from './cx'
import { confirmDialog } from './confirm'

/** Timestamp in the viewer's timezone (the server renders UTC until hydrated). */
export function LocalTime({
  iso,
  mode = 'datetime',
  timeZone,
}: {
  iso: string | null
  mode?: Mode
  timeZone?: string
}) {
  const [text, setText] = useState(() => formatTime(iso, mode, timeZone ?? 'UTC'))
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the viewer's timezone is only known in the browser
    setText(formatTime(iso, mode, timeZone))
  }, [iso, mode, timeZone])
  return (
    <time dateTime={iso ?? undefined} suppressHydrationWarning>
      {text}
    </time>
  )
}

/** Button that runs a server action, optionally after a confirm() prompt. */
export function ActionButton({
  action,
  confirm,
  children,
  className,
  pendingLabel,
  ariaLabel,
}: {
  action: () => Promise<unknown>
  confirm?: string
  children: React.ReactNode
  className?: string
  pendingLabel?: string
  ariaLabel?: string
}) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const button = (
    <button
      type="button"
      disabled={pending}
      aria-label={ariaLabel}
      className={cx('inline-flex items-center justify-center gap-1.5 disabled:opacity-50', className)}
      onClick={async () => {
        if (confirm && !(await confirmDialog(confirm))) return
        start(async () => {
          const r = (await action()) as { ok?: boolean; error?: string } | undefined
          // Server actions return { ok: false, error } instead of throwing: show it.
          setError(r && r.ok === false ? (r.error ?? 'Something went wrong.') : null)
        })
      }}
    >
      {pending ? (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  )
  if (!error) return button
  return (
    <>
      {button}
      <span role="alert" className="text-xs font-semibold text-live">
        {error}
      </span>
    </>
  )
}

/** Underlined tabs; the longest matching href is active. */
export function TabNav({ tabs }: { tabs: { href: string; label: string }[] }) {
  const pathname = usePathname()
  const active = tabs
    .filter((t) => pathname === t.href || pathname.startsWith(`${t.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href
  return (
    <nav aria-label="Sections" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <div className="flex w-max min-w-full gap-6 border-b border-ink/15">
        {tabs.map((t) => {
          const on = t.href === active
          return (
            <Link
              key={t.href}
              href={t.href}
              scroll={false}
              aria-current={on ? 'page' : undefined}
              className={cx(
                '-mb-px border-b-[3px] py-2.5 text-base font-bold tracking-tight transition-colors',
                on ? 'border-ink text-ink' : 'border-transparent text-ink/65 hover:text-ink',
              )}
            >
              {t.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
