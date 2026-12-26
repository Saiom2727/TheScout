'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getMe } from '@/lib/auth/viewer'
import { reportError } from '@/lib/errors'
import { dbErrorMessage, formFields, handleSchema, hexColor, invalid, optionalText } from '@/lib/forms'
import { fail, ok, type ActionResult } from '@/lib/result'
import { scheduleRounds } from '@/lib/sports/schedule'
import { computeStandings, knockoutSeeds, roundRobin } from '@/lib/sports/standings'
import { createClient } from '@/lib/supabase/server'
import { AVATAR_BUCKET } from '@/lib/avatar'
import { MAX_CAPTION, MAX_TOURNAMENT_PHOTOS, thumbPath, TOURNAMENT_PHOTO_BUCKET } from '@/lib/match-photos'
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
    team_size: z.coerce
      .number()
      .int()
      .min(3)
      .max(11)
      .optional()
      .or(z.literal('').transform(() => undefined)),
    start_time: z
      .string()
      .regex(/^\d{2}:\d{2}$/, 'Pick a time.')
      .optional()
      .or(z.literal('').transform(() => undefined)),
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
  if (d.team_size || d.start_time)
    await supabase
      .from('competition_editions')
      .update({ team_size: d.team_size ?? null, start_time: d.start_time ?? null })
      .eq('id', data.id)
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
  team_size: z.coerce
    .number()
    .int()
    .min(3)
    .max(11)
    .optional()
    .or(z.literal('').transform(() => undefined)),
  start_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Pick a time.')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  registration_open: z
    .literal('on')
    .optional()
    .transform((v) => v === 'on'),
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
      team_size: d.team_size ?? null,
      start_time: d.start_time ?? null,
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
  .refine((d) => d.team_id || !d.new_name || d.new_name.length >= 2, {
    message: 'Team name needs at least 2 characters.',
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
  interval_unit: z.enum(['days', 'minutes']).default('days'),
  days_between: z.coerce.number().int().min(1).max(60).default(7),
  minutes_between: z.coerce.number().int().min(5).max(480).default(30),
  pitches: z.coerce.number().int().min(1).max(8).default(1),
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
    .is('bracket_round', null)
  if (count)
    return fail('This competition already has fixtures. Use “Reset unplayed fixtures” first to regenerate.')
  const { data: entries } = await supabase
    .from('entries')
    .select('team_id, group_label')
    .eq('edition_id', d.edition_id)
    .order('created_at') // entry order decides home/away, so fixtures are reproducible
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
  const perGroup = [...groups].map(([group, teamIds]) =>
    roundRobin(teamIds, d.double_round).map((pairs) => pairs.map(([home, away]) => ({ group, home, away }))),
  )
  const firstAt = first ? new Date(first) : null
  const mode =
    d.interval_unit === 'minutes'
      ? ({ mode: 'minutes', minutes: d.minutes_between, pitches: d.pitches } as const)
      : ({ mode: 'days', days: d.days_between } as const)
  for (const f of scheduleRounds(perGroup, firstAt, mode, (p) => [p.home, p.away])) {
    rows.push({
      kind: 'competition',
      edition_id: d.edition_id,
      home_team_id: f.home,
      away_team_id: f.away,
      round_label: f.group ? `Group ${f.group} · MD ${f.round + 1}` : `Matchday ${f.round + 1}`,
      kickoff_at: f.kickoff?.toISOString() ?? null,
      timezone: edition.timezone,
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

// ---------------------------------------------------------------- groups

const GROUP_LABELS = 'ABCDEFGH'

/** Randomly split the entered teams into `count` groups (as even as possible). Organisers can then move teams. */
export async function drawGroups(editionId: string, count: number): Promise<ActionResult> {
  if (!Number.isInteger(count) || count < 2 || count > 8) return fail('Pick 2–8 groups.')
  const supabase = await createClient()
  const [{ data: entries }, { count: fixtures }] = await Promise.all([
    supabase.from('entries').select('team_id').eq('edition_id', editionId),
    supabase
      .from('matches')
      .select('id', { count: 'exact', head: true })
      .eq('edition_id', editionId)
      .is('bracket_round', null),
  ])
  const ids = (entries ?? []).map((e) => e.team_id)
  if (fixtures) return fail('Reset the group fixtures first, then draw again.')
  if (ids.length < count * 2) return fail(`${count} groups need at least ${count * 2} teams.`)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
  }
  for (const [i, teamId] of ids.entries()) {
    const { data, error } = await supabase
      .from('entries')
      .update({ group_label: GROUP_LABELS[i % count]! })
      .eq('edition_id', editionId)
      .eq('team_id', teamId)
      .select('team_id')
    if (error) return fail(dbErrorMessage(error))
    if (!data?.length) return fail('Only organisers can change groups.')
  }
  revalidatePath('/', 'layout')
  return ok(undefined, `Drawn into ${count} groups.`)
}

/** Delete group/league fixtures that haven’t started, so groups can change and fixtures be regenerated. */
export async function resetUnplayedFixtures(editionId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('matches')
    .delete()
    .eq('edition_id', editionId)
    .is('bracket_round', null)
    .eq('status', 'scheduled')
    .select('id')
  if (error) return fail(dbErrorMessage(error))
  const { count: left } = await supabase
    .from('matches')
    .select('id', { count: 'exact', head: true })
    .eq('edition_id', editionId)
    .is('bracket_round', null)
  revalidatePath('/', 'layout')
  if (left)
    return fail(`Deleted ${data?.length ?? 0} unplayed fixtures; ${left} started or played ones were kept.`)
  return ok(undefined, `Deleted ${data?.length ?? 0} fixtures.`)
}

/** Group stage → knockout: the best `perGroup` of each table go into a bracket. */
export async function generateKnockoutStage(editionId: string, perGroup: number): Promise<ActionResult> {
  if (!Number.isInteger(perGroup) || perGroup < 1 || perGroup > 8) return fail('Pick 1–8 teams per group.')
  const supabase = await createClient()
  const [{ data: edition }, { data: entries }, { data: matches }] = await Promise.all([
    supabase
      .from('competition_editions')
      .select('format, points_win, points_draw, points_loss')
      .eq('id', editionId)
      .single(),
    supabase
      .from('entries')
      .select('group_label, team:teams!inner(id, slug, name, short_name, primary_color)')
      .eq('edition_id', editionId),
    supabase
      .from('matches')
      .select(
        'status, kickoff_at, home_score, away_score, bracket_round, home:teams!matches_home_team_id_fkey(id), away:teams!matches_away_team_id_fkey(id)',
      )
      .eq('edition_id', editionId)
      .is('bracket_round', null),
  ])
  if (!edition || edition.format !== 'groups') return fail('This is for group-stage competitions.')
  const list = (matches ?? []) as unknown as Parameters<typeof computeStandings>[1]
  if (!list.length) return fail('Play the group stage first.')
  if (list.some((m) => m.status !== 'finished' && m.status !== 'cancelled'))
    return fail('Finish every group match first (or mark it cancelled).')
  const tables = computeStandings(
    (entries ?? []) as unknown as Parameters<typeof computeStandings>[0],
    list,
    edition,
  ).filter((t) => t.group)
  if (tables.length < 1) return fail('Put teams into groups first.')
  const seeds = knockoutSeeds(
    tables.map((t) =>
      t.rows.map((r) => ({
        id: r.team.id,
        played: r.played,
        points: r.points,
        goalDiff: r.goalDiff,
        goalsFor: r.goalsFor,
      })),
    ),
    perGroup,
  )
  if (seeds.length < 2) return fail('At least 2 teams need to qualify.')
  const { error } = await supabase.rpc('generate_bracket', { p_edition: editionId, p_teams: seeds })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, `Knockout stage created with ${seeds.length} teams.`)
}

/** Undo the knockout stage (before any knockout match has started). */
export async function undoKnockoutStage(editionId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('reset_bracket', { p_edition: editionId })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, 'Knockout stage undone.')
}

/** Change the seeding (best seed first) and redraw the first round. */
export async function redrawBracket(editionId: string, teamIds: string[]): Promise<ActionResult> {
  if (!Array.isArray(teamIds) || teamIds.some((id) => !z.uuid().safeParse(id).success))
    return fail('Check the seeding.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('redraw_bracket', { p_edition: editionId, p_teams: teamIds })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, 'Bracket updated.')
}

/** Take every team out of its group again (before fixtures exist). */
export async function clearGroups(editionId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { count: fixtures } = await supabase
    .from('matches')
    .select('id', { count: 'exact', head: true })
    .eq('edition_id', editionId)
    .is('bracket_round', null)
  if (fixtures) return fail('Reset the group fixtures first, then clear the groups.')
  const { data, error } = await supabase
    .from('entries')
    .update({ group_label: null })
    .eq('edition_id', editionId)
    .not('group_label', 'is', null)
    .select('team_id')
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, data?.length ? 'Groups cleared.' : 'No teams were in a group.')
}

// ---------------------------------------------------------------- logo and photos

/** Save (or clear) the tournament's logo after the browser uploaded it to the organiser's own folder. */
export async function setEditionLogo(editionId: string, path: string | null): Promise<ActionResult> {
  const me = await getMe()
  if (!me) return fail('Sign in first.')
  if (path !== null && !new RegExp(`^${me.id}/tournament-\\d{10,16}\\.(webp|png)$`).test(path))
    return fail('That upload didn’t work. Try again.')
  const supabase = await createClient()
  const { data: before } = await supabase
    .from('competition_editions')
    .select('logo_path')
    .eq('id', editionId)
    .single()
  const { data, error } = await supabase
    .from('competition_editions')
    .update({ logo_path: path })
    .eq('id', editionId)
    .select('id')
  if (error) {
    reportError(error, { where: 'competitions.setEditionLogo', code: error.code ?? 'none' })
    return fail(dbErrorMessage(error))
  }
  if (!data?.length) return fail('Only the tournament’s organisers can change its logo.')
  // The old file may sit in another organiser's folder; then storage refuses and it stays (harmless).
  if (before?.logo_path && before.logo_path !== path)
    await supabase.storage.from(AVATAR_BUCKET).remove([before.logo_path])
  revalidatePath('/', 'layout')
  return ok(undefined, path ? 'Logo updated.' : 'Logo removed.')
}

const photoInput = z.object({
  path: z.string(),
  caption: z
    .string()
    .trim()
    .max(MAX_CAPTION)
    .optional()
    .transform((v) => v || undefined),
  width: z.number().int().min(1).max(4096),
  height: z.number().int().min(1).max(4096),
})

/**
 * Save behind-the-scenes photos the browser already uploaded to storage (full +
 * thumbnail each). If the rows can't be saved, the uploaded files are removed again.
 */
export async function addTournamentPhotos(
  editionId: string,
  photos: z.input<typeof photoInput>[],
): Promise<ActionResult> {
  const me = await getMe()
  if (!me) return fail('Sign in first.')
  const parsed = z.array(photoInput).min(1).max(MAX_TOURNAMENT_PHOTOS).safeParse(photos)
  if (!z.uuid().safeParse(editionId).success || !parsed.success)
    return fail('That upload didn’t work. Try again.')
  const own = new RegExp(`^${editionId}/${me.id}/\\d{10,16}\\.(webp|jpg)$`)
  const supabase = await createClient()
  const files = parsed.data.flatMap((p) => [p.path, thumbPath(p.path)])
  if (!parsed.data.every((p) => own.test(p.path))) {
    await supabase.storage
      .from(TOURNAMENT_PHOTO_BUCKET)
      .remove(files.filter((f) => f.startsWith(`${editionId}/${me.id}/`)))
    return fail('That upload didn’t work. Try again.')
  }
  const { error } = await supabase.from('edition_photos').insert(
    parsed.data.map((p) => ({
      edition_id: editionId,
      path: p.path,
      caption: p.caption ?? null,
      width: p.width,
      height: p.height,
    })),
  )
  if (error) {
    await supabase.storage.from(TOURNAMENT_PHOTO_BUCKET).remove(files)
    if (error.code !== 'P0001' && error.code !== '42501')
      reportError(error, { where: 'competitions.addTournamentPhotos', code: error.code ?? 'none' })
    return fail(
      error.code === '42501'
        ? 'Only the tournament’s organisers and helpers can add photos.'
        : dbErrorMessage(error),
    )
  }
  revalidatePath('/', 'layout')
  const n = parsed.data.length
  return ok(undefined, n === 1 ? 'Photo added.' : `${n} photos added.`)
}

/** Remove a photo (its uploader, or an organiser) and its files. */
export async function deleteTournamentPhoto(photoId: string, editionId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(photoId).success) return fail('Photo not found.')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('edition_photos')
    .delete()
    .eq('id', photoId)
    .eq('edition_id', editionId)
    .select('path')
  if (error) return fail(dbErrorMessage(error))
  const row = data?.[0]
  if (!row) return fail('Only whoever posted it or an organiser can remove this photo.')
  const { error: storageError } = await supabase.storage
    .from(TOURNAMENT_PHOTO_BUCKET)
    .remove([row.path, thumbPath(row.path)])
  if (storageError)
    reportError(storageError, { where: 'competitions.deleteTournamentPhoto', code: 'storage' })
  revalidatePath('/', 'layout')
  return ok(undefined, 'Photo removed.')
}

// ---------------------------------------------------------------- invite link

export async function setInviteLink(editionId: string, enable: boolean): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_edition_invite_link', { p_edition: editionId, p_enable: enable })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined)
}

