'use client'

import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Images } from 'lucide-react'
import { matchPhotoUrls } from '@/lib/match-photos'
import { IntentLink as Link } from '@/ui/link'
import { cx } from '@/ui/cx'
import type { FeedPhoto } from './queries'

/**
 * Swipeable photo strip for a feed post (Instagram-style): one photo at a time,
 * scroll-snap swiping, a counter and dots. Every slide shares the first photo's
 * shape, clamped between 4:5 portrait and 1.91:1 landscape so one tall photo
 * can't take over the feed. When the album holds more than is shown, the last
 * slide links to the full album on the match page.
 */
export function PhotoCarousel({
  photos,
  total,
  albumHref,
  label,
}: {
  photos: FeedPhoto[]
  total: number
  albumHref: string
  label: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const first = photos[0]
  if (!first) return null
  const ratio = Math.min(1.91, Math.max(0.8, first.width / first.height))
  const more = total - photos.length
  const slides = photos.length + (more > 0 ? 1 : 0)

  const go = (i: number) => {
    const el = track.current
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
  }

  return (
    <div className="group relative" role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)))
        }}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-2xl bg-ink/5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ aspectRatio: ratio }}
      >
        {photos.map((p, i) => {
          const url = matchPhotoUrls(p.path)
          return (
            <figure
              key={p.id}
              className="relative h-full w-full shrink-0 snap-center"
              aria-label={`Photo ${i + 1} of ${total}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- public storage image, already resized */}
              <img
                src={url.thumb}
                srcSet={`${url.thumb} 480w, ${url.full} 1600w`}
                sizes="(min-width: 640px) 640px, 100vw"
                alt={p.caption ?? `Match photo ${i + 1}`}
                loading="lazy"
                decoding="async"
                className="size-full object-cover"
              />
              {p.caption && (
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent px-4 pb-3 pt-8 text-sm font-semibold text-white [overflow-wrap:anywhere]">
                  {p.caption}
                </figcaption>
              )}
            </figure>
          )
        })}
        {more > 0 && (
          <Link
            href={albumHref}
            className="grid h-full w-full shrink-0 snap-center place-items-center bg-ink text-white"
          >
            <span className="flex flex-col items-center gap-2 text-center">
              <Images className="size-8 text-volt" aria-hidden />
              <span className="font-display text-2xl font-extrabold uppercase">+{more} more</span>
              <span className="text-sm text-white/70">See the full album</span>
            </span>
          </Link>
        )}
      </div>

      {slides > 1 && (
        <>
          <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-ink/60 px-2.5 py-1 text-xs font-bold tabular-nums text-white">
            {Math.min(index, slides - 1) + 1}/{slides}
          </span>
          {index > 0 && (
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow sm:grid sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
          )}
          {index < slides - 1 && (
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow sm:grid sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          )}
          <div className="mt-2 flex justify-center gap-1.5" aria-hidden>
            {Array.from({ length: slides }, (_, i) => (
              <span
                key={i}
                className={cx(
                  'size-1.5 rounded-full transition-colors',
                  i === index ? 'bg-ink' : 'bg-ink/20',
                )}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
