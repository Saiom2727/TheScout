import { IntentLink as Link } from '@/ui/link'
import { readableOn } from './color'
import { cx } from './cx'

/** Monogram avatar for a person or organisation (no photos yet). */
export function Avatar({
  name,
  color = '#0b0b0c',
  size = 'md',
  square = false,
  className,
  src,
}: {
  name: string
  color?: string
  src?: string | null
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  square?: boolean
  className?: string
}) {
  const sizes = {
    xs: 'size-6 text-xs',
    sm: 'size-8 text-xs',
    md: 'size-10 text-sm',
    lg: 'size-16 text-xl',
    xl: 'size-24 text-3xl',
  }
  const letters =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '?'
  if (src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small public storage image; no optimiser needed
      <img
        src={src}
        alt=""
        aria-hidden
        loading="lazy"
        className={cx(
          'inline-block shrink-0 object-cover ring-1 ring-ink/10',
          square ? 'rounded-2xl' : '',
          sizes[size],
          className,
        )}
        style={{ background: color }}
      />
    )
  return (
    <span
      aria-hidden
      className={cx(
        'inline-grid shrink-0 place-items-center font-display font-extrabold ring-1 ring-ink/10',
        square ? 'rounded-2xl' : '',
        sizes[size],
        className,
      )}
      style={{ background: color, color: readableOn(color) }}
    >
      {letters}
    </span>
  )
}

export function Chip({
  children,
  tone = 'muted',
  className,
}: {
  children: React.ReactNode
  tone?: 'muted' | 'strong' | 'ink' | 'live'
  className?: string
}) {
  const tones = {
    muted: 'bg-ink/5 text-ink/70',
    strong: 'bg-ink/10 text-ink',
    ink: 'bg-ink text-white',
    live: 'bg-live/10 text-live',
  }
  return (
    <span
      className={cx('inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold', tones[tone], className)}
    >
      {children}
    </span>
  )
}

export function EmptyState({
  icon,
  title,
  hint,
  children,
}: {
  icon?: React.ReactNode
  title: string
  hint?: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-ink/15 px-6 py-12 text-center">
      {icon && <div className="mb-3 text-ink">{icon}</div>}
      <p className="font-display text-xl font-extrabold">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-sm text-ink/65">{hint}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  )
}

export function PageHeading({
  title,
  kicker,
  children,
}: {
  title: string
  kicker?: string
  children?: React.ReactNode
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {kicker && <p className="font-display text-sm font-bold text-ink/65">{kicker}</p>}
        <h1 className="font-display text-4xl font-extrabold leading-none sm:text-5xl">{title}</h1>
      </div>
      {children}
    </div>
  )
}

export function SectionTitle({ children, count }: { children: React.ReactNode; count?: number }) {
  return (
    <h2 className="mb-4 flex items-center gap-2 font-display text-2xl font-extrabold">
      {children}
      {count != null && <span className="text-ink/40">{count}</span>}
    </h2>
  )
}

export function ActorLink({
  handle,
  kind,
  children,
  className,
}: {
  handle: string
  kind: 'person' | 'organization'
  children: React.ReactNode
  className?: string
}) {
  return (
    <Link
      href={kind === 'person' ? `/u/${handle}` : `/org/${handle}`}
      className={cx('hover:underline', className)}
    >
      {children}
    </Link>
  )
}
