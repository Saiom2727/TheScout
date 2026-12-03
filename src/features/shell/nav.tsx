'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, LogIn, MessageCircle, Search, Shield, Trophy } from 'lucide-react'
import { flags } from '@/lib/flags'
import { cx } from '@/ui/cx'

type Item = {
  href: string
  label: string
  short?: string
  icon: typeof Home
  badge?: number
  desktop?: boolean
}

function itemsFor(signedIn: boolean, unread: number): Item[] {
  const common: Item[] = [
    { href: '/', label: signedIn && flags.social ? 'Feed' : 'Home', icon: Home },
    { href: '/tournaments', label: 'Tournaments', short: 'Cups', icon: Trophy },
    { href: '/teams', label: 'Teams', icon: Shield },
    { href: '/discover', label: 'Discover', icon: Search },
  ]
  if (signedIn && !flags.social) return common
  return signedIn
    ? [
        ...common,
        { href: '/messages', label: 'Messages', short: 'Inbox', icon: MessageCircle, badge: unread },
      ]
    : [...common, { href: '/log-in', label: 'Log in', icon: LogIn, desktop: false }]
}

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/'
  if (href === '/tournaments') return pathname.startsWith('/tournaments') || pathname.startsWith('/matches')
  return pathname === href || pathname.startsWith(`${href}/`)
}

function Badge({ n }: { n?: number }) {
  if (!n) return null
  return (
    <span
      className="ml-1 inline-grid min-w-5 place-items-center rounded-full bg-volt px-1 text-[11px] font-bold leading-5 text-ink"
      aria-label={`${n} unread`}
    >
      {n > 99 ? '99+' : n}
    </span>
  )
}

export function DesktopNav({ signedIn, unread = 0 }: { signedIn: boolean; unread?: number }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {itemsFor(signedIn, unread)
        .filter((i) => i.desktop !== false)
        .map((item) => {
          const active = isActive(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'inline-flex items-center rounded-full px-4 py-2 text-sm font-semibold transition-colors',
                active ? 'bg-ink text-white' : 'text-ink/65 hover:bg-ink/5 hover:text-ink',
              )}
            >
              {item.label}
              <Badge n={item.badge} />
            </Link>
          )
        })}
    </nav>
  )
}

export function MobileTabBar({ signedIn, unread = 0 }: { signedIn: boolean; unread?: number }) {
  const pathname = usePathname()
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto flex max-w-lg justify-around px-1">
        {itemsFor(signedIn, unread).map((item) => {
          const active = isActive(pathname, item.href)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[10px] font-bold uppercase tracking-wider',
                active ? 'text-ink' : 'text-ink/65',
              )}
            >
              <span className={cx('grid h-7 w-11 place-items-center rounded-full', active && 'bg-volt')}>
                <Icon className="size-[18px]" strokeWidth={active ? 2.5 : 2} aria-hidden />
              </span>
              {item.short ?? item.label}
              {item.badge ? (
                <span
                  className="absolute right-2 top-1.5 grid min-w-4 place-items-center rounded-full bg-live px-1 text-[9px] leading-4 text-white"
                  aria-label={`${item.badge} unread`}
                >
                  {item.badge}
                </span>
              ) : null}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