const joinSchema = z
  .object({
    code: z.string().regex(/^[a-f0-9]{32}$/i, 'This invite link is broken.'),
    team_id: optionalUuid,
    new_name: optionalText(60),
    new_short: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{0,4}$/, 'Up to 4 letters or numbers.')
      .optional()
      .transform((v) => v || undefined),
    new_color: hexColor,
  })
  .refine((d) => d.team_id || (d.new_name && d.new_name.length >= 2), {
    message: 'Pick your team or name a new one.',
    path: ['new_name'],
  })

/** Enter a team through a tournament invite link (an existing team you run, or a new one). */
export async function joinByInvite(_: State, formData: FormData): Promise<State> {
  if (!(await getMe())) redirect('/onboarding')
  const parsed = joinSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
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
  const { data: slug, error } = await supabase.rpc('join_edition_by_invite', {
    p_code: d.code.toLowerCase(),
    p_team: teamId,
  })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  redirect(`/tournaments/${slug}/teams?joined=1`)
}

// ---------------------------------------------------------------- conclude

const concludeSchema = z.object({ edition_id: z.uuid(), champion_team_id: optionalUuid })

export async function concludeEdition(_: State, formData: FormData): Promise<State> {
  const parsed = concludeSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_edition_concluded', {
    p_edition: parsed.data.edition_id,
    p_concluded: true,
    p_champion: parsed.data.champion_team_id,
  })
  if (error) return fail(dbErrorMessage(error))
  const { data: e } = await supabase
    .from('competition_editions')
    .select('slug')
    .eq('id', parsed.data.edition_id)
    .single()
  revalidatePath('/', 'layout')
  // The tournament home now shows the champion, awards and share cards.
  redirect(e ? `/tournaments/${e.slug}` : '/tournaments')
}

