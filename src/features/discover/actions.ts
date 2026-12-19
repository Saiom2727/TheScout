'use server'

import { avatarUrl } from '@/lib/avatar'
import { POSITION_LABELS } from '@/lib/sports/types'
import { createClient } from '@/lib/supabase/server'

/** One row in the Discover search dropdown; picking it opens `href`. */
export type DiscoverSuggestion = {
  href: string
  label: string
  sub?: string
  color?: string
  image?: string | null
}

export type DiscoverScope = 'people' | 'teams' | 'tournaments'

/**
 * Drop a leading @ and characters that mean something in a PostgREST filter.
 * Underscores stay: handles use them, and in ILIKE `_` still matches itself.
 */
function cleanTerm(q: string) {
  return q
    .trim()
    .replace(/^@/, '')
    .replace(/[%,()*\\]/g, '')
    .slice(0, 60)
}

/**
 * Suggestions while typing in the Discover search box. Public, like the
 * Discover page itself: reads go through RLS with the visitor's session.
 */
export async function discoverSuggestions(scope: DiscoverScope, q: string): Promise<DiscoverSuggestion[]> {
  const term = cleanTerm(q)
  if (!term) return []
  const supabase = await createClient()

  if (scope === 'people') {
    const { data } = await supabase
      .from('actors')
      .select(
        'handle, display_name, avatar_color, avatar_path, profile:profiles!profiles_actor_id_fkey(city, primary_position, person_roles(role))',
      )
      .eq('kind', 'person')
      .or(`handle.ilike.${term}%,display_name.ilike.%${term}%`)
      .limit(8)
    const t = term.toLowerCase()
    return (data ?? [])
      .map((a) => {
        const roles = a.profile?.person_roles.map((r) => r.role) ?? []
        const position = a.profile?.primary_position
        const what = roles.includes('player') && position ? POSITION_LABELS[position] : roles[0]
        return {
          href: `/u/${a.handle}`,
          label: a.display_name,
          sub: [`@${a.handle}`, what, a.profile?.city].filter(Boolean).join(' · '),
          color: a.avatar_color,
          image: avatarUrl(a.avatar_path),
          starts: a.handle.startsWith(t) || a.display_name.toLowerCase().startsWith(t),
        }
      })
      .sort((a, b) => Number(b.starts) - Number(a.starts))
      .map(({ starts: _starts, ...s }) => s)
  }

  if (scope === 'teams') {
    const { data } = await supabase
      .from('teams')
      .select('slug, name, city, age_group, primary_color, logo_path')
      .neq('kind', 'pickup')
      .ilike('name', `%${term}%`)
      .order('name')
      .limit(8)
    return (data ?? []).map((t) => ({
      href: `/teams/${t.slug}`,
      label: t.name,
      sub: [t.age_group, t.city].filter(Boolean).join(' · ') || undefined,
      color: t.primary_color,
      image: avatarUrl(t.logo_path),
    }))
  }

  const { data } = await supabase
    .from('competition_editions')
    .select('slug, season_label, location, primary_color, competition:competitions!inner(name)')
    .ilike('competition.name', `%${term}%`)
    .order('starts_on', { ascending: false })
    .limit(8)
  return (data ?? []).map((e) => ({
    href: `/tournaments/${e.slug}`,
    label: e.competition.name,
    sub: [e.season_label, e.location].filter(Boolean).join(' · ') || undefined,
    color: e.primary_color,
  }))
}
