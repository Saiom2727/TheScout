'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { reportError } from '@/lib/errors'
import { dbErrorMessage, formFields, invalid, optionalText } from '@/lib/forms'
import { fail, ok, type ActionResult } from '@/lib/result'
import { createClient } from '@/lib/supabase/server'
import { zonedLocalToUtc } from '@/lib/time'

type State = ActionResult | null

const STATUSES = ['scheduled', 'live', 'finished', 'postponed', 'cancelled'] as const
const EVENT_TYPES = ['goal', 'penalty_goal', 'own_goal', 'penalty_miss', 'yellow_card', 'red_card'] as const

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
    minute: z.coerce
      .number()
      .int()
      .min(0)
      .max(150)
      .optional()
      .or(z.literal('').transform(() => undefined)),
  })
  .refine((d) => !d.assist_membership_id || d.assist_membership_id !== d.membership_id, {
    message: 'A player can’t assist their own goal.',
    path: ['assist_membership_id'],
  })

export async function addMatchEvent(_: State, formData: FormData): Promise<State> {
  const parsed = eventSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { error } = await supabase.from('match_events').insert({
    match_id: d.match_id,
    team_id: d.team_id,
    type: d.type,
    membership_id: d.membership_id ?? null,
    assist_membership_id: d.type === 'goal' ? (d.assist_membership_id ?? null) : null,
    minute: d.minute ?? null,
  })
  if (error) {
    if (error.code !== '23514' && error.code !== '42501')
      reportError(error, { where: 'matches.addEvent', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  refresh(d.match_id)
  return ok(undefined, 'Logged.')
}

export async function deleteMatchEvent(eventId: string, matchId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('match_events').delete().eq('id', eventId).select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('You can’t change this match.')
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
    home_pens: z.coerce
      .number()
      .int()
      .min(0)
      .max(50)
      .optional()
      .or(z.literal('').transform(() => undefined)),
    away_pens: z.coerce
      .number()
      .int()
      .min(0)
      .max(50)
      .optional()
      .or(z.literal('').transform(() => undefined)),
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
  const { data, error } = await supabase.from('matches').delete().eq('id', matchId).select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('Only organisers can delete a match.')
  revalidatePath('/', 'layout')
  redirect(/^\/(?![/\\])/.test(backTo) ? backTo : '/tournaments')
}
