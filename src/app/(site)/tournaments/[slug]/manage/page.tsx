import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { requireMe } from '@/lib/auth/viewer'
import {
  clearGroups,
  drawBracket,
  removeEntry,
  removeStaff,
  reopenEdition,
  resetUnplayedFixtures,
  setEditionLogo,
} from '@/features/competitions/actions'
import {
  BracketEditor,
  ConcludeForm,
  DeleteEditionButton,
  DrawGroupsForm,
  EditionSettingsForm,
  EntryForm,
  EntryRequestsPanel,
  FixtureForm,
  GenerateFixturesForm,
  InviteLinkPanel,
  KnockoutStageForm,
  StaffForm,
  EntryGroupEditor,
} from '@/features/competitions/components'
import {
  getBracketSeeds,
  getEditionBySlug,
  getEditionMatches,
  getEntries,
  getEntryRequests,
  getInviteCode,
  getMyStaffRole,
  getOpenEntryInvites,
  getStaff,
} from '@/features/competitions/queries'
import { siteOrigin } from '@/lib/site-url'
import { suggestChampion } from '@/lib/sports/awards'
import { computeStandings } from '@/lib/sports/standings'
import { PhotoUpload } from '@/features/identity/photo-upload'
import { avatarUrl } from '@/lib/avatar'
import { MatchCard } from '@/features/matches/match-card'
import { cancelEntryInvite } from '@/features/notifications/actions'
import { InviteTeamToEditionForm } from '@/features/notifications/components'
import { getMyManagedTeams } from '@/features/teams/queries'
import { matchDays } from '@/features/share/schedule'
import { ButtonLink } from '@/ui/button'
import { ActionButton } from '@/ui/client'
import { cx } from '@/ui/cx'
import { Avatar, SectionTitle } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

