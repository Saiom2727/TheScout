'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getMe } from '@/lib/auth/viewer'
import { reportError } from '@/lib/errors'
import { dbErrorMessage, formFields, hexColor, invalid, optionalInt, optionalText } from '@/lib/forms'
import { fail, ok, type ActionResult } from '@/lib/result'
import { AVATAR_BUCKET } from '@/lib/avatar'
import { PATTERN_NAMES } from '@/ui/kit'
import { createClient } from '@/lib/supabase/server'

type State = ActionResult | null

const optionalUuid = z
  .uuid()
  .optional()
  .or(z.literal('').transform(() => undefined))
const shortName = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{0,4}$/, 'Up to 4 letters or numbers.')
  .optional()
  .transform((v) => v || undefined)

const teamFields = {
  name: z.string().trim().min(2, 'Enter a team name.').max(60),
  short_name: shortName,
  primary_color: hexColor,
  // Optional, so a page opened before this field existed leaves the design alone.
  secondary_color: hexColor.unwrap().optional(),
  kit_pattern: z.enum(PATTERN_NAMES).optional(),
  city: optionalText(80),
  age_group: optionalText(20),
}

const createSchema = z.object({
  ...teamFields,
  org_id: optionalUuid,
  kind: z.enum(['club', 'college', 'community']).default('community'),
})

export async function createTeam(_: State, formData: FormData): Promise<State> {
  if (!(await getMe())) redirect('/onboarding')
  const parsed = createSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('create_team', {
    p_name: d.name,
    p_short_name: d.short_name,
    p_primary_color: d.primary_color,
    p_org_id: d.org_id,
    p_kind: d.org_id ? d.kind : 'community',
    p_city: d.city,
    p_age_group: d.age_group,
  })
  if (error?.code === '23505') return fail(dbErrorMessage(error), { name: [dbErrorMessage(error)] })
  if (error) {
    reportError(error, { where: 'teams.create', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  if (d.kit_pattern && d.kit_pattern !== 'plain') {
    // create_team takes one colour. If this fails the team still exists, plain,
    // and the design can be picked again on the Manage page it lands on.
    const { error: kitError } = await supabase
      .from('teams')
      .update({ secondary_color: d.secondary_color, kit_pattern: d.kit_pattern })
      .eq('id', data.id)
    if (kitError) reportError(kitError, { where: 'teams.create.kit', code: kitError.code ?? 'none' })
  }
  revalidatePath('/', 'layout')
  redirect(`/teams/${data.slug}/manage`)
}

const updateSchema = z.object({ team_id: z.uuid(), ...teamFields })

export async function updateTeam(_: State, formData: FormData): Promise<State> {
  const parsed = updateSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const { team_id, ...d } = parsed.data
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('teams')
    .update({
      name: d.name,
      short_name: d.short_name ?? null,
      primary_color: d.primary_color,
      secondary_color: d.secondary_color,
      kit_pattern: d.kit_pattern,
      city: d.city ?? null,
      age_group: d.age_group ?? null,
    })
    .eq('id', team_id)
    .select('id')
  if (error?.code === '23505') return fail(dbErrorMessage(error), { name: [dbErrorMessage(error)] })
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('You don’t have permission to edit this team.')
  revalidatePath('/', 'layout')
  return ok(undefined, 'Team saved.')
}

const spotSchema = z.object({
  team_id: z.uuid(),
  display_name: z.string().trim().min(1, 'Enter a name.').max(60),
  role: z.enum(['player', 'coach', 'staff']).default('player'),
  staff_title: optionalText(40),
  jersey_number: optionalInt(0, 99),
  position: z
    .enum(['GK', 'DEF', 'MID', 'FWD'])
    .optional()
    .or(z.literal('').transform(() => undefined)),
  is_captain: z
    .literal('on')
    .optional()
    .transform((v) => v === 'on'),
})

export async function addRosterSpot(_: State, formData: FormData): Promise<State> {
  const parsed = spotSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { error } = await supabase.from('team_memberships').insert({
    team_id: d.team_id,
    display_name: d.display_name,
    role: d.role,
    staff_title: d.role === 'player' ? null : (d.staff_title ?? null),
    jersey_number: d.role === 'player' ? (d.jersey_number ?? null) : null,
    position: d.role === 'player' ? (d.position ?? null) : null,
    is_captain: d.role === 'player' && d.is_captain,
  })
  if (error) {
    if (error.code === '23505')
      return fail('That shirt number is already taken.', { jersey_number: ['Already taken.'] })
    return fail(dbErrorMessage(error))
  }
  revalidatePath('/', 'layout')
  return ok(undefined, `${d.display_name} added.`)
}

const editSpotSchema = z.object({
  membership_id: z.uuid(),
  jersey_number: optionalInt(0, 99),
  position: z
    .enum(['GK', 'DEF', 'MID', 'FWD'])
    .optional()
    .or(z.literal('').transform(() => undefined)),
  is_captain: z
    .literal('on')
    .optional()
    .transform((v) => v === 'on'),
})

/** Edit a player's shirt, position and captaincy (one captain per team: the DB clears the old one). */
export async function updateRosterSpot(_: State, formData: FormData): Promise<State> {
  const parsed = editSpotSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('team_memberships')
    .update({
      jersey_number: d.jersey_number ?? null,
      position: d.position ?? null,
      is_captain: d.is_captain,
    })
    .eq('id', d.membership_id)
    .eq('role', 'player')
    .select('id')
  if (error) {
    if (error.code === '23505')
      return fail('That shirt number is already taken.', { jersey_number: ['Already taken.'] })
    return fail(dbErrorMessage(error))
  }
  if (!data?.length) return fail('You can’t change this roster.')
  revalidatePath('/', 'layout')
  return ok(undefined, 'Saved.')
}

/** Make one player the captain (clears the previous captain). */
export async function setCaptain(membershipId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('team_memberships')
    .update({ is_captain: true })
    .eq('id', membershipId)
    .eq('role', 'player')
    .select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('You can’t change this roster.')
  revalidatePath('/', 'layout')
  return ok(undefined)
}

export async function removeRosterSpot(membershipId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('team_memberships')
    .update({ status: 'removed' })
    .eq('id', membershipId)
    .select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('You can’t change this roster.')
  revalidatePath('/', 'layout')
  return ok(undefined)
}

export async function requestClaim(membershipId: string): Promise<ActionResult> {
  if (!(await getMe())) redirect('/onboarding')
  const supabase = await createClient()
  const { error } = await supabase.rpc('request_roster_claim', { p_membership: membershipId })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, 'Claim sent to the team admins.')
}

export async function resolveClaim(membershipId: string, approve: boolean): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('resolve_roster_claim', {
    p_membership: membershipId,
    p_approve: approve,
  })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined)
}