export async function reopenEdition(editionId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_edition_concluded', { p_edition: editionId, p_concluded: false })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined)
}

// ---------------------------------------------------------------- join requests

const requestSchema = z
  .object({
    edition_id: z.uuid(),
    slug: z.string().min(1),
    team_id: optionalUuid,
    team_name: optionalText(60),
    contact_name: z.string().trim().min(2, 'Add your name.').max(60),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9 ()-]{5,19}$/, 'Enter a phone number (digits, spaces, + ( ) -).'),
    note: optionalText(280),
  })
  .refine((d) => d.team_id || (d.team_name && d.team_name.length >= 2), {
    message: 'Name your team.',
    path: ['team_name'],
  })

/** A visitor asks the organisers to let their team in (with a phone number to reach them). */
export async function requestEntry(_: State, formData: FormData): Promise<State> {
  if (!(await getMe())) redirect('/onboarding')
  const parsed = requestSchema.safeParse(formFields(formData))
  if (!parsed.success) return invalid(parsed.error)
  const d = parsed.data
  const supabase = await createClient()
  const { error } = await supabase.rpc('request_entry', {
    p_edition: d.edition_id,
    p_team: d.team_id ?? undefined,
    p_team_name: d.team_id ? undefined : d.team_name,
    p_contact: d.contact_name,
    p_phone: d.phone,
    p_note: d.note,
  })
  if (error?.code === '23505' && /team called/i.test(error.message))
    return fail(error.message, { team_name: [error.message] })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, 'Request sent. The organiser will review it and may call you.')
}

export async function resolveEntryRequest(
  requestId: string,
  accept: boolean,
  group?: string,
): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('resolve_entry_request', {
    p_request: requestId,
    p_accept: accept,
    p_group: group || undefined,
  })
  if (error) return fail(dbErrorMessage(error))
  revalidatePath('/', 'layout')
  return ok(undefined, accept ? 'Team added.' : 'Request declined.')
}
