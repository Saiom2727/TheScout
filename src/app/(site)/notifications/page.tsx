import type { Metadata } from 'next'
import { IntentLink as Link } from '@/ui/link'
import { requireMe } from '@/lib/auth/viewer'
import { confirmFriendly, respondEntryInvite, respondTeamInvite } from '@/features/notifications/actions'
import { DisputeForm, MarkReadOnView } from '@/features/notifications/components'
import { getMyPendingActions, getNotifications, type NotificationRow } from '@/features/notifications/queries'
import { ActionButton, LocalTime } from '@/ui/client'
import { cx } from '@/ui/cx'
import { PageHeading, SectionTitle } from '@/ui/misc'

export const metadata: Metadata = { title: 'Notifications' }

const yes = 'rounded-full bg-ink px-4 py-1.5 text-sm font-bold text-white'
const no = 'rounded-full px-4 py-1.5 text-sm font-semibold hover:bg-ink/5'

export default async function NotificationsPage() {
  await requireMe('/notifications')
  const [items, pending] = await Promise.all([getNotifications(), getMyPendingActions()])
  const unread = items.filter((n) => !n.read_at).length
  const waiting = pending.teamInvites.length + pending.entryInvites.length + pending.friendlies.length

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <MarkReadOnView unread={unread} />
      <PageHeading title="Notifications" kicker="Inbox" />

      {waiting > 0 && (
        <section className="mb-10" aria-labelledby="waiting">
          <SectionTitle count={waiting}>
            <span id="waiting">Waiting for you</span>
          </SectionTitle>
          <ul className="flex flex-col gap-2">
            {pending.teamInvites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-volt p-4">
                <p className="flex-1 text-sm">
                  <Link href={`/teams/${i.team.slug}`} className="font-bold underline">
                    {i.team.name}
                  </Link>{' '}
                  invited you to join as {i.role}
                  {i.jersey_number != null && ` (#${i.jersey_number})`}.
                </p>
                <ActionButton action={respondTeamInvite.bind(null, i.id, true)} className={yes}>
                  Accept
                </ActionButton>
                <ActionButton action={respondTeamInvite.bind(null, i.id, false)} className={no}>
                  Decline
                </ActionButton>
              </li>
            ))}
            {pending.entryInvites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-volt p-4">
                <p className="flex-1 text-sm">
                  <b>{i.team.name}</b> is invited to{' '}
                  <Link href={`/tournaments/${i.edition.slug}`} className="font-bold underline">
                    {i.edition.competition.name} {i.edition.season_label}
                  </Link>
                  {i.group_label && ` (Group ${i.group_label})`}.
                </p>
                <ActionButton action={respondEntryInvite.bind(null, i.id, true)} className={yes}>
                  Accept
                </ActionButton>
                <ActionButton action={respondEntryInvite.bind(null, i.id, false)} className={no}>
                  Decline
                </ActionButton>
              </li>
            ))}
            {pending.friendlies.map((m) => (
              <li key={m.id} className="flex flex-col gap-3 rounded-2xl bg-volt p-4">
                <p className="text-sm">
                  Confirm the result:{' '}
                  <Link href={`/matches/${m.id}`} className="font-bold underline">
                    {m.home.name} {m.home_score}–{m.away_score} {m.away.name}
                  </Link>
                </p>
                <div className="flex flex-wrap items-start gap-3">
                  <ActionButton action={confirmFriendly.bind(null, m.id)} className={yes}>
                    Confirm
                  </ActionButton>
                  <details className="flex-1">
                    <summary className="cursor-pointer text-sm font-semibold">Something’s wrong?</summary>
                    <div className="mt-3 rounded-2xl bg-white p-3">
                      <DisputeForm matchId={m.id} />
                    </div>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="activity">
        <SectionTitle>
          <span id="activity">Activity</span>
        </SectionTitle>
        {items.length === 0 ? (
          <p className="text-sm text-ink/65">Nothing yet. Invites and result confirmations show up here.</p>
        ) : (
          <ul className="divide-y divide-ink/5 rounded-3xl bg-white ring-1 ring-ink/5">
            {items.map((n) => (
              <li key={n.id} className={cx('flex items-start gap-3 p-4', !n.read_at && 'bg-volt/15')}>
                <p className="flex-1 text-sm">{describe(n)}</p>
                <span className="shrink-0 text-xs text-ink/65">
                  <LocalTime iso={n.created_at} mode="ago" />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function describe(n: NotificationRow): React.ReactNode {
  const who = n.actor ? `@${n.actor.actor.handle}` : 'Someone'
  const team = n.team ? (
    <Link href={`/teams/${n.team.slug}`} className="font-semibold underline">
      {n.team.name}
    </Link>
  ) : (
    'a team'
  )
  const comp = n.edition ? (
    <Link href={`/tournaments/${n.edition.slug}`} className="font-semibold underline">
      {n.edition.competition.name} {n.edition.season_label}
    </Link>
  ) : (
    'a competition'
  )
  const match = (text: string) =>
    n.match_id ? (
      <Link href={`/matches/${n.match_id}`} className="font-semibold underline">
        {text}
      </Link>
    ) : (
      text
    )
  switch (n.kind) {
    case 'team_invite':
      return (
        <>
          {who} invited you to join {team}.
        </>
      )
    case 'team_invite_accepted':
      return (
        <>
          {who} accepted your invite to {team}.
        </>
      )
    case 'team_invite_declined':
      return (
        <>
          {who} declined your invite to {team}.
        </>
      )
    case 'claim_request':
      return (
        <>
          {who} claims a roster spot on {team}. Approve it on the team page or its{' '}
          {n.team ? (
            <Link href={`/teams/${n.team.slug}/manage`} className="font-semibold underline">
              Manage page
            </Link>
          ) : (
            'Manage page'
          )}
          .
        </>
      )
    case 'claim_approved':
      return <>Your claim on {team} was approved.</>
    case 'claim_rejected':
      return <>Your claim on {team} was rejected.</>
    case 'entry_invite':
      return (
        <>
          {who} invited {team} to {comp}.
        </>
      )
    case 'entry_invite_accepted':
      return (
        <>
          {team} accepted your invite to {comp}.
        </>
      )
    case 'entry_invite_declined':
      return (
        <>
          {team} declined your invite to {comp}.
        </>
      )
    case 'friendly_confirm':
      return (
        <>
          {who} logged a {match('friendly result')}. Please confirm it.
        </>
      )
    case 'friendly_reminder':
      return (
        <>
          Reminder from {who}: please confirm or dispute the {match('friendly result')}.
        </>
      )
    case 'friendly_confirmed':
      return <>Your {match('friendly result')} was confirmed.</>
    case 'friendly_disputed':
      return (
        <>
          {who} disputed your {match('friendly result')}.
        </>
      )
    case 'team_access_granted':
      return (
        <>
          {who} gave you admin access to {team}. You can manage it from the team page.
        </>
      )
    case 'entry_joined':
      return (
        <>
          {team} joined {comp} with your invite link.
        </>
      )
    case 'entry_request':
      return (
        <>
          {who} asked to join {comp}
          {n.team ? <> with {team}</> : null}. Review it on the{' '}
          {n.edition ? (
            <Link href={`/tournaments/${n.edition.slug}/manage`} className="font-semibold underline">
              Manage page
            </Link>
          ) : (
            'Manage page'
          )}
          .
        </>
      )
    case 'entry_request_accepted':
      return (
        <>
          You’re in! {team} was accepted into {comp}.
        </>
      )
    case 'entry_request_declined':
      return <>Your request to join {comp} was declined.</>
    default:
      return 'Update'
  }
}
