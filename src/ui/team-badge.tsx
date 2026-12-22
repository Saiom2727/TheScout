/* eslint-disable @next/next/no-img-element -- user-uploaded logos from Supabase Storage */
import { avatarUrl, isTileLogo } from '@/lib/avatar'
import { initials } from './color'
import { cx } from './cx'
import { PatternLayer } from './fabric'
import { asKit, printStyle, type Paint } from './kit'

const SIZES = {
  xs: 'size-6 text-[9px] rounded-md',
  sm: 'size-8 text-xs rounded-lg',
  md: 'size-11 text-sm rounded-xl',
  lg: 'size-16 text-xl rounded-2xl',
  xl: 'size-24 text-3xl rounded-3xl',
} as const

/** Crest for a team or organisation: uploaded logo, or a monogram on its colours and pattern. */
export function TeamBadge({
  name,
  shortName,
  logoUrl,
  logoPath,
  color = '#0b0b0c',
  size = 'md',
  tile,
  className,
}: {
  name: string
  shortName?: string | null
  logoUrl?: string | null
  /** Stored team picture (teams.logo_path); used when logoUrl isn't given. */
  logoPath?: string | null
  color?: Paint
  size?: keyof typeof SIZES
  /** The logo is a flat tile (shown edge to edge). Defaults to what the stored path says. */
  tile?: boolean
  className?: string
}) {
  const src = logoUrl ?? avatarUrl(logoPath)
  if (src && (tile ?? isTileLogo(logoPath))) {
    return (
      <span
        className={cx(SIZES[size], 'inline-block shrink-0 overflow-hidden ring-1 ring-ink/10', className)}
      >
        <img src={src} alt={`${name} logo`} className="block size-full object-cover" loading="lazy" />
      </span>
    )
  }
  if (src) {
    return (
      <span
        className={cx(
          SIZES[size],
          'inline-grid shrink-0 place-items-center overflow-hidden bg-white ring-1 ring-ink/10',
          className,
        )}
      >
        <img src={src} alt={`${name} logo`} className="size-full object-contain p-[8%]" loading="lazy" />
      </span>
    )
  }
  return (
    <span
      role="img"
      aria-label={`${name} badge`}
      className={cx(
        SIZES[size],
        'relative isolate inline-grid shrink-0 place-items-center overflow-hidden font-display font-extrabold leading-none ring-1 ring-ink/10',
        className,
      )}
      style={{ background: asKit(color).color }}
    >
      <PatternLayer paint={color} className="inset-0 -z-10 w-full" />
      <span style={printStyle(color, '0.22em')}>{initials(name, shortName)}</span>
    </span>
  )
}
