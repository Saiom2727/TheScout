'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getMe } from '@/lib/auth/viewer'
import { dbErrorMessage, formFields, invalid } from '@/lib/forms'
import { avatarUrl } from '@/lib/avatar'
import { fail, ok, type ActionResult } from '@/lib/result'
import { createClient } from '@/lib/supabase/server'

type State = ActionResult | null

function done(message?: string): ActionResult {
  revalidatePath('/', 'layout')
  return ok(undefined, message)
}

// ---------------------------------------------------------------- notifications
export async function markNotificationsRead(): Promise<void> {
  const supabase = await createClient()
  await supabase.rpc('mark_notifications_read')
  revalidatePath('/', 'layout')
}

// ---------------------------------------------------------------- search (invite pickers)
/**
 * Suggestions for "@handle" and team pickers. `value` is what the field gets
 * (a handle or a team slug); the rest is for showing the option.
 */
export type Suggestion = {
  value: string
  label: string
  sub?: string
  color?: string
  image?: string | null
}

/**
 * Strip a leading @ and characters that would break a PostgREST filter.
 * Underscores stay: handles use them, and in ILIKE `_` still matches itself.
 */
function searchTerm(q: string) {
  return q
    .trim()
    .replace(/^@/, '')
    .replace(/[%,()*\\]/g, '')
}

export async function searchPeople(q: string): Promise<Suggestion[]> {
  const term = searchTerm(q)
  if (!term || !(await getMe())) return []
  const supabase = await createClient()
  const { data } = await supabase
    .from('actors')
    .select('handle, display_name, avatar_color, avatar_path')
    .eq('kind', 'person')
    .or(`handle.ilike.${term}%,display_name.ilike.%${term}%`)
    .order('handle')
    .limit(8)
  const t = term.toLowerCase()
  return (data ?? [])
    .map((a) => ({
      value: a.handle,
      label: a.display_name,
      sub: `@${a.handle}`,
      color: a.avatar_color,
      image: avatarUrl(a.avatar_path),
    }))
    .sort((a, b) => Number(!a.value.startsWith(t)) - Number(!b.value.startsWith(t)))
}

export async function searchTeams(q: string): Promise<Suggestion[]> {
  const term = searchTerm(q)
  if (!term || !(await getMe())) return []
  const supabase = await createClient()
  const { data } = await supabase
    .from('teams')
    .select('slug, name, city, primary_color, logo_path')
    .or(`name.ilike.%${term}%,slug.ilike.${term}%`)
    .order('name')
    .limit(8)
  return (data ?? []).map((t) => ({
    value: t.slug,
    label: t.name,
    sub: t.city ?? undefined,
    color: t.primary_color,
    image: avatarUrl(t.logo_path),
  }))
}

async function teamIdBySlug(slug: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('teams')
    .select('id')
    .eq('slug', slug.trim().toLowerCase())
    .maybeSingle()
  return data?.id ?? null
}

// ---------------------------------------------------------------- team invites
const inviteSchema = z.object({
  team_id: z.uuid(),
  handle: z
    .string()
    .trim()
    .min(2, 'Enter an @handle.')
    .transform((h) => h.replace(/^@/, '')),
  role: z.enum(['player', 'coach', 'staff']).default('player'),
  jersey_number: z
    .union([z.literal('').transform(() => undefined), z.coerce.number().int().min(0).max(99)])
    .optional(),
  position: z
    .enum(['GK', 'DEF', 'MID', 'FWD'])
    .optional()
    .or(z.literal('').transform(() => undefined)),
  is_captain: z
    .literal('on')
    .optional()
    .transform((v) => v === 'on'),
})

export async function inviteToTeam(_: State, formData: FormData): Promise<State> {
  const parsed = inviteSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { error } = await supabase.rpc('invite_to_team', {
    p_team: d.team_id,
    p_handle: d.handle,
    p_role: d.role,
    p_jersey: d.jersey_number,
    p_position: d.role === 'player' ? d.position : undefined,
    p_captain: d.role === 'player' && d.is_captain,
  })
  if (error)
    return fail(dbErrorMessage(error), error.code === 'P0002' ? { handle: [error.message] } : undefined)
  return done(`Invite sent to @${d.handle}.`)
}

export async function respondTeamInvite(membershipId: string, accept: boolean): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('respond_team_invite', {
    p_membership: membershipId,
    p_accept: accept,
  })
  if (error) return fail(dbErrorMessage(error))
  return done(accept ? 'You joined the team.' : 'Invite declined.')
}

