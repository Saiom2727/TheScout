import { IntentLink as Link } from '@/ui/link'
import { Trophy } from 'lucide-react'
import type { Title } from './queries'

/** Trophy cabinet: one row per tournament won. Renders nothing without titles. */
export function TitlesList({ titles, teamNames }: { titles: Title[]; teamNames?: Map<string, string> }) {
  if (titles.length === 0) return null
  return (
    <section aria-labelledby="titles-title" className="rounded-3xl bg-ink p-5 text-white">
      <h2 id="titles-title" className="flex items-center gap-2 font-display text-xl font-extrabold uppercase">
        <Trophy className="size-5 text-volt" aria-hidden />
        {titles.length === 1 ? '1 tournament win' : `${titles.length} tournament wins`}
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {titles.map((t) => (
          <li key={t.id}>
            <Link
              href={`/tournaments/${t.slug}`}
              className="flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2 hover:bg-white/15"
            >
              <span
                className="grid size-9 shrink-0 place-items-center rounded-full bg-volt text-ink"
                aria-hidden
              >
                <Trophy className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{t.competition?.name ?? 'Tournament'}</span>
                <span className="block text-xs font-bold uppercase tracking-wider text-white/70">
                  {[t.season_label, t.champion_team_id && teamNames?.get(t.champion_team_id)]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
