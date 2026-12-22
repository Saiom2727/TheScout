import type { Database } from '@/lib/supabase/database.types'

type Enums = Database['v2']['Enums']
export type MatchStatus = Enums['match_status']

/** A match has been played (or is being played): its score, shoot-out and events are public. */
export const isPlayed = (status: MatchStatus) => status === 'live' || status === 'finished'
export type TrustLevel = Enums['trust_level']
export type EventType = Enums['event_type']
export type CompetitionFormat = Enums['competition_format']
export type Position = Enums['position']
export type MembershipRole = Enums['membership_role']
export type OrgKind = Enums['org_kind']
export type PersonRole = Enums['person_role']

export type TeamLite = {
  id: string
  slug: string
  name: string
  short_name: string | null
  primary_color: string
  secondary_color: string
  kit_pattern: string
  logo_path?: string | null
}

export type MatchRow = {
  id: string
  edition_id: string | null
  round_label: string | null
  kickoff_at: string | null
  timezone: string
  venue: string | null
  status: MatchStatus
  home_score: number
  away_score: number
  home_pens: number | null
  away_pens: number | null
  trust: TrustLevel
  locked_at: string | null
  bracket_round?: number | null
  home: TeamLite
  away: TeamLite
  edition?: { slug: string; season_label: string; competition: { name: string } } | null
}

export type PersonLite = {
  id: string
  display_name: string
  jersey_number: number | null
  profile_id: string | null
}

export type EventRow = {
  id: string
  match_id: string
  team_id: string
  type: EventType
  minute: number | null
  scorer: PersonLite | null
  assist: PersonLite | null
}

export const EVENT_LABELS: Record<EventType, string> = {
  goal: 'Goal',
  penalty_goal: 'Penalty goal',
  own_goal: 'Own goal',
  penalty_miss: 'Missed penalty',
  yellow_card: 'Yellow card',
  red_card: 'Red card',
  second_yellow: 'Second yellow',
  motm: 'Player of the match',
}

export const POSITIONS: Position[] = ['GK', 'DEF', 'MID', 'FWD']
export const POSITION_LABELS: Record<Position, string> = {
  GK: 'Goalkeepers',
  DEF: 'Defenders',
  MID: 'Midfielders',
  FWD: 'Forwards',
}
