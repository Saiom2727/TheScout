'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getMe } from '@/lib/auth/viewer'
import { reportError } from '@/lib/errors'
import { dbErrorMessage, formFields, handleSchema, hexColor, invalid, optionalText } from '@/lib/forms'
import { fail, ok, type ActionResult } from '@/lib/result'
import { createClient } from '@/lib/supabase/server'

type State = ActionResult | null

const ORG_KINDS = ['club', 'college', 'academy', 'community', 'sponsor', 'league_operator'] as const
const ORG_ROLES = ['owner', 'admin', 'manager', 'editor', 'scorekeeper'] as const

const createSchema = z.object({
  handle: handleSchema,
  name: z.string().trim().min(2, 'Enter a name.').max(60),
  kind: z.enum(ORG_KINDS),
  city: optionalText(80),
  country: optionalText(80),
  primary_color: hexColor,
  bio: optionalText(300),
})

export async function createOrganization(_: State, formData: FormData): Promise<State> {
  if (!(await getMe())) redirect('/onboarding')
  const parsed = createSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { error } = await supabase.rpc('create_organization', {
    p_handle: d.handle,
    p_name: d.name,
    p_kind: d.kind,
    p_city: d.city,
    p_country: d.country,
    p_primary_color: d.primary_color,
    p_bio: d.bio,
  })
  if (error) {
    if (error.code === '23505') return fail('That handle is taken.', { handle: ['That handle is taken.'] })
    if (!['22023', '28000'].includes(error.code ?? ''))
      reportError(error, { where: 'orgs.create', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  revalidatePath('/', 'layout')
  redirect(`/org/${d.handle}`)
}

const updateSchema = z.object({
  org_id: z.uuid(),
  actor_id: z.uuid(),
  name: z.string().trim().min(2).max(60),
  bio: optionalText(300),
  city: optionalText(80),
  country: optionalText(80),
  founded_year: z.coerce
    .number()
    .int()
    .min(1800)
    .max(2100)
    .optional()
    .or(z.literal('').transform(() => undefined)),
  primary_color: hexColor,
})

export async function updateOrganization(_: State, formData: FormData): Promise<State> {
  const parsed = updateSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const [a, o] = await Promise.all([
    supabase
      .from('actors')
      .update({ display_name: d.name, bio: d.bio ?? null, avatar_color: d.primary_color })
      .eq('id', d.actor_id)
      .select('id'),
    supabase
      .from('organizations')
      .update({
        city: d.city ?? null,
        country: d.country ?? null,
        founded_year: d.founded_year ?? null,
        primary_color: d.primary_color,
      })
      .eq('id', d.org_id)
      .select('id'),
  ])
  const error = a.error ?? o.error
  if (error) return fail(dbErrorMessage(error))
  if (!a.data?.length || !o.data?.length) return fail('You don’t have permission to edit this organisation.')
  revalidatePath('/', 'layout')
  return ok(undefined, 'Saved.')
}

const memberSchema = z.object({ org_id: z.uuid(), handle: handleSchema, role: z.enum(ORG_ROLES) })

export async function setOrgMember(_: State, formData: FormData): Promise<State> {
  const parsed = memberSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_org_member', {
    p_org: parsed.data.org_id,
    p_handle: parsed.data.handle,
    p_role: parsed.data.role,
  })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(
    undefined,
    `@${parsed.data.handle} is now ${parsed.data.role === 'admin' ? 'an' : 'a'} ${parsed.data.role}.`,
  )
}

export async function removeOrgMember(orgId: string, profileId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('organization_members')
    .delete()
    .eq('org_id', orgId)
    .eq('profile_id', profileId)
    .select('profile_id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('You can’t remove that member.')
  revalidatePath('/', 'layout')
  return ok(undefined)
}
