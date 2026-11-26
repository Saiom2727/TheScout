'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function TabNav({ tabs, dark = false }: { tabs: { href: string; label: string }[]; dark?: boolean }) {
  const pathname = usePathname()
  // longest matching href wins so "/x" isn't active on "/x/table"
  const active = tabs
    .filter((t) => pathname === t.href || pathname.startsWith(t.href + '/'))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href

  return (
    <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <div className="flex w-max gap-1.5">
        {tabs.map((t) => {
          const on = t.href === active
          return (
            <Link
              key={t.href}
              href={t.href}
              scroll={false}
              className={`rounded-full px-4 py-2 font-display text-[15px] font-bold uppercase tracking-wide transition-colors ${
                dark
                  ? on ? 'bg-volt text-ink' : 'text-white/60 hover:bg-white/10 hover:text-white'
                  : on ? 'bg-ink text-white' : 'text-ink/50 hover:bg-ink/5 hover:text-ink'
              }`}
            >
              {t.label}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
