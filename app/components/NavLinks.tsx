'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, MessageCircle, Search, Shield, Trophy, User } from 'lucide-react'

type NavItem = { href: string; label: string; short?: string; icon: typeof Home; match: (p: string) => boolean }

function items(userId: string | null): NavItem[] {
  const list: NavItem[] = [
    { href: '/', label: 'Feed', icon: Home, match: (p) => p === '/' },
    { href: '/tournaments', label: 'Tournaments', short: 'Cups', icon: Trophy, match: (p) => p.startsWith('/tournaments') || p.startsWith('/matches') },
    { href: '/teams', label: 'Teams', icon: Shield, match: (p) => p.startsWith('/teams') },
    { href: '/discover', label: 'Discover', icon: Search, match: (p) => p.startsWith('/discover') },
  ]
  if (userId) {
    list.push(
      { href: '/inbox', label: 'Messages', short: 'Inbox', icon: MessageCircle, match: (p) => p.startsWith('/inbox') },
      { href: `/profile/${userId}`, label: 'Me', icon: User, match: (p) => p === `/profile/${userId}` },
    )
  }
  return list
}

export function DesktopNavLinks({ userId }: { userId: string | null }) {
  const pathname = usePathname()
  return (
    <div className="hidden items-center gap-1 md:flex">
      {items(userId).map((item) => {
        const active = item.match(pathname)
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              active ? 'bg-ink text-white' : 'text-ink/60 hover:bg-ink/5 hover:text-ink'
            }`}
          >
            {item.label}
          </Link>
        )
      })}
    </div>
  )
}

export function MobileTabBar({ userId }: { userId: string | null }) {
  const pathname = usePathname()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-ink/10 bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <div className="mx-auto flex max-w-md justify-around px-2">
        {items(userId).map((item) => {
          const active = item.match(pathname)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[10px] font-bold uppercase tracking-wider ${
                active ? 'text-ink' : 'text-ink/40'
              }`}
            >
              <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? 'bg-volt' : ''}`}>
                <Icon className="size-[18px]" strokeWidth={active ? 2.5 : 2} />
              </span>
              {item.short ?? item.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
