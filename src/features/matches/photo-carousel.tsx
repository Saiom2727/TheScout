'use client'

import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Images } from 'lucide-react'
import { feedFrameRatio, matchPhotoUrls } from '@/lib/match-photos'
import { IntentLink as Link } from '@/ui/link'
import { cx } from '@/ui/cx'
import type { FeedPhoto } from './queries'

/** Feed photos are at most this wide (the home feed column), as in sizes="…". */
const SLOT = 'min(100vw, 32rem)'
const THUMB_EDGE = 480 // long edge of the stored thumbnail (match-photos.tsx)

/**
 * Swipeable photo strip for a feed post (Instagram-style): one photo at a time,
 * scroll-snap swiping, a counter and dots, and the photo's caption underneath.
 * Every slide shares the first photo's shape, clamped between square and
 * 1.91:1 landscape so a tall photo can't take over the feed. When the album
 * holds more than is shown, the last slide links to the full album.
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
  const ratio = feedFrameRatio(first.width, first.height)
  const more = total - photos.length
  const slides = photos.length + (more > 0 ? 1 : 0)
  const caption = photos[Math.min(index, photos.length - 1)]?.caption
  const anyCaption = index < photos.length && photos.some((p) => p.caption)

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
        // Only sideways scrolling here: a vertical swipe that starts on a photo
        // scrolls the page. One photo: nothing to swipe at all.
        className={cx(
          'flex bg-ink/5',
          slides > 1
            ? 'snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : 'overflow-hidden',
        )}
        style={{ aspectRatio: ratio }}
      >
        {photos.map((p, i) => {
          const url = matchPhotoUrls(p.path)
          // Real pixel widths, and how much object-cover enlarges a photo wider than the frame.
          const thumbWidth = Math.round(p.width * Math.min(1, THUMB_EDGE / Math.max(p.width, p.height)))
          const zoom = Math.max(1, p.width / p.height / ratio)
          return (
            <figure
              key={p.id}
              className="relative h-full w-full shrink-0 snap-center"
              aria-label={`Photo ${i + 1} of ${total}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- public storage image, already resized */}
              <img
                src={url.thumb}
                srcSet={`${url.thumb} ${thumbWidth}w, ${url.full} ${p.width}w`}
                sizes={zoom > 1 ? `calc(${SLOT} * ${zoom.toFixed(2)})` : SLOT}
                alt={p.caption ?? `Match photo ${i + 1}`}
                loading="lazy"
                decoding="async"
                // No native image drag (a long-press-then-move would drag the photo, not scroll).
                draggable={false}
                className="size-full select-none object-cover [-webkit-touch-callout:none] [-webkit-user-drag:none]"
              />
            </figure>
          )
        })}
        {more > 0 && (
          <Link
            href={albumHref}
            className="grid h-full w-full shrink-0 snap-center place-items-center bg-ink text-white"
          >
            <span className="flex flex-col items-center gap-2 text-center">
              <Images className="size-8 text-white" aria-hidden />
              <span className="font-display text-2xl font-extrabold">+{more} more</span>
              <span className="text-sm text-white/70">See the full album</span>
            </span>
          </Link>
        )}
      </div>

      {slides > 1 && (
        <>
          <span className="theme-fixed pointer-events-none absolute right-3 top-3 bg-ink/60 px-2.5 py-1 text-xs font-bold tabular-nums text-white">
            {Math.min(index, slides - 1) + 1}/{slides}
          </span>
          {index > 0 && (
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="Previous photo"
              className="theme-fixed absolute left-2 top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow sm:grid sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
          )}
          {index < slides - 1 && (
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="Next photo"
              className="theme-fixed absolute right-2 top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow sm:grid sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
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
                  i === index ? 'bg-ink/90' : 'bg-ink/20',
                )}
              />
            ))}
          </div>
        </>
      )}
      {/* Under the photo, in the page's own colours (an overlay washed out in dark mode). */}
      {anyCaption && (
        <p
          className="mt-2 min-h-5 px-4 text-sm sm:px-0 text-ink/80 [overflow-wrap:anywhere]"
          aria-live="polite"
        >
          {caption}
        </p>
      )}
    </div>
  )
}
