import { notFound } from 'next/navigation'
import { GitBranch } from 'lucide-react'
import type { MatchRow } from '@/lib/sports/types'
import { createClient } from '@/lib/supabase/server'
import { getEditionBySlug } from '@/features/competitions/queries'
import { MATCH_SELECT, MatchCard } from '@/features/matches/match-card'
import { EmptyState } from '@/ui/misc'

function roundName(round: number, size: number) {
  const left = size / 2 ** (round - 1)
  return left === 2
    ? 'Final'
    : left === 4
      ? 'Semi-finals'
      : left === 8
        ? 'Quarter-finals'
        : `Round of ${left}`
}

export default async function BracketPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  if (!e.bracket_size) {
    return (
      <EmptyState
        icon={<GitBranch className="size-6" />}
        title="No bracket yet"
        hint="The organiser draws it once teams are entered."
      />
    )
  }
  const supabase = await createClient()
  const { data } = await supabase
    .from('matches')
    .select(`${MATCH_SELECT}, bracket_round, bracket_slot`)
    .eq('edition_id', e.id)
    .not('bracket_round', 'is', null)
  const matches = (data ?? []) as unknown as (MatchRow & { bracket_round: number; bracket_slot: number })[]
  const rounds = Math.round(Math.log2(e.bracket_size))

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-4">
      <div className="grid min-w-max auto-cols-[280px] grid-flow-col gap-6">
        {Array.from({ length: rounds }, (_, i) => i + 1).map((r) => {
          const slots = e.bracket_size! / 2 ** r
          return (
            <section key={r} aria-label={roundName(r, e.bracket_size!)}>
              <h2 className="mb-3 font-display text-lg font-extrabold uppercase">
                {roundName(r, e.bracket_size!)}
              </h2>
              <ol
                className="flex flex-col justify-around gap-3"
                style={{ minHeight: `${(e.bracket_size! / 2) * 7}rem` }}
              >
                {Array.from({ length: slots }, (_, k) => {
                  const m = matches.find((x) => x.bracket_round === r && x.bracket_slot === k)
                  return (
                    <li key={k}>
                      {m ? (
                        <MatchCard match={m} />
                      ) : (
                        <div className="rounded-3xl border-2 border-dashed border-ink/10 p-4 text-sm text-ink/65">
                          {r === 1 ? 'Bye' : 'Waiting for winners'}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
          )
        })}
      </div>
    </div>
  )
}
