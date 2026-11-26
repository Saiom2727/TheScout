import Link from 'next/link'

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label="The Scout home">
      <span className="grid size-9 place-items-center rounded-xl bg-ink font-display text-lg font-extrabold italic text-volt">
        TS
      </span>
      <span className="font-display text-xl font-extrabold uppercase italic tracking-tight">The Scout</span>
    </Link>
  )
}

export function Card({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={`rounded-3xl border border-ink/5 bg-white shadow-[0_1px_0_rgba(12,13,16,0.04),0_8px_24px_-12px_rgba(12,13,16,0.12)] ${className}`}
    >
      {children}
    </div>
  )
}
