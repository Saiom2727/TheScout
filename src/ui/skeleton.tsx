import { cx } from './cx'

/** Grey placeholder block shown while a page's data loads. */
export function Bone({ className }: { className?: string }) {
  return <div aria-hidden className={cx('animate-pulse rounded-xl bg-ink/8', className)} />
}

/** Generic page placeholder: heading, a row of pills and a grid of cards. */
export function PageSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6" role="status" aria-label="Loading">
      <Bone className="mb-6 h-10 w-56" />
      <div className="mb-6 flex gap-2">
        <Bone className="h-9 w-24 rounded-full" />
        <Bone className="h-9 w-24 rounded-full" />
        <Bone className="h-9 w-24 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.from({ length: cards }, (_, i) => (
          <Bone key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  )
}

/** Placeholder for a tab's content under a page header that stays on screen. */
export function TabSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6" role="status" aria-label="Loading">
      <div className="flex flex-col gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <Bone key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  )
}
