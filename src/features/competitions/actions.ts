'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getMe } from '@/lib/auth/viewer'
import { reportError } from '@/lib/errors'
import { dbErrorMessage, formFields, handleSchema, hexColor, invalid, optionalText } from '@/lib/forms'
import { fail, ok, type ActionResult } from '@/lib/result'
import { roundRobin } from '@/lib/sports/standings'
import { createClient } from '@/lib/supabase/server'
import { isValidTimeZone, zonedLocalToUtc } from '@/lib/time'

type State = ActionResult | null

const optionalDate = z.iso
  .date()
  .optional()
  .or(z.literal('').transform(() => undefined))
const optionalUuid = z
  .uuid()
  .optional()
  .or(z.literal('').transform(() => undefined))
const timezone = z.string().trim().refine(isValidTimeZone, 'Unknown timezone.').default('UTC')
const groupLabel = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{0,4}$/, 'Use a short label like A or B.')
  .optional()
  .transform((v) => v || undefined)

const createSchema = z
  .object({
    name: z.string().trim().min(3, 'At least 3 characters.').max(80),
    season_label: z.string().trim().min(1, 'e.g. 2026').max(20),
    format: z.enum(['league', 'groups', 'knockout']).default('league'),
    starts_on: optionalDate,
    ends_on: optionalDate,
    timezone,
    location: optionalText(120),
    description: optionalText(2000),
    primary_color: hexColor,
    org_id: optionalUuid,
  })
  .refine((d) => !d.starts_on || !d.ends_on || d.ends_on >= d.starts_on, {
    message: 'The end date must be after the start.',
    path: ['ends_on'],
  })

