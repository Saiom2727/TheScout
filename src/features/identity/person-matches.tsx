import { IntentLink as Link } from '@/ui/link'
import { MatchCard } from '@/features/matches/match-card'
import type { MatchRow } from '@/lib/sports/types'
import { EmptyState, SectionTitle } from '@/ui/misc'
import type { MatchInvolvement } from './queries'

export type MatchesTab = 'involved' | 'squad'

const TABS: { key: MatchesTab; label: string; about: string }[] = [
  {
    key: 'involved',
    label: 'Involved',
    about: 'Matches where they scored, assisted, were booked or were named player of the match.',
  },
  {
    key: 'squad',
    label: 'Team while in squad',
    about: "Their team's results while they were in the squad. They may not have played in every one.",
  },
]

const SHOWN = 10

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

/** Short chips for what the person did in one match. */
function involvementChips(i: MatchInvolvement) {
  const out: { text: string; cls: string }[] = []
  if (i.motm) out.push({ text: 'Player of the match', cls: 'bg-volt text-ink' })
  if (i.goals) out.push({ text: plural(i.goals, 'goal'), cls: 'bg-ink text-white' })
  if (i.assists) out.push({ text: plural(i.assists, 'assist'), cls: 'bg-ink/10 text-ink' })
  if (i.ownGoals) out.push({ text: plural(i.ownGoals, 'own goal'), cls: 'bg-ink/5 text-ink/75' })
  if (i.penMisses)
    out.push({ text: plural(i.penMisses, 'missed penalty', 'missed penalties'), cls: 'bg-ink/5 text-ink/75' })
  if (i.yellow) out.push({ text: plural(i.yellow, 'yellow card'), cls: 'bg-amber-100 text-amber-900' })
  if (i.red) out.push({ text: plural(i.red, 'red card'), cls: 'bg-red-100 text-red-800' })
  return out
}

function Item({ match, involvement }: { match: MatchRow; involvement?: MatchInvolvement }) {
  const chips = involvement ? involvementChips(involvement) : []
  return (
    <li className="flex flex-col gap-1.5">
      <MatchCard match={match} showCompetition />
      {chips.length > 0 && (
        <ul aria-label="Their part" className="flex flex-wrap gap-1.5 px-2">
          {chips.map((c) => (
            <li key={c.text} className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${c.cls}`}>
              {c.text}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

function List({ items }: { items: { match: MatchRow; involvement?: MatchInvolvement }[] }) {
  const first = items.slice(0, SHOWN)
  const rest = items.slice(SHOWN)
  return (
    <>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {first.map((it) => (
          <Item key={it.match.id} {...it} />
        ))}
      </ul>
      {rest.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-bold text-ink/75 hover:text-ink">
            Show {rest.length} more
          </summary>
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {rest.map((it) => (
              <Item key={it.match.id} {...it} />
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

/** Profile "Matches" section with Involved / Team while in squad tabs (URL `?matches=`). */
export function PersonMatches({
  handle,
  tab,
  stats,
  involved,
  squad,
}: {
  handle: string
  tab: MatchesTab
  stats?: string
  involved: { match: MatchRow; involvement: MatchInvolvement }[]
  squad: MatchRow[]
}) {
  const active = TABS.find((t) => t.key === tab)!
  const count = tab === 'involved' ? involved.length : squad.length
  return (
    <section id="matches" className="scroll-mt-20">
      <SectionTitle count={count}>Matches</SectionTitle>
      <nav aria-label="Match history" className="mb-2 flex flex-wrap gap-1.5">
        {TABS.map((t) => {
          const q = new URLSearchParams({ ...(stats ? { stats } : {}), matches: t.key })
          return (
            <Link
              key={t.key}
              href={`/u/${handle}?${q}#matches`}
              scroll={false}
              aria-current={t.key === tab ? 'true' : undefined}
              className={
                t.key === tab
                  ? 'rounded-full bg-ink px-3 py-1 text-xs font-bold uppercase tracking-wider text-white'
                  : 'rounded-full bg-ink/5 px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink/75 hover:bg-ink/10'
              }
            >
              {t.label}
            </Link>
          )
        })}
      </nav>
      <p className="mb-4 text-sm text-ink/65">{active.about}</p>
      {tab === 'involved' ? (
        involved.length ? (
          <List items={involved} />
        ) : (
          <EmptyState title="No goals, assists, cards or awards logged yet" />
        )
      ) : squad.length ? (
        <List items={squad.map((match) => ({ match }))} />
      ) : (
        <EmptyState title="No results for their teams while in the squad yet" />
      )}
    </section>
  )
}
