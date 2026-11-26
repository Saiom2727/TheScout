/* eslint-disable @next/next/no-img-element -- user-uploaded logos from Supabase Storage */
import { initials, readableOn } from './color'
import { cx } from './cx'

const SIZES = {
  xs: 'size-6 text-[9px] rounded-md',
  sm: 'size-8 text-[11px] rounded-lg',
  md: 'size-11 text-sm rounded-xl',
  lg: 'size-16 text-xl rounded-2xl',
  xl: 'size-24 text-3xl rounded-3xl',
} as const

/** Crest for a team or organisation: uploaded logo, or a monogram in its colour. */
export function TeamBadge({
  name,
  shortName,
  logoUrl,
  color = '#0c0d10',
  size = 'md',
  className,
}: {
  name: string
  shortName?: string | null
  logoUrl?: string | null
  color?: string
  size?: keyof typeof SIZES
  className?: string
}) {
  if (logoUrl) {
    return (
      <span
        className={cx(
          SIZES[size],
          'inline-grid shrink-0 place-items-center overflow-hidden bg-white ring-1 ring-ink/10',
          className,
        )}
      >
        <img src={logoUrl} alt={`${name} logo`} className="size-full object-contain p-[12%]" loading="lazy" />
      </span>
    )
  }
  return (
    <span
      role="img"
      aria-label={`${name} badge`}
      className={cx(
        SIZES[size],
        'inline-grid shrink-0 place-items-center font-display font-extrabold italic leading-none ring-1 ring-ink/10',
        className,
      )}
      style={{ background: color, color: readableOn(color) }}
    >
      {initials(name, shortName)}
    </span>
  )
}
