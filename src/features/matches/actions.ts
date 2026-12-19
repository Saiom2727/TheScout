'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { reportError } from '@/lib/errors'
import { dbErrorMessage, formFields, invalid, optionalInt, optionalText } from '@/lib/forms'
import { fail, ok, type ActionResult } from '@/lib/result'
import { createClient } from '@/lib/supabase/server'
import { zonedLocalToUtc } from '@/lib/time'

type State = ActionResult | null

const STATUSES = ['scheduled', 'live', 'finished', 'postponed', 'cancelled'] as const
const EVENT_TYPES = [
  'goal',
  'penalty_goal',
  'own_goal',
  'penalty_miss',
  'yellow_card',
  'second_yellow',
  'red_card',
  'motm',
] as const

function refresh(matchId: string) {
  revalidatePath(`/matches/${matchId}`)
  revalidatePath('/', 'layout')
}

export async function setMatchStatus(
  matchId: string,
  status: (typeof STATUSES)[number],
): Promise<ActionResult> {
  if (!STATUSES.includes(status)) return fail('Invalid status.')
  const supabase = await createClient()
  const { data, error } = await supabase.from('matches').update({ status }).eq('id', matchId).select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('Only this match’s scorekeepers can change it.')
  refresh(matchId)
  return ok(undefined)
}

export async function adjustScore(matchId: string, home: boolean, delta: 1 | -1): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('adjust_score', { p_match: matchId, p_home: home, p_delta: delta })
  if (error) return fail(dbErrorMessage(error))
  refresh(matchId)
  return ok(undefined)
}

const optionalUuid = z
  .uuid()
  .optional()
  .or(z.literal('').transform(() => undefined))

const eventSchema = z
  .object({
    match_id: z.uuid(),
    team_id: z.uuid(),
    type: z.enum(EVENT_TYPES),
    membership_id: optionalUuid,
    assist_membership_id: optionalUuid,
    minute: optionalInt(0, 150),
  })
  .refine((d) => !d.assist_membership_id || d.assist_membership_id !== d.membership_id, {
    message: 'A player can’t assist their own goal.',
    path: ['assist_membership_id'],
  })

async function logEventRpc(d: {
  match_id: string
  team_id: string
  type: string
  membership_id?: string | null
  assist_membership_id?: string | null
  minute?: number | null
  client_event_id?: string | null
}): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('log_event', {
    p_match: d.match_id,
    p_team: d.team_id,
    p_type: d.type,
    p_membership: d.membership_id ?? undefined,
    p_assist: d.type === 'goal' ? (d.assist_membership_id ?? undefined) : undefined,
    p_minute: d.minute ?? undefined,
    p_client_event_id: d.client_event_id ?? undefined,
  })
  if (error) {
    if (!['23514', '42501', 'P0001', '22023'].includes(error.code ?? ''))
      reportError(error, { where: 'matches.logEvent', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  refresh(d.match_id)
  return ok({ id: data })
}

export async function addMatchEvent(_: State, formData: FormData): Promise<State> {
  const parsed = eventSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const r = await logEventRpc({ ...parsed.data, client_event_id: crypto.randomUUID() })
  return r.ok ? ok(undefined, 'Logged.') : r
}

const tapSchema = z.object({
  match_id: z.uuid(),
  team_id: z.uuid(),
  type: z.enum(EVENT_TYPES),
  membership_id: z.uuid().nullable().optional(),
  assist_membership_id: z.uuid().nullable().optional(),
  minute: z.number().int().min(0).max(150).nullable().optional(),
  client_event_id: z.uuid(),
})

/** Tap-Pad: idempotent (same client_event_id => same event, safe to retry). */
export async function logTap(input: z.input<typeof tapSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = tapSchema.safeParse(input)
  if (!parsed.success) return fail('Invalid tap.')
  return logEventRpc(parsed.data)
}

export async function deleteMatchEvent(eventId: string, matchId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('void_event', { p_event: eventId })
  if (error) return fail(dbErrorMessage(error))
  refresh(matchId)
  return ok(undefined)
}

const eventPlayerSchema = z.object({
  event_id: z.uuid(),
  match_id: z.uuid(),
  membership_id: z.uuid({ message: 'Choose a player.' }),
  assist_membership_id: z.uuid().nullable().optional(),
})

/** Name the player on an "Unknown player" event (keeps the score, team, minute and place). */
export async function setEventPlayer(input: z.input<typeof eventPlayerSchema>): Promise<ActionResult> {
  const parsed = eventPlayerSchema.safeParse(input)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid input.')
  const d = parsed.data
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_event_player', {
    p_event: d.event_id,
    p_membership: d.membership_id,
    p_assist: d.assist_membership_id ?? undefined,
  })
  if (error) {
    if (!['23514', '42501', 'P0001', '22023'].includes(error.code ?? ''))
      reportError(error, { where: 'matches.setEventPlayer', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  refresh(d.match_id)
  return ok(undefined)
}

export async function undoLastEvent(matchId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('undo_last_event', { p_match: matchId })
  if (error) return fail(dbErrorMessage(error))
  refresh(matchId)
  return ok(undefined)
}

export async function lockMatch(matchId: string, lock: boolean): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('lock_match', { p_match: matchId, p_lock: lock })
  if (error) return fail(dbErrorMessage(error))
  refresh(matchId)
  return ok(undefined)
}

const detailsSchema = z
  .object({
    match_id: z.uuid(),
    timezone: z.string(),
    kickoff_local: z.string().optional(),
    round_label: optionalText(40),
    venue: optionalText(120),
    home_pens: optionalInt(0, 50),
    away_pens: optionalInt(0, 50),
  })
  .refine((d) => (d.home_pens == null) === (d.away_pens == null), {
    message: 'Enter both penalty scores, or neither.',
    path: ['away_pens'],
  })

export async function updateMatchDetails(_: State, formData: FormData): Promise<State> {
  const parsed = detailsSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const kickoff = d.kickoff_local ? zonedLocalToUtc(d.kickoff_local, d.timezone) : null
  if (d.kickoff_local && !kickoff) return fail('Check the kick-off time.')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('matches')
    .update({
      kickoff_at: kickoff,
      round_label: d.round_label ?? null,
      venue: d.venue ?? null,
      home_pens: d.home_pens ?? null,
      away_pens: d.away_pens ?? null,
    })
    .eq('id', d.match_id)
    .select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('Only this match’s scorekeepers can change it.')
  refresh(d.match_id)
  return ok(undefined, 'Saved.')
}

export async function deleteMatch(matchId: string, backTo: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data: match } = await supabase
    .from('matches')
    .select('kind, logged_by:teams!matches_logged_by_team_fkey(slug)')
    .eq('id', matchId)
    .maybeSingle()
  if (match?.kind === 'friendly') {
    // Friendlies are deleted by the team that logged them (not organisers).
    const { error } = await supabase.rpc('delete_friendly', { p_match: matchId })
    if (error) return fail(dbErrorMessage(error))
    revalidatePath('/', 'layout')
    redirect(match.logged_by ? `/teams/${match.logged_by.slug}` : '/teams')
  }
  const { data, error } = await supabase.from('matches').delete().eq('id', matchId).select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('Only organisers can delete a match.')
  revalidatePath('/', 'layout')
  redirect(/^\/(?![/\\])/.test(backTo) ? backTo : '/tournaments')
}
