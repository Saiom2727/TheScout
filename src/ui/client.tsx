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

/** Pill tabs; the longest matching href is active. */
export function TabNav({ tabs, dark = false }: { tabs: { href: string; label: string }[]; dark?: boolean }) {
  const pathname = usePathname()
  const active = tabs
    .filter((t) => pathname === t.href || pathname.startsWith(`${t.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href
  return (
    <nav aria-label="Sections" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <div className="flex w-max gap-1.5">
        {tabs.map((t) => {
          const on = t.href === active
          return (
            <Link
              key={t.href}
              href={t.href}
              scroll={false}
              aria-current={on ? 'page' : undefined}
              className={cx(
                'rounded-full px-4 py-2 font-display text-[15px] font-bold uppercase tracking-wide transition-colors',
                dark
                  ? on
                    ? 'bg-volt text-ink'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                  : on
                    ? 'bg-ink text-white'
                    : 'text-ink/65 hover:bg-ink/5 hover:text-ink',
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
