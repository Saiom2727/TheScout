import Link from 'next/link'
import { avatarUrl } from '@/lib/avatar'
import type { MatchRow, TeamLite } from '@/lib/sports/types'
import { cx } from '@/ui/cx'
import { Fabric } from '@/ui/fabric'
import { fitWords, kitOf, matchKits, numberStyle, printStyle, type Kit } from '@/ui/kit'
import { TeamBadge } from '@/ui/team-badge'

const kitsOf = (m: Pick<MatchRow, 'home' | 'away'>) => matchKits(kitOf(m.home), kitOf(m.away))
const hasPens = (m: MatchRow) => m.home_pens != null && m.away_pens != null
export const isScored = (m: MatchRow) => m.status === 'live' || m.status === 'finished'

/** One result in a list: both shirts side by side with the names and scores printed on. */
export function MatchStrip({ match, className }: { match: MatchRow; className?: string }) {
  const [homeKit, awayKit] = kitsOf(match)
  const side = (s: 'home' | 'away') => {
    const kit = s === 'home' ? homeKit : awayKit
    const pens = hasPens(match) ? match[`${s}_pens`] : null
    return (
      <div className={cx('flex min-w-0 items-center', s === 'home' ? 'pl-7 pr-2' : 'pl-2 pr-7 text-right')}>
        <div className={cx('flex min-w-0 flex-1 items-center gap-1.5', s === 'away' && 'flex-row-reverse')}>
          <span className="min-w-0 flex-1">
            <span
              className={cx(
                'line-clamp-2 w-fit max-w-full font-bold leading-[1.15] tracking-tight [overflow-wrap:anywhere]',
                s === 'away' && 'ml-auto',
              )}
              style={{
                ...printStyle(kit),
                fontSize: fitWords(
                  match[s].name,
                  `50cqw - 2.8rem - ${isScored(match) ? 9.5 * String(match[`${s}_score`]).length : 0}cqw`,
                  '15px',
                ),
              }}
            >
              {match[s].name}
            </span>
          </span>
          {isScored(match) && (
            <span className="shrink-0 font-display text-[clamp(1.75rem,14.5cqw,3rem)] font-black leading-none tabular-nums">
              <span style={numberStyle(kit)}>{match[`${s}_score`]}</span>
              {pens != null && (
                <span
                  className="ml-1 align-top text-xs font-bold tracking-normal"
                  style={printStyle(kit, '0.15em')}
                >
                  ({pens})
                </span>
              )}
            </span>
          )}
        </div>
      </div>
    )
  }
  return (
    <Fabric
      color={homeKit}
      away={awayKit}
      className={cx('@container grid h-[5.5rem] grid-cols-2 pt-1', className)}
    >
      {side('home')}
      {side('away')}
    </Fabric>
  )
}

/** The big one: giant scores across both shirts, team names above. `middle` replaces the score before kick-off. */
export function MatchPanel({
  match,
  middle,
  linkTeams = false,
  flip = false,
  className,
}: {
  match: MatchRow
  middle?: React.ReactNode
  linkTeams?: boolean
  /** Each score drops into place on load, and again when it changes. */
  flip?: boolean
  className?: string
}) {
  const [homeKit, awayKit] = kitsOf(match)
  const digits = Math.max(String(match.home_score).length, String(match.away_score).length)
  return (
    <Fabric color={homeKit} away={awayKit} className={cx('@container', className)}>
      <div className="mx-auto grid max-w-5xl grid-cols-2 pt-6 sm:pt-8">
        <PanelTeam team={match.home} link={linkTeams} kit={homeKit} />
        <PanelTeam team={match.away} link={linkTeams} kit={awayKit} right />
      </div>
      {middle ? (
        <div className="grid min-h-44 place-items-center pb-6 sm:min-h-56">
          <div className="bg-[#0b0b0c] px-5 py-3 font-display text-4xl font-extrabold leading-none text-white sm:text-5xl">
            {middle}
          </div>
        </div>
      ) : (
        <p
          className="mx-auto grid max-w-5xl grid-cols-2 pb-[4cqw] pt-[3cqw] text-center font-display font-black leading-[0.86] tabular-nums sm:pb-8 sm:pt-4"
          style={{ fontSize: digits > 1 ? 'min(32cqw, 14rem)' : 'min(54cqw, 19rem)' }}
          aria-label={linkTeams ? `Score ${match.home_score} to ${match.away_score}` : undefined}
        >
          {/* Keyed by the score, so a goal in a live match flips only that side. */}
          <span key={`h${match.home_score}`} className={cx(flip && 'plate-flip')}>
            <span style={numberStyle(homeKit)}>{match.home_score}</span>
          </span>
          <span
            key={`a${match.away_score}`}
            className={cx(flip && 'plate-flip')}
            style={{ animationDelay: flip ? '0.15s' : undefined }}
          >
            <span style={numberStyle(awayKit)}>{match.away_score}</span>
          </span>
        </p>
      )}
    </Fabric>
  )
}

function PanelTeam({
  team,
  link,
  kit,
  right = false,
}: {
  team: TeamLite
  link: boolean
  kit: Kit
  right?: boolean
}) {
  const cls = cx(
    'flex min-w-0 items-start gap-2.5 text-lg font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-2xl',
    right ? 'flex-row-reverse pl-2 pr-9 text-right' : 'pl-9 pr-2',
  )
  const inner = (
    <>
      {/* Only an uploaded logo: the shirt already carries the team's colour. */}
      {avatarUrl(team.logo_path) && (
        <TeamBadge name={team.name} logoPath={team.logo_path} size="sm" className="sm:size-11" />
      )}
      <span className="min-w-0" style={printStyle(kit)}>
        {team.name}
      </span>
    </>
  )
  return link ? (
    <Link href={`/teams/${team.slug}`} className={cx(cls, 'hover:underline')}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  )
}
