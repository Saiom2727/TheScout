import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import { DesktopNavLinks, MobileTabBar } from './NavLinks'

export default async function Navbar() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <>
      <nav className="sticky top-0 z-50 h-16 w-full border-b border-ink/5 bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-ink font-display text-lg font-extrabold italic text-volt">
              TS
            </span>
            <span className="font-display text-xl font-extrabold uppercase italic tracking-tight">
              The Scout
            </span>
          </Link>

          <DesktopNavLinks userId={user?.id ?? null} />

          <div className="flex items-center gap-2">
            {user ? (
              <form action="/auth/signout" method="post">
                <button className="btn-ghost">Sign out</button>
              </form>
            ) : (
              <Link href="/login" className="btn-primary px-5 py-2 text-sm">
                Log in
              </Link>
            )}
          </div>
        </div>
      </nav>
      <MobileTabBar userId={user?.id ?? null} />
    </>
  )
}
