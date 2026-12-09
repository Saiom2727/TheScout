import Link from 'next/link'
import { Crown, Footprints, Goal, Shield, Star, Swords, Trophy } from 'lucide-react'
import type { TournamentAwards } from '@/lib/sports/awards'
import type { PlayerStatRow } from '@/lib/sports/standings'
import type { TeamLite } from '@/lib/sports/types'
import { TeamBadge } from '@/ui/team-badge'

/** Shown at the top of a concluded tournament: champion + award cards. */
export function AwardsSummary({
  champion,
  awards,
  teams,
}: {
  champion: TeamLite | null
  awards: TournamentAwards
  teams: Map<string, TeamLite>
}) {
  const perGame = awards.played ? (awards.goals / awards.played).toFixed(1) : '0'
  return (
    <section aria-label="Tournament summary" className="flex flex-col gap-4">
      {champion && (
        <div
          className="relative isolate flex items-center gap-5 overflow-hidden rounded-3xl bg-ink p-6 text-white sm:p-8"
          style={{ boxShadow: `inset 0 6px 0 ${champion.primary_color}` }}
        >
          <div
            className="pointer-events-none absolute inset-0 -z-10 opacity-40"
            style={{
              background: `radial-gradient(70% 140% at 0% 0%, ${champion.primary_color}, transparent 70%)`,
            }}
          />
          <TeamBadge
            name={champion.name}
            shortName={champion.short_name}
            color={champion.primary_color}
            size="xl"
          />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-volt">
              <Trophy className="size-4" aria-hidden /> Champions
            </p>
            <Link
              href={`/teams/${champion.slug}`}
              className="block font-display text-4xl font-extrabold uppercase italic leading-none hover:underline sm:text-5xl"
            >
              {champion.name}
            </Link>
            {awards.runnerUp && (
              <p className="mt-2 text-sm text-white/75">Runners-up: {awards.runnerUp.name}</p>
            )}
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <PlayerAward
          icon={<Crown className="size-4" aria-hidden />}
          title="Golden Boot"
          rows={awards.goldenBoot}
          value={(r) => r.goals}
          unit="goals"
          teams={teams}
          highlight
        />
        <PlayerAward
          icon={<Footprints className="size-4" aria-hidden />}
          title="Most assists"
          rows={awards.topAssists}
          value={(r) => r.assists}
          unit="assists"
          teams={teams}
        />
        {awards.mostMotm.length > 0 && (
          <PlayerAward
            icon={<Star className="size-4" aria-hidden />}
            title="Most player-of-the-match awards"
            rows={awards.mostMotm}
            value={(r) => r.motm}
            unit="awards"
            teams={teams}
          />
        )}
        {awards.bestAttack && (
          <TeamAwardCard
            icon={<Swords className="size-4" aria-hidden />}
            title="Best attack"
            team={awards.bestAttack.team}
            text={`${awards.bestAttack.value} goals in ${awards.bestAttack.played} games`}
          />
        )}
        {awards.bestDefence && (
          <TeamAwardCard
            icon={<Shield className="size-4" aria-hidden />}
            title="Best defence"
            team={awards.bestDefence.team}
            text={`${awards.bestDefence.value} conceded in ${awards.bestDefence.played} games`}
          />
        )}
        <Card icon={<Goal className="size-4" aria-hidden />} title="In numbers">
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
                <dt className="text-[10px] font-bold uppercase tracking-widest text-ink/65">{k}</dt>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </section>
  )
}

function Card({
  icon,
  title,
  children,
  dark,
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
  dark?: boolean
}) {
  return (
    <div className={dark ? 'rounded-3xl bg-volt p-5' : 'rounded-3xl bg-white p-5 ring-1 ring-ink/5'}>
      <h3 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-ink/70">
        {icon} {title}
      </h3>
      {children}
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
}: {
  icon: React.ReactNode
  title: string
  rows: PlayerStatRow[]
  value: (r: PlayerStatRow) => number
  unit: string
  teams: Map<string, TeamLite>
  highlight?: boolean
}) {
  return (
    <Card icon={icon} title={title} dark={highlight}>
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
                      color={team.primary_color}
                      size="xs"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate font-display text-xl font-extrabold uppercase">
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
}: {
  icon: React.ReactNode
  title: string
  team: TeamLite
  text: string
}) {
  return (
    <Card icon={icon} title={title}>
      <div className="flex items-center gap-3">
        <TeamBadge name={team.name} shortName={team.short_name} color={team.primary_color} size="md" />
        <div className="min-w-0">
          <p className="truncate font-display text-xl font-extrabold uppercase">{team.name}</p>
          <p className="text-sm text-ink/70">{text}</p>
        </div>
      </div>
    </Card>
  )
}
