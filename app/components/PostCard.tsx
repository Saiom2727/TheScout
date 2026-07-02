'use client'

import { useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function PostCard({ post, currentUserId }: { post: any, currentUserId: string }) {
  const router = useRouter()
  const supabase = createClient()
  
  const [isEditing, setIsEditing] = useState(false)
  const [editContent, setEditContent] = useState(post.content)
  const [isDeleting, setIsDeleting] = useState(false)
  
  const [showComments, setShowComments] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [isCommenting, setIsCommenting] = useState(false)

  const hasLikedInitially = post.likes?.some((like: any) => like.user_id === currentUserId) || false
  const [hasLiked, setHasLiked] = useState(hasLikedInitially)
  const [likeCount, setLikeCount] = useState(post.likes?.length || 0)

  const isOwner = currentUserId === post.user_id

  async function handleDelete() {
    if (!window.confirm("Are you sure you want to delete this post?")) return
    setIsDeleting(true)
    await supabase.from('posts').delete().eq('id', post.id)
    router.refresh()
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editContent.trim()) return
    await supabase.from('posts').update({ content: editContent }).eq('id', post.id)
    setIsEditing(false)
    router.refresh()
  }

  async function toggleLike() {
    if (hasLiked) {
      setHasLiked(false)
      setLikeCount((prev: number) => prev - 1)
      await supabase.from('likes').delete().match({ post_id: post.id, user_id: currentUserId })
    } else {
      setHasLiked(true)
      setLikeCount((prev: number) => prev + 1)
      await supabase.from('likes').insert({ post_id: post.id, user_id: currentUserId })
    }
    router.refresh()
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault()
    if (!commentText.trim()) return
    setIsCommenting(true)
    await supabase.from('comments').insert({ post_id: post.id, user_id: currentUserId, content: commentText })
    setCommentText('')
    setIsCommenting(false)
    router.refresh()
  }

  if (isDeleting) return null

  const formattedDate = new Date(post.created_at).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric'
  })

  return (
    <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-5 text-slate-900">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Link href={`/profile/${post.profiles.id}`}>
            <div className="w-10 h-10 bg-slate-100 rounded-full border border-slate-200 flex items-center justify-center text-sm hover:bg-slate-200 transition-colors">
              {post.profiles.role_type === 'academy' ? '🏛️' : post.profiles.role_type === 'sponsor' ? '🤝' : '👤'}
            </div>
          </Link>
          <div>
            <Link href={`/profile/${post.profiles.id}`} className="font-bold text-slate-900 hover:text-blue-700 tracking-tight text-sm">
              {post.profiles.full_name || 'Anonymous User'}
            </Link>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">
              {post.profiles.role_type === 'coach' ? 'Coach' : 
               post.profiles.role_type === 'academy' ? 'Academy' : 
               post.profiles.role_type === 'sponsor' ? 'Sponsor' : 
               post.profiles.sport || 'Athlete'} • {formattedDate}
            </p>
          </div>
        </div>
        
        {isOwner && (
          <div className="flex gap-3">
            <button onClick={() => setIsEditing(!isEditing)} className="text-[11px] text-slate-400 hover:text-blue-700 font-bold uppercase tracking-wider">Edit</button>
            <button onClick={handleDelete} className="text-[11px] text-slate-400 hover:text-red-600 font-bold uppercase tracking-wider">Delete</button>
          </div>
        )}
      </div>

      {isEditing ? (
        <form onSubmit={handleEdit} className="mt-2">
          <textarea 
            value={editContent} onChange={(e) => setEditContent(e.target.value)}
            className="input-field w-full py-2 text-sm" rows={3}
          />
          <div className="flex justify-end gap-2 mt-2">
            <button type="button" onClick={() => setIsEditing(false)} className="btn-secondary py-1.5 px-4 text-xs">Cancel</button>
            <button type="submit" className="btn-primary py-1.5 px-4 text-xs">Save</button>
          </div>
        </form>
      ) : (
        <p className="text-slate-700 whitespace-pre-wrap text-sm leading-relaxed">{post.content}</p>
      )}

      <div className="flex items-center gap-6 mt-5 pt-4 border-t border-slate-50 text-[13px] font-bold text-slate-500">
        <button onClick={toggleLike} className={`flex items-center gap-1.5 hover:text-blue-700 transition-colors ${hasLiked ? 'text-blue-700' : ''}`}>
          <span>{hasLiked ? '💙' : '🤍'}</span> {likeCount} Likes
        </button>
        <button onClick={() => setShowComments(!showComments)} className="flex items-center gap-1.5 hover:text-blue-700 transition-colors">
          <span>💬</span> {post.comments?.length || 0} Comments
        </button>
      </div>

      {showComments && (
        <div className="mt-4 pt-4 border-t border-slate-50 flex flex-col gap-3">
          {post.comments?.map((comment: any) => (
            <div key={comment.id} className="bg-slate-50 rounded-2xl p-3 px-4 text-sm border border-slate-100">
              <Link href={`/profile/${comment.profiles.id}`} className="font-bold text-slate-800 hover:text-blue-700 text-[13px]">
                {comment.profiles.full_name}
              </Link>
              <p className="text-slate-600 mt-1">{comment.content}</p>
            </div>
          ))}

          <form onSubmit={handleAddComment} className="flex gap-2 mt-2">
            <input 
              type="text" value={commentText} onChange={(e) => setCommentText(e.target.value)}
              placeholder="Add a comment..." className="input-field py-2 text-sm"
            />
            <button type="submit" disabled={isCommenting || !commentText.trim()} className="btn-primary px-5 py-2 text-xs">
              Post
            </button>
          </form>
        </div>
      )}
    </div>
  )
}