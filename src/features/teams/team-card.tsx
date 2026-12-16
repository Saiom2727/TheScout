import { MapPin, Settings, Users } from 'lucide-react'
import { IntentLink as Link } from '@/ui/link'
import { readableOn } from '@/ui/color'
import { TeamBadge } from '@/ui/team-badge'

export type TeamCardData = {
  id: string
  slug: string
  name: string
  short_name: string | null
  primary_color: string
  logo_path?: string | null
  city?: string | null
  age_group?: string | null
  players?: { count: number }[]
}

/** Team card painted in the team's colour, with a kit-style sash across it. */
export function TeamCard({ team: t, manage }: { team: TeamCardData; manage?: boolean }) {
  const ink = readableOn(t.primary_color)
  const players = t.players?.[0]?.count
  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5 transition-transform hover:-translate-y-1 hover:ring-ink/15">
      <div
        className="theme-fixed relative h-24"
        style={{
          backgroundColor: t.primary_color,
          backgroundImage: `linear-gradient(115deg, transparent 0 46%, ${ink}22 46% 58%, transparent 58%)`,
        }}
      >
        {t.age_group && (
          <span
            className="absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold"
            style={{ background: `${ink}1f`, color: ink }}
          >
            {t.age_group}
          </span>
        )}
      </div>
      <div className="-mt-9 flex flex-1 flex-col gap-2 px-4 pb-4">
        <TeamBadge
          name={t.name}
          shortName={t.short_name}
          color={t.primary_color}
          logoPath={t.logo_path}
          size="lg"
          className="relative ring-4 ring-white"
        />
        <Link
          href={`/teams/${t.slug}`}
          className="font-display text-xl font-extrabold uppercase italic leading-none tracking-tight after:absolute after:inset-0 group-hover:underline"
        >
          {t.name}
        </Link>
        <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink/65">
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
            className="relative z-10 mt-1 inline-flex items-center gap-1 self-start rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-white"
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
  'id, slug, name, short_name, primary_color, logo_path, city, age_group, players:team_memberships(count)'

/** Count only active players in the embedded `players` count. */
export function activePlayersOnly<Q extends { eq: (c: string, v: string) => Q }>(q: Q): Q {
  return q.eq('players.status', 'active').eq('players.role', 'player')
}
