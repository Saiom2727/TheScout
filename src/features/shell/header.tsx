import Link from 'next/link'
import { getMe, getViewer } from '@/lib/auth/viewer'
import { flags } from '@/lib/flags'
import { Logo } from '@/ui/brand'
import { ButtonLink } from '@/ui/button'
import { Avatar } from '@/ui/misc'
import { logOut } from '@/features/auth/actions'
import { getUnreadTotal } from '@/features/messaging/queries'
import { NotificationBell } from '@/features/notifications/components'
import { getUnreadNotificationCount } from '@/features/notifications/queries'
import { DesktopNav, MobileTabBar } from './nav'

export async function SiteHeader() {
  const viewer = await getViewer()
  const me = viewer ? await getMe() : null
  const unread = me && flags.social ? await getUnreadTotal() : 0
  const notes = me ? await getUnreadNotificationCount() : 0
  const signedIn = !!viewer
  return (
    <>
      <header className="sticky top-0 z-40 h-16 border-b border-ink/5 bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <DesktopNav signedIn={signedIn} unread={unread} />
          <div className="flex items-center gap-2">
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
                <form action={logOut}>
                  <button className="rounded-full px-3 py-1.5 text-sm font-semibold text-ink/65 hover:bg-ink/5 hover:text-ink">
                    Log out
                  </button>
                </form>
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
