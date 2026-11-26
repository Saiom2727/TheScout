'use client' // Error boundaries must be Client Components

import { Button, ButtonLink } from '@/ui/button'

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-4 px-4 py-20">
      <p className="font-display text-sm font-bold uppercase tracking-[0.3em] text-live">Error</p>
      <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none">
        Something went wrong
      </h1>
      <p className="text-ink/65">
        Try again. If it keeps happening, tell us the reference below.
        {error.digest && (
          <span className="mt-2 block font-mono text-xs text-ink/65">Ref: {error.digest}</span>
        )}
      </p>
      <div className="flex gap-3">
        <Button onClick={() => unstable_retry()}>Try again</Button>
        <ButtonLink href="/" variant="secondary">
          Home
        </ButtonLink>
      </div>
    </main>
  )
}
