import { IntentLink as Link } from '@/ui/link'
import { ArrowRight, Images } from 'lucide-react'
import { LocalTime } from '@/ui/client'
import { cx } from '@/ui/cx'
import { TrustBadge } from './match-card'
import { PhotoCarousel } from './photo-carousel'
import type { FeedGoal, ResultMatch } from './queries'
import type { FeedItem } from './results-feed'
import { MatchPanel, MatchStrip } from './score-fabric'

/** Scorers shown per side before collapsing to "+N". */
const SCORERS_SHOWN = 3
/** Results shown in a round-up before "+N more results". */
const ROUNDUP_SHOWN = 3

const card = 'border-t-2 border-ink'

function PostHeader({
  match,
  subtitle,
  title: titleOverride,
}: {
  match: ResultMatch
  subtitle: React.ReactNode
  title?: string
}) {
  const ed = match.edition
  const title = titleOverride ?? (ed ? `${ed.competition.name} ${ed.season_label}` : 'Friendly')
  return (
    <header className="flex items-center gap-3 pt-3">
      <div className="min-w-0 flex-1">
        {ed ? (
          <Link
            href={`/tournaments/${ed.slug}`}
            className="block truncate text-[15px] font-bold hover:underline"
          >
            {title}
          </Link>
        ) : (
          <p className="truncate text-[15px] font-bold">{title}</p>
        )}
        <p className="truncate text-xs text-ink/65">{subtitle}</p>
      </div>
    </header>
  )
}

/** One side's scorers, "Name 12', 40'", under that team's name; collapsed after a few. */
function Scorers({ goals, right = false }: { goals: FeedGoal[]; right?: boolean }) {
  if (!goals.length) return <span />
  // One entry per player: "Name 12', 40'"
  const byName = new Map<string, FeedGoal[]>()
  for (const g of goals) {
    const key = g.og ? `${g.name} (OG)` : g.name
    byName.set(key, [...(byName.get(key) ?? []), g])
  }
  const people = [...byName.entries()]
  const shown = people.slice(0, SCORERS_SHOWN)
  const rest = people.length - shown.length
  return (
    <ul
      className={cx('flex min-w-0 flex-col gap-0.5 text-[13px] text-ink/70', right && 'items-end text-right')}
    >
      {shown.map(([name, gs]) => (
        <li key={name} className="max-w-full truncate">
          <span className="font-semibold text-ink">{name}</span>{' '}
          {gs
            .map((g) => (g.minute != null ? `${g.minute}'` : '') + (g.pen ? ' (P)' : ''))
            .filter(Boolean)
            .join(', ')}
        </li>
      ))}
      {rest > 0 && <li>+{rest} more</li>}
    </ul>
  )
}

/** " Goals for Home: A, B (OG). Goals for Away: C." for the match link's accessible name. */
function scorersLabel(match: ResultMatch) {
  return (['home', 'away'] as const)
    .map((side) => {
      const gs = match.goals.filter((g) => g.side === side)
      return gs.length
        ? ` Goals for ${match[side].name}: ${gs.map((g) => g.name + (g.og ? ' (own goal)' : '')).join(', ')}.`
        : ''
    })
    .join('')
}

const matchLabel = (match: ResultMatch) =>
  `${match.home.name} ${match.home_score}, ${match.away.name} ${match.away_score}.${scorersLabel(match)} Open match`

/** Scorers under each side, with "Full time" (or the shoot-out) between them. */
function ScorersRow({ match }: { match: ResultMatch }) {
  const pens = match.home_pens != null && match.away_pens != null
  return (
    <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3 pt-2.5">
      <Scorers goals={match.goals.filter((g) => g.side === 'home')} />
      <span className="text-center text-[13px] font-semibold text-ink/65">
        {pens ? `(${match.home_pens}–${match.away_pens} pens)` : 'Full time'}
      </span>
      <Scorers goals={match.goals.filter((g) => g.side === 'away')} right />
    </span>
  )
}

function Scoreboard({ match }: { match: ResultMatch }) {
  return (
    <Link href={`/matches/${match.id}`} aria-label={matchLabel(match)} className="block">
      <MatchPanel match={match} className="-mx-4 sm:mx-0" />
      <ScorersRow match={match} />
    </Link>
  )
}

/**
 * With photos, the photo is the big thing: the score shrinks to a strip joined
 * to its top edge, so the post reads as one picture instead of two stacked.
 */
