'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { cx } from './cx'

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

type Mode = 'datetime' | 'time' | 'day' | 'date' | 'ago'

export function formatTime(iso: string | null, mode: Mode, timeZone?: string, now = Date.now()) {
  if (!iso) return 'TBD'
  if (mode === 'ago') {
    const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
    if (s < 60) return 'now'
    if (s < 3600) return `${Math.floor(s / 60)}m`
    if (s < 86_400) return `${Math.floor(s / 3600)}h`
    if (s < 7 * 86_400) return `${Math.floor(s / 86_400)}d`
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone }).format(
      new Date(iso),
    )
  }
  const opts: Intl.DateTimeFormatOptions =
    mode === 'time'
      ? { hour: '2-digit', minute: '2-digit' }
      : mode === 'day'
        ? { weekday: 'short', day: 'numeric', month: 'short' }
        : mode === 'date'
          ? { day: 'numeric', month: 'short', year: 'numeric' }
          : { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone }).format(new Date(iso))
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
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={ariaLabel}
      className={cx('inline-flex items-center justify-center gap-1.5 disabled:opacity-50', className)}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return
        start(async () => {
          await action()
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
