'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getMe, getViewer } from '@/lib/auth/viewer'
import { reportError } from '@/lib/errors'
import {
  dbErrorMessage,
  formFields,
  formList,
  handleSchema,
  hexColor,
  invalid,
  optionalText,
} from '@/lib/forms'
import { safeNextPath } from '@/lib/redirect'
import { fail, ok, type ActionResult } from '@/lib/result'
import { AVATAR_BUCKET } from '@/lib/avatar'
import { createClient } from '@/lib/supabase/server'
import type { PersonRole, Position } from '@/lib/sports/types'

type State = ActionResult | null

const ROLES = ['player', 'coach', 'referee', 'scout', 'fan'] as const satisfies readonly PersonRole[]
const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'] as const satisfies readonly Position[]

const rolesSchema = z.array(z.enum(ROLES)).min(1, 'Pick at least one role.')
const positionSchema = z
  .enum(POSITIONS)
  .optional()
  .or(z.literal('').transform(() => undefined))

const onboardingSchema = z.object({
  handle: handleSchema,
  display_name: z.string().trim().min(1, 'Enter your name.').max(60),
  roles: rolesSchema,
  date_of_birth: z.iso.date({ message: 'Enter your date of birth.' }),
  position: positionSchema,
  city: optionalText(80),
  country: optionalText(80),
  next: z.string().optional(),
})

export async function completeOnboarding(_: State, formData: FormData): Promise<State> {
  const parsed = onboardingSchema.safeParse({ ...formFields(formData), roles: formList(formData, 'roles') })
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data

  const supabase = await createClient()
  const { error } = await supabase.rpc('complete_onboarding', {
    p_handle: d.handle,
    p_display_name: d.display_name,
    p_roles: d.roles,
    p_date_of_birth: d.date_of_birth,
    p_position: d.position,
    p_city: d.city,
    p_country: d.country,
  })
  if (error) {
    if (error.code === '23505') return fail('That handle is taken.', { handle: ['That handle is taken.'] })
    if (error.code === '22023' && /handle/i.test(error.message))
      return fail(error.message, { handle: [error.message] })
    if (error.code === '22023' && /at least/.test(error.message))
      return fail(error.message, { date_of_birth: [error.message] })
    if (!['P0001', '22023', '28000'].includes(error.code ?? ''))
      reportError(error, { where: 'identity.onboarding', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  revalidatePath('/', 'layout')
  redirect(safeNextPath(d.next, '/'))
}

const profileSchema = z.object({
  display_name: z.string().trim().min(1, 'Enter your name.').max(60),
  bio: optionalText(300),
  avatar_color: hexColor,
  roles: rolesSchema,
  position: positionSchema,
  city: optionalText(80),
  country: optionalText(80),
})

export async function updateProfile(_: State, formData: FormData): Promise<State> {
  const me = await getMe()
  if (!me) return fail('Sign in first.')
  const parsed = profileSchema.safeParse({ ...formFields(formData), roles: formList(formData, 'roles') })
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data

  const supabase = await createClient()
  const [actor, profile] = await Promise.all([
    supabase
      .from('actors')
      .update({ display_name: d.display_name, bio: d.bio ?? null, avatar_color: d.avatar_color })
      .eq('id', me.actorId),
    supabase
      .from('profiles')
      .update({ primary_position: d.position ?? null, city: d.city ?? null, country: d.country ?? null })
      .eq('id', me.id),
  ])
  const error = actor.error ?? profile.error
  if (error) {
    reportError(error, { where: 'identity.updateProfile', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }

  const { data: current } = await supabase.from('person_roles').select('role').eq('profile_id', me.id)
  const have = new Set((current ?? []).map((r) => r.role))
  const want = new Set(d.roles)
  const toAdd = d.roles.filter((r) => !have.has(r))
  const toRemove = [...have].filter((r) => !want.has(r))
  if (toAdd.length)
    await supabase.from('person_roles').insert(toAdd.map((role) => ({ profile_id: me.id, role })))
  if (toRemove.length)
    await supabase.from('person_roles').delete().eq('profile_id', me.id).in('role', toRemove)

  revalidatePath('/', 'layout')
  return ok(undefined, 'Profile saved.')
}

export async function setFollow(actorId: string, follow: boolean): Promise<ActionResult> {
  const viewer = await getViewer()
  if (!viewer) redirect('/log-in')
  const me = await getMe()
  if (!me) redirect('/onboarding')
  if (!z.uuid().safeParse(actorId).success) return fail('Invalid account.')

  const supabase = await createClient()
  const { error } = follow
    ? await supabase.from('follows').insert({ follower_profile_id: me.id, followee_actor_id: actorId })
    : await supabase
        .from('follows')
        .delete()
        .eq('follower_profile_id', me.id)
        .eq('followee_actor_id', actorId)
  if (error && error.code !== '23505') return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined)
}

/** Save (or clear) the profile photo after the browser uploaded it; removes the old file. */
export async function setAvatar(path: string | null): Promise<ActionResult> {
  const me = await getMe()
  if (!me) return fail('Sign in first.')
  if (path !== null && !new RegExp(`^${me.id}/avatar-\\d{10,16}\\.webp$`).test(path))
    return fail('That upload didn’t work. Try again.')
  const supabase = await createClient()
  const { data: before } = await supabase.from('actors').select('avatar_path').eq('id', me.actorId).single()
  const { error } = await supabase.from('actors').update({ avatar_path: path }).eq('id', me.actorId)
  if (error) {
    reportError(error, { where: 'identity.setAvatar', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  if (before?.avatar_path && before.avatar_path !== path)
    await supabase.storage.from(AVATAR_BUCKET).remove([before.avatar_path])
  revalidatePath('/', 'layout')
  return ok(undefined, path ? 'Photo updated.' : 'Photo removed.')
}
