'use client'

import { confirmDialog } from '@/ui/confirm'
import { IntentLink as Link } from '@/ui/link'
import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from 'react'
import { Heart, MessageCircle, MoreHorizontal } from 'lucide-react'
import { ActionForm, FormAlert, Select, SubmitButton } from '@/ui/form'
import { cx } from '@/ui/cx'
import { addComment, createPost, deleteComment, deletePost, editPost, setLike } from './actions'

export function Composer({
  placeholder = 'Share an update, a result, a shout-out…',
  postAs = [],
}: {
  placeholder?: string
  postAs?: { actorId: string; label: string }[]
}) {
  const [state, action] = useActionState(createPost, null)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state?.ok) formRef.current?.reset()
  }, [state])
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm
      ref={formRef}
      action={action}
      className="rounded-3xl border border-ink/5 bg-white p-4 shadow-[0_8px_24px_-12px_rgba(12,13,16,0.12)]"
    >
      <label htmlFor="composer" className="sr-only">
        New post
      </label>
      <textarea
        id="composer"
        name="body"
        rows={3}
        maxLength={2000}
        placeholder={placeholder}
        className="w-full resize-none bg-transparent text-base outline-none placeholder:text-ink/45"
      />
      {errors?.body && <p className="text-xs font-semibold text-live">{errors.body[0]}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-end gap-3 border-t border-ink/5 pt-3">
        {postAs.length > 0 && (
          <label className="mr-auto flex items-center gap-2 text-sm text-ink/70">
            Post as
            <Select
              compact
              name="as_actor"
              className="h-10 rounded-lg border border-ink/15 bg-white pl-3 text-sm"
            >
              <option value="">Me</option>
              {postAs.map((a) => (
                <option key={a.actorId} value={a.actorId}>
                  {a.label}
                </option>
              ))}
            </Select>
          </label>
        )}
        {state && !state.ok && !errors && <FormAlert state={state} />}
        <SubmitButton size="sm" fullWidth={false} pendingText="Posting…">
          Post
        </SubmitButton>
      </div>
    </ActionForm>
  )
}

export function LikeButton({
  postId,
  liked,
  count,
  signedIn,
}: {
  postId: string
  liked: boolean
  count: number
  signedIn: boolean
}) {
  const [state, setState] = useOptimistic({ liked, count })
  const [, start] = useTransition()
  const label = `${state.liked ? 'Unlike' : 'Like'} (${state.count} like${state.count === 1 ? '' : 's'})`
  if (!signedIn) {
    return (
      <Link
        href="/log-in"
        aria-label={label}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-ink/70 hover:bg-ink/5"
      >
        <Heart className="size-4" aria-hidden /> {count}
      </Link>
    )
  }
  return (
    <button
      type="button"
      aria-pressed={state.liked}
      aria-label={label}
      onClick={() =>
        start(async () => {
          setState({ liked: !state.liked, count: state.count + (state.liked ? -1 : 1) })
          await setLike(postId, !state.liked)
        })
      }
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors hover:bg-ink/5',
        state.liked ? 'text-live' : 'text-ink/70',
      )}
    >
      <Heart className={cx('size-4', state.liked && 'fill-current')} aria-hidden />
      {state.count}
    </button>
  )
}

export function CommentsLink({ postId, count }: { postId: string; count: number }) {
  return (
    <Link
      href={`/p/${postId}`}
      aria-label={`${count} comment${count === 1 ? '' : 's'}`}
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-ink/70 hover:bg-ink/5"
    >
      <MessageCircle className="size-4" aria-hidden /> {count}
    </Link>
  )
}

/** Edit/delete menu for a post the viewer may manage. */
export function PostMenu({ postId, body, canEdit }: { postId: string; body: string; canEdit: boolean }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(body)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  if (editing) {
    return (
      <div className="mt-3 flex flex-col gap-2">
        <label htmlFor={`edit-${postId}`} className="sr-only">
          Edit post
        </label>
        <textarea
          id={`edit-${postId}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={2000}
          className="w-full rounded-xl border-2 border-ink/10 p-3 outline-none focus:border-ink"
        />
        {error && <p className="text-xs font-semibold text-live">{error}</p>}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={pending}
            className="rounded-full bg-ink px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50"
            onClick={() =>
              start(async () => {
                const r = await editPost(postId, text)
                if (r.ok) setEditing(false)
                else setError(r.error)
              })
            }
          >
            Save
          </button>
          <button
            type="button"
            className="rounded-full px-4 py-1.5 text-sm font-semibold text-ink/70 hover:bg-ink/5"
            onClick={() => setEditing(false)}
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    <details className="relative">
      <summary
        aria-label="Post options"
        className="grid size-8 cursor-pointer list-none place-items-center rounded-full text-ink/65 hover:bg-ink/5"
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </summary>
      <div className="absolute right-0 z-10 mt-1 w-36 overflow-hidden rounded-xl border border-ink/10 bg-white py-1 shadow-lg">
        {canEdit && (
          <button
            type="button"
            className="block w-full px-4 py-2 text-left text-sm hover:bg-ink/5"
            onClick={() => setEditing(true)}
          >
            Edit
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          className="block w-full px-4 py-2 text-left text-sm text-live hover:bg-live/10"
          onClick={async () => {
            if (!(await confirmDialog('Delete this post?'))) return
            start(async () => {
              await deletePost(postId)
            })
          }}
        >
          Delete
        </button>
      </div>
    </details>
  )
}

export function CommentForm({ postId }: { postId: string }) {
  const [state, action] = useActionState(addComment, null)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state?.ok) formRef.current?.reset()
  }, [state])
  return (
    <ActionForm ref={formRef} action={action} className="flex flex-col gap-2">
      <input type="hidden" name="post_id" value={postId} />
      <label htmlFor="comment-body" className="sr-only">
        Add a comment
      </label>
      <div className="flex gap-2">
        <input
          id="comment-body"
          name="body"
          maxLength={1000}
          placeholder="Add a comment…"
          className="h-11 min-w-0 flex-1 rounded-full border-2 border-ink/10 bg-white px-4 outline-none focus:border-ink"
        />
        <SubmitButton size="sm" fullWidth={false} pendingText="…">
          Send
        </SubmitButton>
      </div>
      {state && !state.ok && <FormAlert state={state} />}
    </ActionForm>
  )
}

export function DeleteCommentButton({ commentId, postId }: { commentId: string; postId: string }) {
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      disabled={pending}
      className="text-xs font-semibold text-ink/65 hover:text-live"
      onClick={async () => {
        if (await confirmDialog('Delete this comment?'))
          start(async () => void (await deleteComment(commentId, postId)))
      }}
    >
      Delete
    </button>
  )
}
