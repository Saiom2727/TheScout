import { IntentLink as Link } from '@/ui/link'
import { Crown, Footprints, Goal, Share2, Shield, Star, Swords, Trophy } from 'lucide-react'
import type { TournamentAwards } from '@/lib/sports/awards'
import type { PlayerStatRow } from '@/lib/sports/standings'
import type { TeamLite } from '@/lib/sports/types'
import { Fabric } from '@/ui/fabric'
import { fitWords, kitOf, printStyle } from '@/ui/kit'
import { TeamBadge } from '@/ui/team-badge'

/** Shown at the top of a concluded tournament: champion + award cards. */
export function AwardsSummary({
  champion,
  awards,
  teams,
  shareBase,
}: {
  champion: TeamLite | null
  awards: TournamentAwards
  teams: Map<string, TeamLite>
  /** e.g. /share/tournament/<slug>: adds a Share card link to every award. */
  shareBase?: string
}) {
  const share = (key: string, label: string) =>
    shareBase ? { href: `${shareBase}/${key}`, label } : undefined
  const perGame = awards.played ? (awards.goals / awards.played).toFixed(1) : '0'
  return (
    <section aria-label="Tournament summary" className="flex flex-col gap-4">
      {champion && (
        <Fabric color={kitOf(champion)} className="@container flex items-center gap-5 px-9 py-8 sm:py-12">
          {champion.logo_path && (
            <TeamBadge
              name={champion.name}
              shortName={champion.short_name}
              color={kitOf(champion)}
              logoPath={champion.logo_path}
              size="xl"
            />
          )}
          <div className="min-w-0" style={printStyle(kitOf(champion), '0.75rem')}>
            <p className="flex items-center gap-1.5 text-base font-bold">
              <Trophy className="size-4" aria-hidden /> Champions
            </p>
            <Link
              href={`/teams/${champion.slug}`}
              className="block font-display font-black leading-[0.95] hover:underline"
              style={{
                fontSize: fitWords(
                  champion.name,
                  champion.logo_path ? '100cqw - 7.25rem' : '100cqw',
                  'min(13cqw, 5rem)',
                ),
              }}
            >
              {champion.name}
            </Link>
            {awards.runnerUp && (
              <p className="mt-2 text-sm font-semibold">Runners-up: {awards.runnerUp.name}</p>
            )}
            {shareBase && (
              <Link
                href={`${shareBase}/champion`}
                aria-label="Share card: Champions"
                className="mt-4 inline-flex items-center gap-1.5 relative z-[2] bg-[#0b0b0c] px-4 py-2 text-sm font-bold text-white"
              >
                <Share2 className="size-4" aria-hidden /> Share card
              </Link>
            )}
          </div>
        </Fabric>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <PlayerAward
          icon={<Crown className="size-4" aria-hidden />}
          title="Golden Boot"
          rows={awards.goldenBoot}
          value={(r) => r.goals}
          unit="goals"
          teams={teams}
          highlight
          share={share('golden-boot', 'Golden Boot')}
        />
        <PlayerAward
          icon={<Footprints className="size-4" aria-hidden />}
          title="Most assists"
          rows={awards.topAssists}
          value={(r) => r.assists}
          unit="assists"
          teams={teams}
          share={share('assists', 'Most assists')}
        />
        {awards.mostMotm.length > 0 && (
          <PlayerAward
            icon={<Star className="size-4" aria-hidden />}
            title="Most player-of-the-match awards"
            rows={awards.mostMotm}
            value={(r) => r.motm}
            unit="awards"
            teams={teams}
            share={share('motm', 'Most player-of-the-match awards')}
          />
        )}
        {awards.bestAttack && (
          <TeamAwardCard
            icon={<Swords className="size-4" aria-hidden />}
            title="Best attack"
            team={awards.bestAttack.team}
            text={`${awards.bestAttack.value} goals in ${awards.bestAttack.played} games`}
            share={share('attack', 'Best attack')}
          />
        )}
        {awards.bestDefence && (
          <TeamAwardCard
            icon={<Shield className="size-4" aria-hidden />}
            title="Best defence"
            team={awards.bestDefence.team}
            text={`${awards.bestDefence.value} conceded in ${awards.bestDefence.played} games`}
            share={share('defence', 'Best defence')}
          />
        )}
        <Card
          icon={<Goal className="size-4" aria-hidden />}
          title="In numbers"
          share={share('numbers', 'In numbers')}
        >
          <dl className="grid grid-cols-3 text-center">
            {(
              [
                ['Matches', awards.played],
                ['Goals', awards.goals],
                ['Per game', perGame],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dd className="font-display text-3xl font-extrabold tabular-nums">{v}</dd>
                <dt className="text-xs font-medium text-ink/65">{k}</dt>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </section>
  )
}

type Share = { href: string; label: string } | undefined

function Card({
  icon,
  title,
  children,
  dark,
  share,
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
  dark?: boolean
  share?: Share
}) {
  return (
    <div
      className={
        dark ? 'flex flex-col bg-ink/5 p-5' : 'flex flex-col rounded-3xl bg-white p-5 ring-1 ring-ink/10'
      }
    >
      <h3 className="mb-3 flex items-center gap-1.5 text-xs font-medium text-ink/70">
        {icon} {title}
      </h3>
      <div className="flex-1">{children}</div>
      {share && (
        <Link
          href={share.href}
          aria-label={`Share card: ${share.label}`}
          className={
            'mt-4 inline-flex items-center gap-1.5 self-start px-3 py-1.5 text-xs font-bold ' +
            (dark ? 'bg-ink text-white hover:bg-ink-2' : 'bg-ink/5 text-ink hover:bg-ink/10')
          }
        >
          <Share2 className="size-3.5" aria-hidden /> Share card
        </Link>
      )}
    </div>
  )
}

function PlayerAward({
  icon,
  title,
  rows,
  value,
  unit,
  teams,
  highlight,
  share,
}: {
  icon: React.ReactNode
  title: string
  rows: PlayerStatRow[]
  value: (r: PlayerStatRow) => number
  unit: string
  teams: Map<string, TeamLite>
  highlight?: boolean
  share?: Share
}) {
  return (
    <Card icon={icon} title={title} dark={highlight} share={rows.length ? share : undefined}>
      {rows.length === 0 ? (
        <p className="text-sm text-ink/65">Not enough logged to award this.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {rows.slice(0, 3).map((r) => {
              const team = teams.get(r.teamId)
              return (
                <li key={r.membershipId} className="flex items-center gap-2">
                  {team && (
                    <TeamBadge
                      name={team.name}
                      shortName={team.short_name}
                      color={kitOf(team)}
                      logoPath={team.logo_path}
                      size="xs"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate font-display text-xl font-extrabold">
                    {r.name}
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-sm font-semibold">
            {value(rows[0]!)} {unit}
            {rows.length > 1 && ` each (shared by ${rows.length})`}
          </p>
        </>
      )}
    </Card>
  )
}

function TeamAwardCard({
  icon,
  title,
  team,
  text,
  share,
}: {
  icon: React.ReactNode
  title: string
  team: TeamLite
  text: string
  share?: Share
}) {
  return (
    <Card icon={icon} title={title} share={share}>
      <div className="flex items-center gap-3">
        <TeamBadge
          name={team.name}
          shortName={team.short_name}
          color={kitOf(team)}
          logoPath={team.logo_path}
          size="md"
        />
        <div className="min-w-0">
          <p className="truncate font-display text-xl font-extrabold">{team.name}</p>
          <p className="text-sm text-ink/70">{text}</p>
        </div>
      </div>
    </Card>
  )
}
