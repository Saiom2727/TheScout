import type { Metadata } from 'next'
import Form from 'next/form'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { requireMe } from '@/lib/auth/viewer'
import { avatarUrl } from '@/lib/avatar'
import { env } from '@/lib/env'
import { formatTime } from '@/lib/format-time'
import { zonedLocalToUtc } from '@/lib/time'
import { searchTeams } from '@/features/notifications/actions'
import type { PosterCardData } from '@/features/share/render'
import { ShareStudio } from '@/features/share/studio'
import { getMyManagedTeams, getTeamForPoster } from '@/features/teams/queries'
import { ButtonLink } from '@/ui/button'
import { Field, SelectField, SubmitButton, SuggestField } from '@/ui/form'
import { kitOf } from '@/ui/kit'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Match poster' }

type Search = Promise<Record<string, string | string[] | undefined>>

/**
 * Poster for a friendly that hasn't been played. Friendlies are only saved once
 * there is a result, so nothing is stored here: the details live in the URL.
 */
export default async function FriendlyPosterPage({ searchParams }: { searchParams: Search }) {
  const search = await searchParams
  const param = (key: string, max: number) => {
    const v = search[key]
    return typeof v === 'string' ? v.trim().slice(0, max) : ''
  }
  const q = {
    team: param('team', 100),
    opponent: param('opponent', 60),
    side: param('side', 4),
    date: param('date', 10),
    time: param('time', 5),
    venue: param('venue', 120),
  }
  const back = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString()
  await requireMe(`/friendlies/poster${back ? `?${back}` : ''}`)
  const teams = await getMyManagedTeams()
  const mine = teams.find((t) => t.slug === q.team)

  if (mine && q.opponent) {
    const found = await getTeamForPoster(q.opponent)
    if (found?.id !== mine.id) {
      const us = {
        name: mine.name,
        short: mine.short_name ?? mine.name.slice(0, 3).toUpperCase(),
        color: kitOf(mine),
        logo: avatarUrl(mine.logo_path),
      }
      const them = found
        ? {
            name: found.name,
            short: found.short_name ?? found.name.slice(0, 3).toUpperCase(),
            color: kitOf(found),
            logo: avatarUrl(found.logo_path),
          }
        : { name: q.opponent, short: q.opponent.slice(0, 3).toUpperCase(), color: '#0b0b0c', logo: null }
      // Printed exactly as typed, so any fixed timezone will do.
      const day = zonedLocalToUtc(`${q.date}T12:00`, 'UTC')
      const data: PosterCardData = {
        kind: 'poster',
        competition: 'Friendly',
        round: null,
        day: day && formatTime(day, 'day', 'UTC'),
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(q.time) ? q.time : null,
        venue: q.venue || null,
        home: q.side === 'away' ? them : us,
        away: q.side === 'away' ? us : them,
        url: `${env.NEXT_PUBLIC_SITE_URL}/teams/${mine.slug}`,
      }
      return (
        <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
          <Link
            href={`/friendlies/poster?team=${mine.slug}`}
            className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
          >
            <ChevronLeft className="size-4" aria-hidden /> New poster
          </Link>
          <PageHeading title="Match poster" kicker={`${data.home.name} v ${data.away.name}`} />
          <ShareStudio data={data} fileName={`scout-matchday-${mine.slug}`} />
        </div>
      )
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
      <PageHeading title="Match poster" kicker="Friendly" />
      {teams.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-3xl bg-white p-6 ring-1 ring-ink/10">
          <p className="text-sm text-ink/75">You need a team you run before you can make its posters.</p>
          <ButtonLink href="/teams/new">Create a team</ButtonLink>
        </div>
      ) : (
        <Form
          action="/friendlies/poster"
          className="flex flex-col gap-4 rounded-3xl bg-white p-5 ring-1 ring-ink/10 sm:p-6"
        >
          {mine && q.side && (
            <p role="alert" className="text-sm font-semibold text-live">
              {q.opponent ? 'Pick a different opponent.' : 'Enter an opponent.'}
            </p>
          )}
          <SelectField label="Your team" name="team" defaultValue={mine?.slug}>
            {teams.map((t) => (
              <option key={t.id} value={t.slug}>
                {t.name}
              </option>
            ))}
          </SelectField>
          <SuggestField
            label="Opponent"
            name="opponent"
            search={searchTeams}
            square
            emptyText="Not on The Scout. The name you typed goes on the poster."
            placeholder="Start typing a team name"
            hint="Pick a team to use its colours and logo, or just type a name."
          />
          <SelectField label="You are" name="side" defaultValue={q.side === 'away' ? 'away' : 'home'}>
            <option value="home">Home</option>
            <option value="away">Away</option>
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" name="date" type="date" required defaultValue={q.date} />
            <Field label="Kick-off" name="time" type="time" defaultValue={q.time} />
          </div>
          <Field
            label="Venue (optional)"
            name="venue"
            defaultValue={q.venue}
            maxLength={120}
            placeholder="Gachibowli turf"
          />
          <SubmitButton pendingText="Making…">Make poster</SubmitButton>
          <p className="text-sm text-ink/65">
            This only makes the image. Log the friendly after you’ve played to save the result.
          </p>
        </Form>
      )}
    </div>
  )
}