export default async function ManageEditionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const me = await requireMe(`/tournaments/${slug}/manage`)
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  if ((await getMyStaffRole(e.id)) !== 'organizer') redirect(`/tournaments/${slug}`)

  const [entries, matches, staff, myTeams, inviteCode, requests, seeds] = await Promise.all([
    getEntries(e.id),
    getEditionMatches(e.id),
    getStaff(e.id),
    getMyManagedTeams(),
    getInviteCode(e.id),
    getEntryRequests(e.id),
    e.bracket_size ? getBracketSeeds(e.id) : Promise.resolve([]),
  ])
  const origin = await siteOrigin()
  const groupLabels = [...new Set(entries.map((x) => x.group_label).filter((g): g is string => !!g))].sort()
  const entered = new Set(entries.map((x) => x.team.id))
  const groupMatches = matches.filter((m) => m.bracket_round == null)
  const groupCount = new Set(entries.map((x) => x.group_label).filter(Boolean)).size
  const groupSizes = [
    ...entries
      .reduce(
        (m, x) => (x.group_label ? m.set(x.group_label, (m.get(x.group_label) ?? 0) + 1) : m),
        new Map<string, number>(),
      )
      .values(),
  ]
  const bracketStarted = matches.some((m) => m.bracket_round != null && m.status !== 'scheduled')
  const unplayed = groupMatches.filter((m) => m.status === 'scheduled').length
  const tables = computeStandings(entries, matches, e)
  const leagueTop =
    e.format === 'league' && tables.length === 1 && tables[0]!.rows[0]?.played
      ? tables[0]!.rows[0].team.id
      : null
  const suggested = suggestChampion(matches, leagueTop, e.bracket_size)
  const champion = entries.find((x) => x.team.id === e.champion_team_id)?.team
  const steps = [
    { label: 'Teams', done: entries.length >= 2 },
    { label: 'Fixtures', done: matches.length > 0 },
    { label: 'Results', done: matches.some((m) => m.status === 'finished') },
    { label: 'Concluded', done: !!e.concluded_at },
  ]

  return (
    <div className="flex flex-col gap-12">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Setup progress">
        {steps.map((s, i) => (
          <li
            key={s.label}
            className={cx('rounded-2xl p-4', s.done ? 'bg-volt' : 'bg-white ring-1 ring-ink/5')}
          >
            <span className="font-display text-3xl font-extrabold italic leading-none">
              {s.done ? '✓' : i + 1}
            </span>
            <span className="mt-1 block text-xs font-bold uppercase tracking-wider">
              {s.label}
              <span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span>
            </span>
          </li>
        ))}
      </ol>

      <EntryRequestsPanel requests={requests} groups={e.format === 'groups' ? groupLabels : null} />

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <SectionTitle count={entries.length}>Teams</SectionTitle>
          {entries.length === 0 ? (
            <p className="text-sm text-ink/65">No teams yet. Add the first one →</p>
          ) : (
            <ul className="divide-y divide-ink/5 rounded-3xl bg-white ring-1 ring-ink/5">
              {entries.map(({ team, group_label }) => (
                <li key={team.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                  <TeamBadge
                    name={team.name}
                    shortName={team.short_name}
                    color={team.primary_color}
                    logoPath={team.logo_path}
                    size="md"
                  />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate font-semibold">{team.name}</p>
                    {e.format !== 'groups' && group_label && (
                      <p className="text-xs text-ink/65">Group {group_label}</p>
                    )}
                  </div>
                  {e.format === 'groups' && (
                    <EntryGroupEditor
                      key={group_label ?? ''} // remount when the saved group changes (e.g. after a draw)
                      editionId={e.id}
                      teamId={team.id}
                      teamName={team.name}
                      current={group_label}
                    />
                  )}
                  <Link
                    href={`/teams/${team.slug}/manage`}
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-ink/5"
                  >
                    Roster <ArrowRight className="size-4" aria-hidden />
                  </Link>
                  <ActionButton
                    action={removeEntry.bind(null, e.id, team.id)}
                    confirm={`Remove ${team.name} from this competition? Their matches stay.`}
                    className="rounded-full px-3 py-1.5 text-sm font-semibold text-live hover:bg-live/10"
                  >
                    Remove
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
          <h3 className="mb-4 font-display text-xl font-extrabold uppercase">Enter a team</h3>
          <EntryForm
            editionId={e.id}
            myTeams={myTeams.filter((t) => !entered.has(t.id))}
            usesGroups={e.format === 'groups'}
          />
          <h3 className="mb-4 mt-8 font-display text-xl font-extrabold uppercase">Invite a team</h3>
          <InviteTeamToEditionForm editionId={e.id} usesGroups={e.format === 'groups'} />
          <OpenInvites editionId={e.id} />
          <h3 className="mb-3 mt-8 font-display text-xl font-extrabold uppercase">Invite link</h3>
          {e.concluded_at ? (
            <p className="text-sm text-ink/65">The tournament is concluded, so the link is off.</p>
          ) : (
            <InviteLinkPanel editionId={e.id} url={inviteCode ? `${origin}/join/${inviteCode}` : null} />
          )}
        </div>
      </section>

      {e.format === 'groups' && entries.length >= 4 && groupMatches.length === 0 && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <p className="self-center text-sm text-ink/70">
            Put every team in a group with its Group box above, or draw the groups at random here. Moving a
            team later is fine until fixtures are generated.
          </p>
          <div className="flex flex-col gap-3">
            <DrawGroupsForm editionId={e.id} teamCount={entries.length} />
            {groupCount > 0 && (
              <ActionButton
                action={clearGroups.bind(null, e.id)}
                confirm="Take every team out of its group?"
                className="self-start rounded-full px-3 py-1.5 text-sm font-semibold text-live hover:bg-live/10"
              >
                Clear all groups
              </ActionButton>
            )}
          </div>
        </section>
      )}

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <SectionTitle count={matches.length}>Fixtures</SectionTitle>
          {matches.length === 0 ? (
            <p className="text-sm text-ink/65">
              No fixtures yet. Generate a full schedule, or add matches one by one.
            </p>
          ) : (
            <>
              <p className="mb-3 text-sm text-ink/65">
                Open a match to go live, log goals and cards, or set the result. Times are in {e.timezone}.
              </p>
              {matchDays(matches, e.timezone).length > 0 && (
                <ButtonLink href={`/share/tournament/${e.slug}/schedule`} size="sm" className="mb-4">
                  Create match day card
                </ButtonLink>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {matches.map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </div>
            </>
          )}
        </div>
        <div className="flex flex-col gap-4">
          {matches.length === 0 && entries.length >= 2 && e.format === 'knockout' && (
            <div className="flex flex-col gap-3 rounded-3xl bg-ink p-5 text-white">
              <h3 className="font-display text-xl font-extrabold uppercase text-volt">Draw the bracket</h3>
              <p className="text-sm text-white/75">
                Creates the first-round matches. Byes go to the first seeds; later rounds appear automatically
                as results come in. You can change the seeding or undo the draw afterwards.
              </p>
              <ActionButton
                action={drawBracket.bind(null, e.id, true)}
                confirm="Draw the bracket now? Teams are placed in random order."
                className="rounded-full bg-volt px-5 py-3 font-display font-bold uppercase text-ink"
              >
                Draw bracket (random)
              </ActionButton>
              <ActionButton
                action={drawBracket.bind(null, e.id, false)}
                confirm="Draw the bracket in the order teams were entered?"
                className="rounded-full bg-white/10 px-5 py-2 text-sm font-semibold"
              >
                Use entry order as seeding
              </ActionButton>
            </div>
          )}
          {groupMatches.length === 0 && entries.length >= 2 && e.format !== 'knockout' && (
            <GenerateFixturesForm editionId={e.id} timezone={e.timezone} />
          )}
          {e.format !== 'knockout' && unplayed > 0 && (
            <div className="flex flex-col gap-2 rounded-3xl bg-white p-5 ring-1 ring-ink/5">
              <h3 className="font-display text-lg font-extrabold uppercase">Change groups?</h3>
              <p className="text-sm text-ink/70">
                Fixtures don’t move when a team changes group. Reset the {unplayed} unplayed{' '}
                {e.format === 'groups' ? 'group ' : ''}fixtures, edit the groups, then generate again.
              </p>
              <ActionButton
                action={resetUnplayedFixtures.bind(null, e.id)}
                confirm={`Delete ${unplayed} unplayed fixtures? Matches that started or finished are kept.`}
                className="self-start rounded-full px-3 py-1.5 text-sm font-semibold text-live hover:bg-live/10"
              >
                Reset unplayed fixtures
              </ActionButton>
            </div>
          )}
          {e.format === 'groups' && !e.bracket_size && groupMatches.length > 0 && groupCount > 0 && (
            <KnockoutStageForm editionId={e.id} groupSizes={groupSizes} />
          )}
          {e.format !== 'league' && !!e.bracket_size && (
            <>
              <BracketEditor
                key={seeds.map((t) => t.id).join(',')}
                editionId={e.id}
                seeds={seeds}
                started={bracketStarted}
              />
              <Link
                href={`/tournaments/${e.slug}/bracket`}
                className="self-start text-sm font-bold underline"
              >
                See the knockouts
              </Link>
            </>
          )}
          {entries.length >= 2 && (
            <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
              <h3 className="mb-4 font-display text-xl font-extrabold uppercase">Add a fixture</h3>
              <FixtureForm editionId={e.id} teams={entries.map((x) => x.team)} timezone={e.timezone} />
            </div>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <SectionTitle count={staff.length}>Organisers & scorekeepers</SectionTitle>
          <ul className="divide-y divide-ink/5 rounded-3xl bg-white ring-1 ring-ink/5">
            {staff.map((s) => (
              <li key={s.profile_id} className="flex items-center gap-3 p-3">
                <Avatar name={s.profile.actor.display_name} color={s.profile.actor.avatar_color} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.profile.actor.display_name}</p>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink/65">{s.role}</p>
                </div>
                {s.profile_id !== me.id && (
                  <ActionButton
                    action={removeStaff.bind(null, e.id, s.profile_id)}
                    confirm={`Remove @${s.profile.actor.handle}?`}
                    className="rounded-full px-3 py-1.5 text-sm font-semibold text-live hover:bg-live/10"
                  >
                    Remove
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
          <h3 className="mb-4 font-display text-xl font-extrabold uppercase">Add a helper</h3>
          <StaffForm editionId={e.id} />
        </div>
      </section>

      <section
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
        aria-label="Conclude tournament"
      >
        <div>
          <SectionTitle>Conclude tournament</SectionTitle>
          <p className="text-sm text-ink/70">
            When the last match is played, conclude the tournament to crown the champion. The Matches tab then
            shows the winners, the Golden Boot and the other awards. You can reopen it any time.
          </p>
        </div>
        <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
          {e.concluded_at ? (
            <div className="flex flex-col gap-3">
              <p className="font-semibold">
                Concluded{champion ? `: ${champion.name} are the champions.` : '.'}
              </p>
              <ActionButton
                action={reopenEdition.bind(null, e.id)}
                confirm="Reopen the tournament? The champion and awards are hidden until you conclude again."
                className="self-start rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-ink/5"
              >
                Reopen tournament
              </ActionButton>
            </div>
          ) : (
            <>
              {matches.some((m) => m.status === 'scheduled' || m.status === 'live') && (
                <p className="mb-3 rounded-xl bg-volt/50 px-3 py-2 text-sm">
                  Some matches haven’t been played yet.
                </p>
              )}
              <ConcludeForm editionId={e.id} teams={entries.map((x) => x.team)} suggested={suggested} />
            </>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <SectionTitle>Settings</SectionTitle>
          <PhotoUpload
            userId={me.id}
            name={e.competition.name}
            color={e.primary_color}
            current={avatarUrl(e.logo_path)}
            save={setEditionLogo.bind(null, e.id)}
            fileStem="tournament"
            title="Tournament logo"
            square
            fit="contain"
            hint="Your tournament’s logo. PNG with a transparent background works best; the whole image is kept."
          />
          <EditionSettingsForm edition={e} />
        </div>
        <div className="self-start rounded-3xl border-2 border-dashed border-live/30 p-5">
          <h3 className="font-display text-lg font-extrabold uppercase text-live">Danger zone</h3>
          <p className="mb-4 text-sm text-ink/70">
            Deletes this competition and all its matches. Teams and players are kept.
          </p>
          <DeleteEditionButton editionId={e.id} name={`${e.competition.name} ${e.season_label}`} />
        </div>
      </section>
    </div>
  )
}

async function OpenInvites({ editionId }: { editionId: string }) {
  const invites = await getOpenEntryInvites(editionId)
  if (!invites.length) return null
  return (
    <ul className="mt-5 flex flex-col gap-2" aria-label="Open team invites">
      {invites.map((i) => (
        <li key={i.id} className="flex items-center gap-2 rounded-2xl bg-paper px-3 py-2 text-sm">
          <span className="flex-1">
            {i.team.name}
            {i.group_label && ` · Group ${i.group_label}`} · <span className="text-ink/65">invited</span>
          </span>
          <ActionButton
            action={cancelEntryInvite.bind(null, i.id)}
            className="rounded-full px-3 py-1 text-xs font-semibold text-live hover:bg-live/10"
          >
            Cancel
          </ActionButton>
        </li>
      ))}
    </ul>
  )
}
