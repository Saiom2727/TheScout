

import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import PostForm from './components/PostForm'
import PostCard from './components/PostCard'

export default async function Home() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('onboarding_completed')
    .eq('id', user.id)
    .single()

  if (!profile?.onboarding_completed) redirect('/onboarding')

  // Fetch posts + nested profiles, likes, and comments
  const { data: posts } = await supabase
    .from('posts')
    .select(`
      id, content, created_at, user_id,
      profiles ( id, full_name, role_type, sport ),
      likes ( user_id ),
      comments ( id, content, created_at, user_id, profiles (id, full_name) )
    `)
    .order('created_at', { ascending: false })

  return (
    // Removed the solid background so the global grid shines through
    <div className="min-h-screen py-10 px-4 text-black">
      <div className="max-w-2xl mx-auto">
        
        {/* Sporty Header */}
        <h1 className="text-2xl font-black uppercase tracking-widest text-slate-900 mb-6 flex items-center gap-2">
          <span>⚡</span> Live Feed
        </h1>
        
        <PostForm userId={user.id} />

        <div className="flex flex-col gap-6">
          {posts?.map((post: any) => (
            <PostCard key={post.id} post={post} currentUserId={user.id} />
          ))}
          {posts?.length === 0 && (
            <div className="text-center py-12 bg-white rounded-2xl border-2 border-slate-100 shadow-sm">
              <span className="text-4xl block mb-2 opacity-50">📣</span>
              <div className="text-slate-500 font-black uppercase tracking-widest text-sm">No posts yet.</div>
              <div className="text-slate-400 font-bold uppercase tracking-wide text-xs mt-1">Be the first to drop an update!</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}