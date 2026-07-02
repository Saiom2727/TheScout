

import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'

export default async function Navbar() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <nav className="sticky top-0 z-50 w-full bg-white/90 backdrop-blur-md border-b border-slate-200 shadow-sm h-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex justify-between items-center">
        <Link href="/" className="flex items-center gap-2">
          <div className="bg-slate-900 text-white font-bold text-sm px-2 py-1 rounded">TS</div>
          <span className="text-lg font-bold tracking-tight text-slate-900 hidden sm:block uppercase">
            The Scout
          </span>
        </Link>
        
        <div className="flex items-center gap-2 sm:gap-6">
          {user ? (
            <>
              <Link href="/" className="text-slate-600 hover:text-slate-900 font-semibold text-sm transition-colors hidden md:block">Feed</Link>
              <Link href="/discover" className="text-slate-600 hover:text-slate-900 font-semibold text-sm transition-colors hidden md:block">Discover</Link>
              <Link href="/inbox" className="text-slate-600 hover:text-slate-900 font-semibold text-sm transition-colors hidden md:block">Messages</Link>
              
              <div className="h-4 w-px bg-slate-300 mx-2 hidden md:block"></div>
              
              <Link href={`/profile/${user.id}`} className="flex items-center gap-2 hover:opacity-80 transition-opacity">
                <span className="hidden md:block text-sm font-semibold text-slate-900">My Profile</span>
              </Link>
              
              <form action="/auth/signout" method="post" className="ml-2">
                <button className="text-sm font-semibold text-slate-500 hover:text-red-600 transition-colors">
                  Sign Out
                </button>
              </form>
            </>
          ) : (
            <Link href="/login" className="btn-primary text-sm py-2 px-6">
              Login
            </Link>
          )}
        </div>
      </div>
    </nav>
  )
}