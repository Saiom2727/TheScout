export default function Loading() {
  return (
    <div className="grid flex-1 place-items-center" role="status" aria-label="Loading">
      <div className="size-10 animate-spin rounded-full border-4 border-white/15 border-t-white" />
      <span className="sr-only">Loading…</span>
    </div>
  )
}
