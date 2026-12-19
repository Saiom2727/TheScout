import Link from 'next/link'
import { Settings } from 'lucide-react'
import { getMe, getViewer } from '@/lib/auth/viewer'
import { flags } from '@/lib/flags'
import { Logo } from '@/ui/brand'
import { ButtonLink } from '@/ui/button'
import { Avatar } from '@/ui/misc'
import { getUnreadTotal } from '@/features/messaging/queries'
import { NotificationBell } from '@/features/notifications/components'
import { getUnreadNotificationCount } from '@/features/notifications/queries'
import { ThemeMenu } from '@/features/theme/theme-menu'
import { DesktopNav, MobileTabBar } from './nav'

export async function SiteHeader() {
  const viewer = await getViewer()
  const me = viewer ? await getMe() : null
  const [unread, notes] = me
    ? await Promise.all([flags.social ? getUnreadTotal() : 0, getUnreadNotificationCount()])
    : [0, 0]
  const signedIn = !!viewer
  return (
    <>
      <header className="sticky top-0 z-40 box-content h-16 border-b border-ink/5 bg-paper/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <DesktopNav signedIn={signedIn} unread={unread} />
          <div className="flex items-center gap-2">
            {!signedIn && <ThemeMenu />}
            {signedIn ? (
              <>
                {me && <NotificationBell key={notes} initial={notes} meId={me.id} />}
                {me ? (
                  <Link
                    href={`/u/${me.handle}`}
                    aria-label="Your profile"
                    className="rounded-full ring-offset-2 hover:ring-2 hover:ring-ink"
                  >
                    <Avatar name={me.displayName} color={me.avatarColor} src={me.avatarUrl} size="sm" />
                  </Link>
                ) : (
                  <ButtonLink href="/onboarding" size="sm" variant="volt">
                    Finish setup
                  </ButtonLink>
                )}
                <Link
                  href="/settings"
                  aria-label="Settings"
                  className="grid size-9 place-items-center rounded-full text-ink/70 hover:bg-ink/5 hover:text-ink"
                >
                  <Settings className="size-5" aria-hidden />
                </Link>
              </>
            ) : (
              <>
                <ButtonLink href="/log-in" variant="ghost" size="sm" className="hidden sm:inline-flex">
                  Log in
                </ButtonLink>
                <ButtonLink href="/sign-up" size="sm">
                  Join
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>
      <MobileTabBar signedIn={signedIn} unread={unread} />
    </>
  )
}