export async function cancelTeamInvite(membershipId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('cancel_team_invite', { p_membership: membershipId })
  if (error) return fail(dbErrorMessage(error))
  return done()
}

// ---------------------------------------------------------------- competition entry invites
const entryInviteSchema = z.object({
  edition_id: z.uuid(),
  team: z.string().trim().min(2, 'Search for a team and pick it.'),
  group_label: z.string().trim().toUpperCase().optional(),
})

export async function inviteTeamToEdition(_: State, formData: FormData): Promise<State> {
  const parsed = entryInviteSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const teamId = await teamIdBySlug(d.team)
  if (!teamId) return fail('Pick a team from the list.', { team: ['Pick a team from the list.'] })
  const supabase = await createClient()
  const { error } = await supabase.rpc('invite_team_to_edition', {
    p_edition: d.edition_id,
    p_team: teamId,
    p_group: d.group_label || undefined,
  })
  if (error) return fail(dbErrorMessage(error))
  return done('Invite sent to the team’s admins.')
}

export async function respondEntryInvite(inviteId: string, accept: boolean): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('respond_entry_invite', { p_invite: inviteId, p_accept: accept })
  if (error) return fail(dbErrorMessage(error))
  return done(accept ? 'Your team is in.' : 'Invite declined.')
}

export async function cancelEntryInvite(inviteId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('cancel_entry_invite', { p_invite: inviteId })
  if (error) return fail(dbErrorMessage(error))
  return done()
}

// ---------------------------------------------------------------- friendlies
const score = z.coerce.number({ message: 'Enter a score.' }).int().min(0, '0–99').max(99, '0–99')
const friendlySchema = z
  .object({
    my_team: z.uuid({ message: 'Pick your team.' }),
    opponent_slug: z.string().trim().optional(),
    opponent_name: z.string().trim().max(60).optional(),
    side: z.enum(['home', 'away']).default('home'),
    played_on: z.iso.date({ message: 'Pick the date.' }),
    venue: z.string().trim().max(120).optional(),
    my_score: score,
    their_score: score,
    timezone: z.string().max(64).optional(),
    request_id: z
      .uuid()
      .optional()
      .or(z.literal('').transform(() => undefined)),
  })
  .refine((d) => d.opponent_slug || (d.opponent_name && d.opponent_name.length >= 2), {
    message: 'Pick an opponent on The Scout or type their name.',
    path: ['opponent_name'],
  })

export async function logFriendly(_: State, formData: FormData): Promise<State> {
  const parsed = friendlySchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  let opponent: string | null = null
  if (d.opponent_slug) {
    opponent = await teamIdBySlug(d.opponent_slug)
    if (!opponent)
      return fail('Pick a team from the list.', { opponent_slug: ['Pick a team from the list.'] })
  }
  const supabase = await createClient()
  const { data: id, error } = await supabase.rpc('log_friendly', {
    p_my_team: d.my_team,
    // SQL accepts null for either opponent field (generated types can't express it).
    p_opponent: opponent as string,
    p_opponent_name: (opponent ? null : d.opponent_name) as string,
    p_my_home: d.side === 'home',
    p_kickoff: `${d.played_on}T12:00:00Z`,
    p_venue: d.venue ?? '',
    p_my_score: d.my_score,
    p_their_score: d.their_score,
    p_timezone: d.timezone || 'UTC',
    p_client_request_id: d.request_id,
  })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  redirect(`/matches/${id}`)
}

export async function confirmFriendly(matchId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('respond_friendly', { p_match: matchId, p_confirm: true })
  if (error) return fail(dbErrorMessage(error))
  return done('Result confirmed.')
}

/** Logging team: nudge the opponent's admins to confirm (at most once a day; enforced in the DB). */
export async function remindFriendly(matchId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('remind_friendly', { p_match: matchId })
  if (error) return fail(dbErrorMessage(error))
  return done('Reminder sent.')
}

export async function disputeFriendly(_: State, formData: FormData): Promise<State> {
  const parsed = z
    .object({ match_id: z.uuid(), reason: z.string().trim().min(3, 'Say what’s wrong.').max(280) })
    .safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const supabase = await createClient()
  const { error } = await supabase.rpc('respond_friendly', {
    p_match: parsed.data.match_id,
    p_confirm: false,
    p_reason: parsed.data.reason,
  })
  if (error) return fail(dbErrorMessage(error))
  return done('Dispute sent.')
}

export async function resubmitFriendly(matchId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('resubmit_friendly', { p_match: matchId })
  if (error) return fail(dbErrorMessage(error))
  return done('Sent for confirmation again.')
}
