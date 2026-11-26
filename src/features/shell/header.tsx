import { getViewer } from '@/lib/auth/viewer'
import { Logo } from '@/ui/brand'
import { ButtonLink } from '@/ui/button'
import { logOut } from '@/features/auth/actions'
import { DesktopNav, MobileTabBar } from './nav'

export async function SiteHeader() {
  const viewer = await getViewer()
  const signedIn = !!viewer
  return (
    <>
      <header className="sticky top-0 z-40 h-16 border-b border-ink/5 bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <DesktopNav signedIn={signedIn} />
          <div className="flex items-center gap-2">
            {signedIn ? (
              <form action={logOut}>
                <button className="rounded-full px-3 py-1.5 text-sm font-semibold text-ink/65 hover:bg-ink/5 hover:text-ink">
                  Log out
                </button>
              </form>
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
      <MobileTabBar signedIn={signedIn} />
    </>
  )
}