function PhotoScoreboard({ match }: { match: ResultMatch }) {
  const href = `/matches/${match.id}`
  return (
    <>
      <div className="-mx-4 sm:mx-0">
        <Link href={href} aria-label={matchLabel(match)} className="block">
          <MatchStrip match={match} />
        </Link>
        <PhotoCarousel
          photos={match.photos}
          total={match.photoCount}
          albumHref={`${href}#match-photos`}
          label={`Photos from ${match.home.name} v ${match.away.name}`}
        />
      </div>
      {/* Same link as the strip, whose name already lists the scorers: pointer only. */}
      {(match.goals.length > 0 || match.home_pens != null) && (
        <Link href={href} aria-hidden tabIndex={-1} className="block">
          <ScorersRow match={match} />
        </Link>
      )}
    </>
  )
}

function MatchPost({ match }: { match: ResultMatch }) {
  const subtitle = (
    <>
      {[match.round_label, match.venue].filter(Boolean).join(' · ')}
      {(match.round_label || match.venue) && ' · '}
      <LocalTime iso={match.finalized_at} mode="ago" />
    </>
  )
  return (
    <article className={card}>
      <div className="flex items-start">
        <div className="min-w-0 flex-1">
          <PostHeader match={match} subtitle={subtitle} />
        </div>
        <div className="pl-3 pt-3.5">
          <TrustBadge trust={match.trust} />
        </div>
      </div>
      <div className="mt-3">
        {match.photos.length > 0 ? <PhotoScoreboard match={match} /> : <Scoreboard match={match} />}
      </div>
      <footer className="mt-2 flex items-center justify-between gap-3 py-2 text-sm">
        {match.photoCount > 0 ? (
          <Link
            href={`/matches/${match.id}#match-photos`}
            className="inline-flex items-center gap-1.5 text-ink/65 hover:text-ink"
          >
            <Images className="size-4" aria-hidden /> {match.photoCount} photo
            {match.photoCount === 1 ? '' : 's'}
          </Link>
        ) : (
          <span />
        )}
        <Link
          href={`/matches/${match.id}`}
          className="inline-flex items-center gap-1 font-semibold hover:underline"
        >
          Match details <ArrowRight className="size-4" aria-hidden />
        </Link>
      </footer>
    </article>
  )
}

function RoundupRow({ m }: { m: ResultMatch }) {
  return (
    <li>
      <Link href={`/matches/${m.id}`} className="block">
        <MatchStrip match={m} className="-mx-4 h-20 sm:mx-0" />
      </Link>
    </li>
  )
}

/**
 * Several results as one compact post: a tournament's session, or other
 * people's friendlies. The first few show; the rest open in place.
 */
function RoundupPost({ matches }: { matches: ResultMatch[] }) {
  const newest = matches[0]!
  const shown = matches.slice(0, ROUNDUP_SHOWN)
  const rest = matches.slice(ROUNDUP_SHOWN)
  const slug = newest.edition?.slug
  return (
    <article className={card}>
      <PostHeader
        match={newest}
        title={slug ? undefined : 'Friendlies'}
        subtitle={
          <>
            {matches.length} results · <LocalTime iso={newest.finalized_at} mode="ago" />
          </>
        }
      />
      <ul className="mt-3 flex flex-col gap-1.5">
        {shown.map((m) => (
          <RoundupRow key={m.id} m={m} />
        ))}
      </ul>
      {rest.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer list-none py-2.5 text-sm font-semibold text-ink/70 hover:text-ink [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">
              Show {rest.length} more result{rest.length === 1 ? '' : 's'}
            </span>
            <span className="hidden group-open:inline">Show fewer</span>
          </summary>
          <ul className="pt-1.5 flex flex-col gap-1.5">
            {rest.map((m) => (
              <RoundupRow key={m.id} m={m} />
            ))}
          </ul>
        </details>
      )}
      {slug && (
        <footer className="py-2.5 text-sm">
          <Link
            href={`/tournaments/${slug}`}
            className="inline-flex items-center gap-1 font-semibold hover:underline"
          >
            Tournament <ArrowRight className="size-4" aria-hidden />
          </Link>
        </footer>
      )}
    </article>
  )
}

export function ResultPost({ item }: { item: FeedItem<ResultMatch> }) {
  return item.kind === 'match' ? <MatchPost match={item.match} /> : <RoundupPost matches={item.matches} />
}
