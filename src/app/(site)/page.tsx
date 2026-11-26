import { CalendarCheck2, ShieldCheck, Trophy, UsersRound } from 'lucide-react'
import { getViewer } from '@/lib/auth/viewer'
import { Card } from '@/ui/brand'
import { ButtonLink } from '@/ui/button'
import { TeamBadge } from '@/ui/team-badge'

const PILLARS = [
  {
    icon: UsersRound,
    title: 'Your sporting identity',
    body: 'One profile for every team you play for or coach.',
  },
  {
    icon: Trophy,
    title: 'Tournaments & leagues',
    body: 'Fixtures, tables and top scorers that update themselves.',
  },
  {
    icon: CalendarCheck2,
    title: 'Live match centre',
    body: 'Lineups, goals and cards logged pitch-side, live for everyone.',
  },
  { icon: ShieldCheck, title: 'Verified stats', body: 'Numbers confirmed by both sides, not just typed in.' },
]

export default async function HomePage() {
  const viewer = await getViewer()

  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-volt/20 blur-3xl" />
        <div className="relative mx-auto flex max-w-6xl flex-col gap-8 px-4 py-14 sm:px-6 sm:py-20">
          <p className="font-display text-sm font-bold uppercase tracking-[0.3em] text-volt">
            {viewer ? 'You’re in' : 'Football’s social network'}
          </p>
          <h1 className="max-w-3xl font-display text-5xl font-extrabold uppercase italic leading-[0.9] tracking-tight sm:text-7xl">
            Every match. <br />
            <span className="text-volt">Every player.</span>
          </h1>
          <p className="max-w-lg text-lg text-white/65">
            Teams, matches and verified stats, with the social side built in. Follow players and clubs; see
            results the moment they happen.
          </p>
          <div className="flex flex-wrap gap-3">
            {viewer ? (
              <ButtonLink href="/account" variant="volt" size="lg">
                Your account
              </ButtonLink>
            ) : (
              <>
                <ButtonLink href="/sign-up" variant="volt" size="lg">
                  Create your account
                </ButtonLink>
                <ButtonLink href="/log-in" variant="outlineLight" size="lg">
                  Log in
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight">What’s coming</h2>
          <span className="rounded-full bg-volt px-3 py-1 text-xs font-bold uppercase tracking-wider">
            V2 in development
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map(({ icon: Icon, title, body }) => (
            <Card key={title} className="p-5">
              <span className="mb-4 grid size-11 place-items-center rounded-2xl bg-ink text-volt">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="font-display text-xl font-extrabold uppercase leading-tight">{title}</h3>
              <p className="mt-1 text-sm text-ink/65">{body}</p>
            </Card>
          ))}
        </div>

        <Card className="mt-8 flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center">
          <div className="flex -space-x-2">
            <TeamBadge name="Riverside FC" color="#2563eb" />
            <TeamBadge name="Northside United" color="#e11d48" />
            <TeamBadge name="Kingsway Academy" color="#d4ff3a" />
          </div>
          <p className="text-sm text-ink/70">
            Running a tournament? Hosts are first in line: register teams and players, schedule fixtures and
            log results live.
          </p>
        </Card>
      </section>
    </>
  )
}
