export type TeamLite = {
  id: string
  slug: string
  name: string
  short_name: string | null
  logo_url: string | null
  primary_color: string
}

export type Team = TeamLite & {
  sport: string
  city: string | null
  bio: string | null
  founded_year: number | null
  created_by: string | null
  created_at: string
}

export type MemberRole = 'player' | 'coach' | 'staff'

export type TeamMember = {
  id: string
  team_id: string
  profile_id: string | null
  claim_profile_id: string | null
  display_name: string
  role: MemberRole
  staff_title: string | null
  jersey_number: number | null
  position: string | null
  is_captain: boolean
  active: boolean
}

export type TournamentFormat = 'league' | 'knockout' | 'groups'

export type Tournament = {
  id: string
  slug: string
  name: string
  sport: string
  format: TournamentFormat
  description: string | null
  location: string | null
  start_date: string | null
  end_date: string | null
  logo_url: string | null
  primary_color: string
  points_win: number
  points_draw: number
  points_loss: number
  host_id: string | null
  created_at: string
}

export type MatchStatus = 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled'

export type Match = {
  id: string
  tournament_id: string | null
  round: string | null
  kickoff_at: string | null
  venue: string | null
  status: MatchStatus
  home_score: number
  away_score: number
  home_penalties: number | null
  away_penalties: number | null
  home: TeamLite
  away: TeamLite
  tournament?: { slug: string; name: string } | null
}

export type MatchEventType =
  | 'goal'
  | 'penalty_goal'
  | 'own_goal'
  | 'penalty_miss'
  | 'yellow_card'
  | 'red_card'

export type MatchEvent = {
  id: string
  match_id: string
  team_id: string
  member_id: string | null
  assist_member_id: string | null
  type: MatchEventType
  minute: number | null
  scorer: Pick<TeamMember, 'id' | 'display_name' | 'jersey_number' | 'profile_id'> | null
  assist: Pick<TeamMember, 'id' | 'display_name' | 'jersey_number' | 'profile_id'> | null
}

export const GOAL_TYPES: MatchEventType[] = ['goal', 'penalty_goal', 'own_goal']

export const EVENT_LABELS: Record<MatchEventType, string> = {
  goal: 'Goal',
  penalty_goal: 'Penalty goal',
  own_goal: 'Own goal',
  penalty_miss: 'Missed penalty',
  yellow_card: 'Yellow card',
  red_card: 'Red card',
}

export const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'] as const
