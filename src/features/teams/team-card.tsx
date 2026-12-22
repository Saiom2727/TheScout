import { MapPin, Settings, Users } from 'lucide-react'
import { IntentLink as Link } from '@/ui/link'
import { Fabric } from '@/ui/fabric'
import { fitWords, kitOf, printStyle } from '@/ui/kit'
import { TeamBadge } from '@/ui/team-badge'

export type TeamCardData = {
  id: string
  slug: string
  name: string
  short_name: string | null
  primary_color: string
  secondary_color: string
  kit_pattern: string
  logo_path?: string | null
  city?: string | null
  age_group?: string | null
  players?: { count: number }[]
}

/** Team card: the name printed on the team's shirt. */
export function TeamCard({ team: t, manage }: { team: TeamCardData; manage?: boolean }) {
  const players = t.players?.[0]?.count
  return (
    <div className="group relative flex h-full flex-col">
      <Fabric color={kitOf(t)} className="@container flex h-32 flex-col justify-end px-7 pb-3 pt-3 sm:h-36">
        {/* Only an uploaded logo: the shirt already carries the team's colour. */}
        {t.logo_path && (
          <TeamBadge name={t.name} logoPath={t.logo_path} size="md" className="absolute left-7 top-4" />
        )}
        {t.age_group && (
          <span className="absolute right-7 top-4 text-[13px] font-bold" style={printStyle(kitOf(t))}>
            {t.age_group}
          </span>
        )}
        <Link
          href={`/teams/${t.slug}`}
          className="line-clamp-2 self-start font-display font-extrabold leading-[1.12] [overflow-wrap:anywhere] after:absolute after:inset-0 after:z-[2] group-hover:underline"
          style={{ ...printStyle(kitOf(t)), fontSize: fitWords(t.name, '100cqw', '1.5rem') }}
        >
          {t.name}
        </Link>
      </Fabric>
      <div className="flex flex-1 flex-col gap-2 pt-2">
        <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-ink/65">
          {t.city && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden /> {t.city}
            </span>
          )}
          {players !== undefined && (
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5" aria-hidden /> {players} {players === 1 ? 'player' : 'players'}
            </span>
          )}
        </div>
        {manage && (
          <Link
            href={`/teams/${t.slug}/manage`}
            className="relative z-10 mt-1 inline-flex items-center gap-1 self-start bg-ink px-3 py-1.5 text-xs font-bold text-white"
            aria-label={`Manage ${t.name}`}
          >
            <Settings className="size-3.5" aria-hidden /> Manage
          </Link>
        )}
      </div>
    </div>
  )
}

/** Select for TeamCard (players = active players on the roster). */
export const TEAM_CARD_SELECT =
  'id, slug, name, short_name, primary_color, secondary_color, kit_pattern, logo_path, city, age_group, players:team_memberships(count)'

/** Count only active players in the embedded `players` count. */
export function activePlayersOnly<Q extends { eq: (c: string, v: string) => Q }>(q: Q): Q {
  return q.eq('players.status', 'active').eq('players.role', 'player')
}
