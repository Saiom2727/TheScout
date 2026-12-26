import { IntentLink as Link } from '@/ui/link'
import { ArrowRight, Images, Swords } from 'lucide-react'
import { matchWinner } from '@/lib/sports/standings'
import { LocalTime } from '@/ui/client'
import { cx } from '@/ui/cx'
import { TeamBadge } from '@/ui/team-badge'
import { TrustBadge } from './match-card'
import { PhotoCarousel } from './photo-carousel'
import type { FeedGoal, ResultMatch } from './queries'
import type { FeedItem } from './results-feed'

/** Scorers shown per side before collapsing to "+N". */
const SCORERS_SHOWN = 3
/** Results shown in a round-up before "+N more results". */
const ROUNDUP_SHOWN = 3

const card =
  'overflow-hidden rounded-3xl border border-ink/5 bg-white shadow-[0_8px_24px_-12px_rgba(12,13,16,0.12)]'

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
    <header className="flex items-center gap-3 px-4 pt-4 sm:px-5">
      {ed ? (
        <TeamBadge
          name={ed.competition.name}
          color="#0c0d10"
          logoPath={ed.logo_path}
          size="sm"
          className="rounded-2xl"
        />
      ) : (
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink/5">
          <Swords className="size-4" aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1">
        {ed ? (
          <Link
            href={`/tournaments/${ed.slug}`}
            className="block truncate text-sm font-semibold hover:underline"
          >
            {title}
          </Link>
        ) : (
          <p className="truncate text-sm font-semibold">{title}</p>
        )}
        <p className="truncate text-xs text-ink/65">{subtitle}</p>
      </div>
    </header>
  )
}

/** One side's scorers, "⚽ Name 12', 40'", under that team's name; collapsed after a few. */
function Scorers({ goals }: { goals: FeedGoal[] }) {
  if (!goals.length) return null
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
    <ul className="flex w-full flex-col items-center gap-0.5 text-xs text-ink/70">
      {shown.map(([name, gs]) => (
        <li key={name} className="max-w-full truncate">
          <span aria-hidden>⚽ </span>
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

function Scoreboard({ match }: { match: ResultMatch }) {
  const winner = matchWinner(match)
  const pens = match.home_pens != null && match.away_pens != null
  const side = (s: 'home' | 'away') => {
    const team = match[s]
    return (
      <div
        className={cx(
          'flex min-w-0 flex-col items-center gap-2 text-center',
          winner && winner !== s && 'opacity-60',
        )}
      >
        <TeamBadge
          name={team.name}
          shortName={team.short_name}
          color={team.primary_color}
          logoPath={team.logo_path}
          size="lg"
        />
        <span
          className={cx('line-clamp-2 text-sm leading-tight', winner === s ? 'font-bold' : 'font-medium')}
        >
          {team.name}
        </span>
        <Scorers goals={match.goals.filter((g) => g.side === s)} />
      </div>
    )
  }
  return (
    <div className="px-4 sm:px-5">
      <Link
        href={`/matches/${match.id}`}
        aria-label={`${match.home.name} ${match.home_score}, ${match.away.name} ${match.away_score}.${scorersLabel(match)} Open match`}
        className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3 rounded-2xl py-3 hover:bg-ink/[0.02]"
      >
        {side('home')}
        {/* Same height as the badges, so the score stays level with them whatever sits below. */}
        <div className="flex h-16 flex-col items-center justify-center gap-1">
          <span className="font-display text-5xl font-extrabold tabular-nums leading-none">
            {match.home_score}
            <span className="mx-1 text-ink/30">–</span>
            {match.away_score}
          </span>
          {pens ? (
            <span className="text-xs font-bold text-ink/65">
              ({match.home_pens}–{match.away_pens} pens)
            </span>
          ) : (
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink/65">Full time</span>
          )}
        </div>
        {side('away')}
      </Link>
    </div>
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
        <div className="pr-4 pt-4 sm:pr-5">
          <TrustBadge trust={match.trust} />
        </div>
      </div>
      <div className="mt-2">
        <Scoreboard match={match} />
      </div>
      {match.photos.length > 0 && (
        <div className="mt-3 px-2 sm:px-3">
          <PhotoCarousel
            photos={match.photos}
            total={match.photoCount}
            albumHref={`/matches/${match.id}#match-photos`}
            label={`Photos from ${match.home.name} v ${match.away.name}`}
          />
        </div>
      )}
      <footer className="mt-3 flex items-center justify-between gap-3 border-t border-ink/5 px-4 py-2.5 text-sm sm:px-5">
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
  const winner = matchWinner(m)
  const team = (s: 'home' | 'away') => (
    <span
      className={cx(
        'flex min-w-0 items-center gap-2',
        s === 'home' ? 'justify-end text-right' : 'flex-row-reverse justify-end',
        winner && winner !== s && 'text-ink/60',
        winner === s && 'font-bold',
      )}
    >
      <span className="truncate text-sm">{m[s].name}</span>
      <TeamBadge
        name={m[s].name}
        shortName={m[s].short_name}
        color={m[s].primary_color}
        logoPath={m[s].logo_path}
        size="xs"
      />
    </span>
  )
  return (
    <li>
      <Link
        href={`/matches/${m.id}`}
        className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 hover:bg-ink/[0.02] sm:px-5"
      >
        {team('home')}
        <span className="font-display text-xl font-extrabold tabular-nums">
          {m.home_score}–{m.away_score}
          {m.home_pens != null && (
            <span className="ml-1 align-middle text-[10px] font-bold text-ink/65">
              ({m.home_pens}–{m.away_pens}p)
            </span>
          )}
        </span>
        {team('away')}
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
      <ul className="mt-3 flex flex-col divide-y divide-ink/5 border-t border-ink/5">
        {shown.map((m) => (
          <RoundupRow key={m.id} m={m} />
        ))}
      </ul>
      {rest.length > 0 && (
        <details className="group border-t border-ink/5">
          <summary className="cursor-pointer list-none px-4 py-2.5 text-sm font-semibold text-ink/70 hover:text-ink sm:px-5 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">
              Show {rest.length} more result{rest.length === 1 ? '' : 's'}
            </span>
            <span className="hidden group-open:inline">Show fewer</span>
          </summary>
          <ul className="flex flex-col divide-y divide-ink/5 border-t border-ink/5">
            {rest.map((m) => (
              <RoundupRow key={m.id} m={m} />
            ))}
          </ul>
        </details>
      )}
      {slug && (
        <footer className="border-t border-ink/5 px-4 py-2.5 text-sm sm:px-5">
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
