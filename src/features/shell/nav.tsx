'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, LogIn, UserRound } from 'lucide-react'
import { cx } from '@/ui/cx'

type Item = { href: string; label: string; icon: typeof Home; mobileOnly?: boolean }

function itemsFor(signedIn: boolean): Item[] {
  // Feature areas (matches, teams, feed…) are added here as their phases ship.
  return signedIn
    ? [
        { href: '/', label: 'Home', icon: Home },
        { href: '/account', label: 'Account', icon: UserRound },
      ]
    : [
        { href: '/', label: 'Home', icon: Home },
        // Desktop shows Log in / Join in the header instead, so this is mobile-only.
        { href: '/log-in', label: 'Log in', icon: LogIn, mobileOnly: true },
      ]
}

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

export function DesktopNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {itemsFor(signedIn)
        .filter((item) => !item.mobileOnly)
        .map((item) => {
          const active = isActive(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'rounded-full px-4 py-2 text-sm font-semibold transition-colors',
                active ? 'bg-ink text-white' : 'text-ink/65 hover:bg-ink/5 hover:text-ink',
              )}
            >
              {item.label}
            </Link>
          )
        })}
    </nav>
  )
}

export function MobileTabBar({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname()
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto flex max-w-md justify-around px-2">
        {itemsFor(signedIn).map((item) => {
          const active = isActive(pathname, item.href)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold uppercase tracking-wider',
                active ? 'text-ink' : 'text-ink/65',
              )}
            >
              <span className={cx('grid h-7 w-12 place-items-center rounded-full', active && 'bg-volt')}>
                <Icon className="size-[18px]" strokeWidth={active ? 2.5 : 2} aria-hidden />
              </span>
              {item.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