export async function leaveTeam(membershipId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('leave_team', { p_membership: membershipId })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined)
}

const accessSchema = z.object({
  team_id: z.uuid(),
  handle: z
    .string()
    .trim()
    .min(2, 'Enter an @handle.')
    .transform((h) => h.replace(/^@/, '')),
  role: z.enum(['admin', 'owner']),
  step_down: z
    .literal('on')
    .optional()
    .transform((v) => v === 'on'),
})

/** Give a person admin/owner rights over the team; optionally hand over ownership. */
export async function grantTeamAccess(_: State, formData: FormData): Promise<State> {
  const parsed = accessSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { error } = await supabase.rpc('grant_team_access', {
    p_team: d.team_id,
    p_handle: d.handle,
    p_role: d.role,
    p_step_down: d.role === 'owner' && d.step_down,
  })
  if (error)
    return fail(dbErrorMessage(error), error.code === 'P0002' ? { handle: [error.message] } : undefined)
  revalidatePath('/', 'layout')
  return ok(
    undefined,
    d.role === 'owner' && d.step_down
      ? `@${d.handle} now owns the team. You stay on as an admin.`
      : `@${d.handle} is now ${d.role === 'owner' ? 'an owner' : 'an admin'}.`,
  )
}

/** One-tap version for the captain shortcut on the Manage page. */
export async function grantCaptainOwnership(teamId: string, handle: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('grant_team_access', {
    p_team: teamId,
    p_handle: handle,
    p_role: 'owner',
    p_step_down: false,
  })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, `@${handle} is now an owner.`)
}

/** Remove someone's access (owners/admins; anyone can remove themselves). The DB keeps one owner. */
export async function removeTeamAccess(orgId: string, profileId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('organization_members')
    .delete()
    .eq('org_id', orgId)
    .eq('profile_id', profileId)
    .select('profile_id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('You can’t remove that person.')
  revalidatePath('/', 'layout')
  return ok(undefined)
}

/** Owners delete a team (and the friendlies it logged). The DB refuses teams other people's records depend on. */
export async function deleteTeam(teamId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('delete_team', { p_team: teamId })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  redirect('/teams')
}

/** Save (or clear) a team's picture after the browser uploaded it to the manager's own folder. */
export async function setTeamLogo(teamId: string, path: string | null): Promise<ActionResult> {
  const me = await getMe()
  if (!me) return fail('Sign in first.')
  if (path !== null && !new RegExp(`^${me.id}/team-\\d{10,16}\\.(webp|png)$`).test(path))
    return fail('That upload didn’t work. Try again.')
  const supabase = await createClient()
  const { data: before } = await supabase.from('teams').select('logo_path').eq('id', teamId).single()
  const { data, error } = await supabase
    .from('teams')
    .update({ logo_path: path })
    .eq('id', teamId)
    .select('id')
  if (error) {
    reportError(error, { where: 'teams.setTeamLogo', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  if (!data?.length) return fail('Only the team’s admins can change its logo.')
  // The old file may sit in another admin's folder; then storage refuses and it stays (harmless).
  if (before?.logo_path && before.logo_path !== path)
    await supabase.storage.from(AVATAR_BUCKET).remove([before.logo_path])
  revalidatePath('/', 'layout')
  return ok(undefined, path ? 'Logo updated.' : 'Logo removed.')
}