export async function createCompetition(_: State, formData: FormData): Promise<State> {
  if (!(await getMe())) redirect('/onboarding')
  const parsed = createSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('create_competition', {
    p_name: d.name,
    p_season_label: d.season_label,
    p_format: d.format,
    p_starts_on: d.starts_on,
    p_ends_on: d.ends_on,
    p_timezone: d.timezone,
    p_location: d.location,
    p_description: d.description,
    p_primary_color: d.primary_color,
    p_org_id: d.org_id,
  })
  if (error) {
    reportError(error, { where: 'competitions.create', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  revalidatePath('/', 'layout')
  redirect(`/tournaments/${data.slug}/manage`)
}

const updateSchema = z.object({
  edition_id: z.uuid(),
  season_label: z.string().trim().min(1).max(20),
  starts_on: optionalDate,
  ends_on: optionalDate,
  timezone,
  location: optionalText(120),
  description: optionalText(2000),
  primary_color: hexColor,
  points_win: z.coerce.number().int().min(0).max(10),
  points_draw: z.coerce.number().int().min(0).max(10),
  points_loss: z.coerce.number().int().min(0).max(10),
  match_minutes: z.coerce.number().int().min(10).max(150),
})

export async function updateEdition(_: State, formData: FormData): Promise<State> {
  const parsed = updateSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const { edition_id, ...d } = parsed.data
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('competition_editions')
    .update({
      ...d,
      starts_on: d.starts_on ?? null,
      ends_on: d.ends_on ?? null,
      location: d.location ?? null,
      description: d.description ?? null,
    })
    .eq('id', edition_id)
    .select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('Only organisers can change settings.')
  revalidatePath('/', 'layout')
  return ok(undefined, 'Settings saved.')
}

export async function deleteEdition(editionId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('competition_editions')
    .delete()
    .eq('id', editionId)
    .select('id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('Only organisers can delete a competition.')
  revalidatePath('/', 'layout')
  redirect('/tournaments')
}

const entrySchema = z
  .object({
    edition_id: z.uuid(),
    team_id: optionalUuid,
    new_name: optionalText(60),
    new_short: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{0,4}$/)
      .optional()
      .transform((v) => v || undefined),
    new_color: hexColor,
    group_label: groupLabel,
  })
  .refine((d) => d.team_id || d.new_name, {
    message: 'Pick one of your teams or name a new one.',
    path: ['new_name'],
  })

export async function addEntry(_: State, formData: FormData): Promise<State> {
  const parsed = entrySchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { data: ed } = await supabase
    .from('competition_editions')
    .select('format')
    .eq('id', d.edition_id)
    .single()
  if (ed?.format === 'groups' && !d.group_label)
    return fail('Pick a group for this team.', { group_label: ['Enter a group, e.g. A.'] })

  let teamId = d.team_id
  if (!teamId) {
    const { data: team, error } = await supabase.rpc('create_team', {
      p_name: d.new_name!,
      p_short_name: d.new_short,
      p_primary_color: d.new_color,
    })
    if (error) return fail(dbErrorMessage(error))
    teamId = team.id
  }
  const { error } = await supabase
    .from('entries')
    .insert({ edition_id: d.edition_id, team_id: teamId, group_label: d.group_label ?? null })
  if (error) {
    if (error.code === '23505') return fail('That team is already entered.')
    return fail(dbErrorMessage(error))
  }
  revalidatePath('/', 'layout')
  return ok(undefined, 'Team entered.')
}

/** Move an entered team to another group (organisers; RLS checks). */
export async function setEntryGroup(editionId: string, teamId: string, label: string): Promise<ActionResult> {
  const parsed = groupLabel.safeParse(label)
  if (!parsed.success || !parsed.data) return fail('Use a short label like A or B.')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('entries')
    .update({ group_label: parsed.data })
    .eq('edition_id', editionId)
    .eq('team_id', teamId)
    .select('team_id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('Only organisers can change groups.')
  revalidatePath('/', 'layout')
  return ok(undefined)
}

export async function removeEntry(editionId: string, teamId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.from('entries').delete().eq('edition_id', editionId).eq('team_id', teamId)
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined)
}

const generateSchema = z.object({
  edition_id: z.uuid(),
  first_kickoff: z.string().optional(),
  days_between: z.coerce.number().int().min(0).max(60).default(7),
  double_round: z
    .literal('on')
    .optional()
    .transform((v) => v === 'on'),
})

export async function generateFixtures(_: State, formData: FormData): Promise<State> {
  const parsed = generateSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()

  const { data: edition } = await supabase
    .from('competition_editions')
    .select('id, timezone')
    .eq('id', d.edition_id)
    .single()
  if (!edition) return fail('Competition not found.')
  const { count } = await supabase
    .from('matches')
    .select('id', { count: 'exact', head: true })
    .eq('edition_id', d.edition_id)
  if (count) return fail('This competition already has fixtures. Delete them first to regenerate.')
  const { data: entries } = await supabase
    .from('entries')
    .select('team_id, group_label')
    .eq('edition_id', d.edition_id)
  if (!entries || entries.length < 2) return fail('Enter at least 2 teams first.')

  const first = d.first_kickoff ? zonedLocalToUtc(d.first_kickoff, edition.timezone) : null
  if (d.first_kickoff && !first) return fail('Check the first kick-off time.')

  const groups = new Map<string, string[]>()
  for (const e of entries)
    groups.set(e.group_label ?? '', [...(groups.get(e.group_label ?? '') ?? []), e.team_id])

  const rows: {
    kind: 'competition'
    edition_id: string
    home_team_id: string
    away_team_id: string
    round_label: string
    kickoff_at: string | null
    timezone: string
  }[] = []
  for (const [group, teamIds] of groups) {
    roundRobin(teamIds, d.double_round).forEach((pairs, r) => {
      const kickoff = first
        ? new Date(new Date(first).getTime() + r * d.days_between * 86_400_000).toISOString()
        : null
      for (const [home, away] of pairs) {
        rows.push({
          kind: 'competition',
          edition_id: d.edition_id,
          home_team_id: home,
          away_team_id: away,
          round_label: group ? `Group ${group} · MD ${r + 1}` : `Matchday ${r + 1}`,
          kickoff_at: kickoff,
          timezone: edition.timezone,
        })
      }
    })
  }
  if (!rows.length) return fail('Each group needs at least 2 teams.')
  const { error } = await supabase.from('matches').insert(rows)
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, `Created ${rows.length} fixtures.`)
}

const fixtureSchema = z
  .object({
    edition_id: z.uuid(),
    home_team_id: z.uuid({ message: 'Pick the home team.' }),
    away_team_id: z.uuid({ message: 'Pick the away team.' }),
    round_label: optionalText(40),
    kickoff_local: z.string().optional(),
    venue: optionalText(120),
  })
  .refine((d) => d.home_team_id !== d.away_team_id, {
    message: 'A team can’t play itself.',
    path: ['away_team_id'],
  })

export async function addFixture(_: State, formData: FormData): Promise<State> {
  const parsed = fixtureSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { data: edition } = await supabase
    .from('competition_editions')
    .select('timezone')
    .eq('id', d.edition_id)
    .single()
  if (!edition) return fail('Competition not found.')
  const kickoff = d.kickoff_local ? zonedLocalToUtc(d.kickoff_local, edition.timezone) : null
  const { error } = await supabase.from('matches').insert({
    kind: 'competition',
    edition_id: d.edition_id,
    home_team_id: d.home_team_id,
    away_team_id: d.away_team_id,
    round_label: d.round_label ?? null,
    kickoff_at: kickoff,
    timezone: edition.timezone,
    venue: d.venue ?? null,
  })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, 'Fixture added.')
}

const staffSchema = z.object({
  edition_id: z.uuid(),
  handle: handleSchema,
  role: z.enum(['organizer', 'scorekeeper']),
})

export async function setStaff(_: State, formData: FormData): Promise<State> {
  const parsed = staffSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_competition_staff', {
    p_edition: parsed.data.edition_id,
    p_handle: parsed.data.handle,
    p_role: parsed.data.role,
  })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, `@${parsed.data.handle} added as ${parsed.data.role}.`)
}

export async function removeStaff(editionId: string, profileId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('competition_staff')
    .delete()
    .eq('edition_id', editionId)
    .eq('profile_id', profileId)
    .select('profile_id')
  if (error) return fail(dbErrorMessage(error))
  if (!data?.length) return fail('You can’t remove that person.')
  revalidatePath('/', 'layout')
  return ok(undefined)
}

/** Knockout: draw the bracket (random order, or entry order) and create the first matches. */
export async function drawBracket(editionId: string, random: boolean): Promise<ActionResult> {
  const supabase = await createClient()
  const { data: entries } = await supabase
    .from('entries')
    .select('team_id, created_at')
    .eq('edition_id', editionId)
    .order('created_at')
  const ids = (entries ?? []).map((e) => e.team_id)
  if (random) {
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
    }
  }
  const { error } = await supabase.rpc('generate_bracket', { p_edition: editionId, p_teams: ids })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, 'Bracket drawn.')
}
