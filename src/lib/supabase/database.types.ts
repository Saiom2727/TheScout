export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  v2: {
    Tables: {
      actors: {
        Row: {
          avatar_color: string
          avatar_path: string | null
          bio: string | null
          created_at: string
          display_name: string
          handle: string
          id: string
          kind: Database['v2']['Enums']['actor_kind']
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_color?: string
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          display_name: string
          handle: string
          id?: string
          kind: Database['v2']['Enums']['actor_kind']
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          avatar_color?: string
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string
          handle?: string
          id?: string
          kind?: Database['v2']['Enums']['actor_kind']
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      bracket_seeds: {
        Row: {
          edition_id: string
          seed: number
          team_id: string
        }
        ComputedFields: never
        Insert: {
          edition_id: string
          seed: number
          team_id: string
        }
        Update: {
          edition_id?: string
          seed?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'bracket_seeds_edition_id_fkey'
            columns: ['edition_id']
            isOneToOne: false
            referencedRelation: 'competition_editions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'bracket_seeds_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      competition_editions: {
        Row: {
          bracket_size: number | null
          champion_team_id: string | null
          competition_id: string
          concluded_at: string | null
          created_at: string
          description: string | null
          ends_on: string | null
          format: Database['v2']['Enums']['competition_format']
          id: string
          location: string | null
          logo_path: string | null
          match_minutes: number
          points_draw: number
          points_loss: number
          points_win: number
          primary_color: string
          registration_open: boolean
          season_label: string
          slug: string
          start_time: string | null
          starts_on: string | null
          team_size: number | null
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bracket_size?: number | null
          champion_team_id?: string | null
          competition_id: string
          concluded_at?: string | null
          created_at?: string
          description?: string | null
          ends_on?: string | null
          format?: Database['v2']['Enums']['competition_format']
          id?: string
          location?: string | null
          logo_path?: string | null
          match_minutes?: number
          points_draw?: number
          points_loss?: number
          points_win?: number
          primary_color?: string
          registration_open?: boolean
          season_label: string
          slug: string
          start_time?: string | null
          starts_on?: string | null
          team_size?: number | null
          timezone?: string
          updated_at?: string
        }
        Update: {
          bracket_size?: number | null
          champion_team_id?: string | null
          competition_id?: string
          concluded_at?: string | null
          created_at?: string
          description?: string | null
          ends_on?: string | null
          format?: Database['v2']['Enums']['competition_format']
          id?: string
          location?: string | null
          logo_path?: string | null
          match_minutes?: number
          points_draw?: number
          points_loss?: number
          points_win?: number
          primary_color?: string
          registration_open?: boolean
          season_label?: string
          slug?: string
          start_time?: string | null
          starts_on?: string | null
          team_size?: number | null
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'competition_editions_champion_team_id_fkey'
            columns: ['champion_team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'competition_editions_competition_id_fkey'
            columns: ['competition_id']
            isOneToOne: false
            referencedRelation: 'competitions'
            referencedColumns: ['id']
          },
        ]
      }
      competition_staff: {
        Row: {
          added_by: string | null
          created_at: string
          edition_id: string
          profile_id: string
          role: Database['v2']['Enums']['staff_role']
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          edition_id: string
          profile_id: string
          role: Database['v2']['Enums']['staff_role']
        }
        Update: {
          added_by?: string | null
          created_at?: string
          edition_id?: string
          profile_id?: string
          role?: Database['v2']['Enums']['staff_role']
        }
        Relationships: [
          {
            foreignKeyName: 'competition_staff_added_by_fkey'
            columns: ['added_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'competition_staff_edition_id_fkey'
            columns: ['edition_id']
            isOneToOne: false
            referencedRelation: 'competition_editions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'competition_staff_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      competitions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          org_id: string | null
          sport: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          org_id?: string | null
          sport?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          org_id?: string | null
          sport?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'competitions_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'competitions_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          last_read_at: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          last_read_at?: string
          profile_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'conversation_members_conversation_id_fkey'
            columns: ['conversation_id']
            isOneToOne: false
            referencedRelation: 'conversations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'conversation_members_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string
        }
        Relationships: []
      }
      edition_invite_links: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          edition_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          edition_id: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          edition_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'edition_invite_links_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'edition_invite_links_edition_id_fkey'
            columns: ['edition_id']
            isOneToOne: true
            referencedRelation: 'competition_editions'
            referencedColumns: ['id']
          },
        ]
      }
      edition_photos: {
        Row: {
          caption: string | null
          created_at: string
          edition_id: string
          height: number
          id: string
          path: string
          uploaded_by: string | null
          width: number
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          edition_id: string
          height: number
          id?: string
          path: string
          uploaded_by?: string | null
          width: number
        }
        Update: {
          caption?: string | null
          created_at?: string
          edition_id?: string
          height?: number
          id?: string
          path?: string
          uploaded_by?: string | null
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: 'edition_photos_edition_id_fkey'
            columns: ['edition_id']
            isOneToOne: false
            referencedRelation: 'competition_editions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'edition_photos_uploaded_by_fkey'
            columns: ['uploaded_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      entries: {
        Row: {
          created_at: string
          edition_id: string
          group_label: string | null
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edition_id: string
          group_label?: string | null
          team_id: string
        }
        Update: {
          created_at?: string
          edition_id?: string
          group_label?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'entries_edition_id_fkey'
            columns: ['edition_id']
            isOneToOne: false
            referencedRelation: 'competition_editions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'entries_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      entry_invites: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          edition_id: string
          group_label: string | null
          id: string
          invited_by: string | null
          status: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          edition_id: string
          group_label?: string | null
          id?: string
          invited_by?: string | null
          status?: string
          team_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          edition_id?: string
          group_label?: string | null
          id?: string
          invited_by?: string | null
          status?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'entry_invites_decided_by_fkey'
            columns: ['decided_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'entry_invites_edition_id_fkey'
            columns: ['edition_id']
            isOneToOne: false
            referencedRelation: 'competition_editions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'entry_invites_invited_by_fkey'
            columns: ['invited_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'entry_invites_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      entry_requests: {
        Row: {
          contact_name: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          edition_id: string
          id: string
          note: string | null
          phone: string
          requested_by: string
          status: string
          team_id: string | null
          team_name: string | null
        }
        ComputedFields: never
        Insert: {
          contact_name: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          edition_id: string
          id?: string
          note?: string | null
          phone: string
          requested_by: string
          status?: string
          team_id?: string | null
          team_name?: string | null
        }
        Update: {
          contact_name?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          edition_id?: string
          id?: string
          note?: string | null
          phone?: string
          requested_by?: string
          status?: string
          team_id?: string | null
          team_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'entry_requests_decided_by_fkey'
            columns: ['decided_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'entry_requests_edition_id_fkey'
            columns: ['edition_id']
            isOneToOne: false
            referencedRelation: 'competition_editions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'entry_requests_requested_by_fkey'
            columns: ['requested_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'entry_requests_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          followee_actor_id: string
          follower_profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          followee_actor_id: string
          follower_profile_id: string
        }
        Update: {
          created_at?: string
          followee_actor_id?: string
          follower_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'follows_followee_actor_id_fkey'
            columns: ['followee_actor_id']
            isOneToOne: false
            referencedRelation: 'actors'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'follows_follower_profile_id_fkey'
            columns: ['follower_profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      match_events: {
        Row: {
          assist_membership_id: string | null
          client_event_id: string | null
          created_at: string
          created_by: string | null
          id: string
          match_id: string
          membership_id: string | null
          minute: number | null
          replaces_event: string | null
          seq: number
          team_id: string
          type: Database['v2']['Enums']['event_type']
          updated_at: string
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          assist_membership_id?: string | null
          client_event_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          match_id: string
          membership_id?: string | null
          minute?: number | null
          replaces_event?: string | null
          seq?: never
          team_id: string
          type: Database['v2']['Enums']['event_type']
          updated_at?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          assist_membership_id?: string | null
          client_event_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          match_id?: string
          membership_id?: string | null
          minute?: number | null
          replaces_event?: string | null
          seq?: never
          team_id?: string
          type?: Database['v2']['Enums']['event_type']
          updated_at?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'match_events_assist_membership_id_fkey'
            columns: ['assist_membership_id']
            isOneToOne: false
            referencedRelation: 'team_memberships'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'match_events_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'match_events_match_id_fkey'
            columns: ['match_id']
            isOneToOne: false
            referencedRelation: 'matches'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'match_events_membership_id_fkey'
            columns: ['membership_id']
            isOneToOne: false
            referencedRelation: 'team_memberships'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'match_events_replaces_event_fkey'
            columns: ['replaces_event']
            isOneToOne: false
            referencedRelation: 'match_events'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'match_events_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'match_events_voided_by_fkey'
            columns: ['voided_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      match_photos: {
        Row: {
          caption: string | null
          created_at: string
          height: number
          id: string
          match_id: string
          path: string
          uploaded_by: string | null
          width: number
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          height: number
          id?: string
          match_id: string
          path: string
          uploaded_by?: string | null
          width: number
        }
        Update: {
          caption?: string | null
          created_at?: string
          height?: number
          id?: string
          match_id?: string
          path?: string
          uploaded_by?: string | null
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: 'match_photos_match_id_fkey'
            columns: ['match_id']
            isOneToOne: false
            referencedRelation: 'matches'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'match_photos_uploaded_by_fkey'
            columns: ['uploaded_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      matches: {
        Row: {
          away_pens: number | null
          away_score: number
          away_team_id: string
          bracket_round: number | null
          bracket_slot: number | null
          client_request_id: string | null
          created_at: string
          created_by: string | null
          dispute_reason: string | null
          edition_id: string | null
          finalized_at: string | null
          home_pens: number | null
          home_score: number
          home_team_id: string
          id: string
          kickoff_at: string | null
          kind: Database['v2']['Enums']['match_kind']
          locked_at: string | null
          locked_by: string | null
          logged_by_team: string | null
          round_label: string | null
          status: Database['v2']['Enums']['match_status']
          timezone: string
          trust: Database['v2']['Enums']['trust_level']
          updated_at: string
          venue: string | null
        }
        ComputedFields: never
        Insert: {
          away_pens?: number | null
          away_score?: number
          away_team_id: string
          bracket_round?: number | null
          bracket_slot?: number | null
          client_request_id?: string | null
          created_at?: string
          created_by?: string | null
          dispute_reason?: string | null
          edition_id?: string | null
          finalized_at?: string | null
          home_pens?: number | null
          home_score?: number
          home_team_id: string
          id?: string
          kickoff_at?: string | null
          kind?: Database['v2']['Enums']['match_kind']
          locked_at?: string | null
          locked_by?: string | null
          logged_by_team?: string | null
          round_label?: string | null
          status?: Database['v2']['Enums']['match_status']
          timezone?: string
          trust?: Database['v2']['Enums']['trust_level']
          updated_at?: string
          venue?: string | null
        }
        Update: {
          away_pens?: number | null
          away_score?: number
          away_team_id?: string
          bracket_round?: number | null
          bracket_slot?: number | null
          client_request_id?: string | null
          created_at?: string
          created_by?: string | null
          dispute_reason?: string | null
          edition_id?: string | null
          finalized_at?: string | null
          home_pens?: number | null
          home_score?: number
          home_team_id?: string
          id?: string
          kickoff_at?: string | null
          kind?: Database['v2']['Enums']['match_kind']
          locked_at?: string | null
          locked_by?: string | null
          logged_by_team?: string | null
          round_label?: string | null
          status?: Database['v2']['Enums']['match_status']
          timezone?: string
          trust?: Database['v2']['Enums']['trust_level']
          updated_at?: string
          venue?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'matches_away_team_id_fkey'
            columns: ['away_team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'matches_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'matches_edition_id_fkey'
            columns: ['edition_id']
            isOneToOne: false
            referencedRelation: 'competition_editions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'matches_home_team_id_fkey'
            columns: ['home_team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'matches_locked_by_fkey'
            columns: ['locked_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'matches_logged_by_team_fkey'
            columns: ['logged_by_team']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'messages_conversation_id_fkey'
            columns: ['conversation_id']
            isOneToOne: false
            referencedRelation: 'conversations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'messages_sender_id_fkey'
            columns: ['sender_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          edition_id: string | null
          id: string
          kind: string
          match_id: string | null
          read_at: string | null
          recipient_id: string
          ref_id: string | null
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          edition_id?: string | null
          id?: string
          kind: string
          match_id?: string | null
          read_at?: string | null
          recipient_id: string
          ref_id?: string | null
          team_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          edition_id?: string | null
          id?: string
          kind?: string
          match_id?: string | null
          read_at?: string | null
          recipient_id?: string
          ref_id?: string | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notifications_actor_id_fkey'
            columns: ['actor_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notifications_edition_id_fkey'
            columns: ['edition_id']
            isOneToOne: false
            referencedRelation: 'competition_editions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notifications_match_id_fkey'
            columns: ['match_id']
            isOneToOne: false
            referencedRelation: 'matches'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notifications_recipient_id_fkey'
            columns: ['recipient_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notifications_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          invited_by: string | null
          org_id: string
          profile_id: string
          role: Database['v2']['Enums']['org_role']
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          invited_by?: string | null
          org_id: string
          profile_id: string
          role: Database['v2']['Enums']['org_role']
        }
        Update: {
          created_at?: string
          invited_by?: string | null
          org_id?: string
          profile_id?: string
          role?: Database['v2']['Enums']['org_role']
        }
        Relationships: [
          {
            foreignKeyName: 'organization_members_invited_by_fkey'
            columns: ['invited_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'organization_members_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'organization_members_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      organizations: {
        Row: {
          actor_id: string
          city: string | null
          country: string | null
          created_at: string
          created_by: string | null
          founded_year: number | null
          id: string
          kind: Database['v2']['Enums']['org_kind']
          primary_color: string
          sport: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          city?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          founded_year?: number | null
          id?: string
          kind: Database['v2']['Enums']['org_kind']
          primary_color?: string
          sport?: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          city?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          founded_year?: number | null
          id?: string
          kind?: Database['v2']['Enums']['org_kind']
          primary_color?: string
          sport?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'organizations_actor_id_fkey'
            columns: ['actor_id']
            isOneToOne: true
            referencedRelation: 'actors'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'organizations_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      person_roles: {
        Row: {
          profile_id: string
          role: Database['v2']['Enums']['person_role']
        }
        ComputedFields: never
        Insert: {
          profile_id: string
          role: Database['v2']['Enums']['person_role']
        }
        Update: {
          profile_id?: string
          role?: Database['v2']['Enums']['person_role']
        }
        Relationships: [
          {
            foreignKeyName: 'person_roles_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      post_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          post_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          post_id: string
          profile_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          post_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'post_comments_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'posts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'post_comments_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          profile_id?: string
        }
        Update: {
          created_at?: string
          post_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'post_likes_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'posts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'post_likes_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      posts: {
        Row: {
          author_actor_id: string
          body: string
          created_at: string
          edited_at: string | null
          id: string
          kind: Database['v2']['Enums']['post_kind']
          match_id: string | null
          posted_by: string | null
        }
        ComputedFields: never
        Insert: {
          author_actor_id: string
          body: string
          created_at?: string
          edited_at?: string | null
          id?: string
          kind?: Database['v2']['Enums']['post_kind']
          match_id?: string | null
          posted_by?: string | null
        }
        Update: {
          author_actor_id?: string
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          kind?: Database['v2']['Enums']['post_kind']
          match_id?: string | null
          posted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'posts_author_actor_id_fkey'
            columns: ['author_actor_id']
            isOneToOne: false
            referencedRelation: 'actors'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'posts_match_id_fkey'
            columns: ['match_id']
            isOneToOne: false
            referencedRelation: 'matches'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'posts_posted_by_fkey'
            columns: ['posted_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      profile_private: {
        Row: {
          contact_email: string | null
          date_of_birth: string
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          date_of_birth: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          contact_email?: string | null
          date_of_birth?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'profile_private_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      profiles: {
        Row: {
          actor_id: string
          city: string | null
          country: string | null
          created_at: string
          id: string
          primary_position: Database['v2']['Enums']['position'] | null
          sport: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          city?: string | null
          country?: string | null
          created_at?: string
          id: string
          primary_position?: Database['v2']['Enums']['position'] | null
          sport?: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          city?: string | null
          country?: string | null
          created_at?: string
          id?: string
          primary_position?: Database['v2']['Enums']['position'] | null
          sport?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'profiles_actor_id_fkey'
            columns: ['actor_id']
            isOneToOne: true
            referencedRelation: 'actors'
            referencedColumns: ['id']
          },
        ]
      }
      team_memberships: {
        Row: {
          claim_profile_id: string | null
          created_at: string
          decided_by: string | null
          display_name: string
          ended_on: string | null
          id: string
          is_captain: boolean
          jersey_number: number | null
          position: Database['v2']['Enums']['position'] | null
          profile_id: string | null
          role: Database['v2']['Enums']['membership_role']
          staff_title: string | null
          started_on: string
          status: Database['v2']['Enums']['membership_status']
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          claim_profile_id?: string | null
          created_at?: string
          decided_by?: string | null
          display_name: string
          ended_on?: string | null
          id?: string
          is_captain?: boolean
          jersey_number?: number | null
          position?: Database['v2']['Enums']['position'] | null
          profile_id?: string | null
          role?: Database['v2']['Enums']['membership_role']
          staff_title?: string | null
          started_on?: string
          status?: Database['v2']['Enums']['membership_status']
          team_id: string
          updated_at?: string
        }
        Update: {
          claim_profile_id?: string | null
          created_at?: string
          decided_by?: string | null
          display_name?: string
          ended_on?: string | null
          id?: string
          is_captain?: boolean
          jersey_number?: number | null
          position?: Database['v2']['Enums']['position'] | null
          profile_id?: string | null
          role?: Database['v2']['Enums']['membership_role']
          staff_title?: string | null
          started_on?: string
          status?: Database['v2']['Enums']['membership_status']
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'team_memberships_claim_profile_id_fkey'
            columns: ['claim_profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'team_memberships_decided_by_fkey'
            columns: ['decided_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'team_memberships_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'team_memberships_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      teams: {
        Row: {
          age_group: string | null
          city: string | null
          created_at: string
          created_by: string | null
          id: string
          kind: Database['v2']['Enums']['team_kind']
          logo_path: string | null
          name: string
          org_id: string
          primary_color: string
          short_name: string | null
          slug: string
          sport: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_group?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: Database['v2']['Enums']['team_kind']
          logo_path?: string | null
          name: string
          org_id: string
          primary_color?: string
          short_name?: string | null
          slug: string
          sport?: string
          updated_at?: string
        }
        Update: {
          age_group?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: Database['v2']['Enums']['team_kind']
          logo_path?: string | null
          name?: string
          org_id?: string
          primary_color?: string
          short_name?: string | null
          slug?: string
          sport?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'teams_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'teams_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_score: {
        Args: { p_delta: number; p_home: boolean; p_match: string }
        Returns: {
          away_pens: number | null
          away_score: number
          away_team_id: string
          bracket_round: number | null
          bracket_slot: number | null
          client_request_id: string | null
          created_at: string
          created_by: string | null
          dispute_reason: string | null
          edition_id: string | null
          finalized_at: string | null
          home_pens: number | null
          home_score: number
          home_team_id: string
          id: string
          kickoff_at: string | null
          kind: Database['v2']['Enums']['match_kind']
          locked_at: string | null
          locked_by: string | null
          logged_by_team: string | null
          round_label: string | null
          status: Database['v2']['Enums']['match_status']
          timezone: string
          trust: Database['v2']['Enums']['trust_level']
          updated_at: string
          venue: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'matches'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cancel_entry_invite: { Args: { p_invite: string }; Returns: undefined }
      cancel_team_invite: { Args: { p_membership: string }; Returns: undefined }
      complete_onboarding: {
        Args: {
          p_city?: string
          p_country?: string
          p_date_of_birth: string
          p_display_name: string
          p_handle: string
          p_position?: Database['v2']['Enums']['position']
          p_roles: Database['v2']['Enums']['person_role'][]
        }
        Returns: {
          actor_id: string
          city: string | null
          country: string | null
          created_at: string
          id: string
          primary_position: Database['v2']['Enums']['position'] | null
          sport: string
          updated_at: string
        }
        SetofOptions: {
          from: '*'
          to: 'profiles'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_competition: {
        Args: {
          p_description?: string
          p_ends_on?: string
          p_format?: Database['v2']['Enums']['competition_format']
          p_location?: string
          p_name: string
          p_org_id?: string
          p_primary_color?: string
          p_season_label: string
          p_starts_on?: string
          p_timezone?: string
        }
        Returns: {
          bracket_size: number | null
          champion_team_id: string | null
          competition_id: string
          concluded_at: string | null
          created_at: string
          description: string | null
          ends_on: string | null
          format: Database['v2']['Enums']['competition_format']
          id: string
          location: string | null
          logo_path: string | null
          match_minutes: number
          points_draw: number
          points_loss: number
          points_win: number
          primary_color: string
          registration_open: boolean
          season_label: string
          slug: string
          start_time: string | null
          starts_on: string | null
          team_size: number | null
          timezone: string
          updated_at: string
        }
        SetofOptions: {
          from: '*'
          to: 'competition_editions'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_organization: {
        Args: {
          p_bio?: string
          p_city?: string
          p_country?: string
          p_handle: string
          p_kind: Database['v2']['Enums']['org_kind']
          p_name: string
          p_primary_color?: string
        }
        Returns: {
          actor_id: string
          city: string | null
          country: string | null
          created_at: string
          created_by: string | null
          founded_year: number | null
          id: string
          kind: Database['v2']['Enums']['org_kind']
          primary_color: string
          sport: string
          updated_at: string
        }
        SetofOptions: {
          from: '*'
          to: 'organizations'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_team: {
        Args: {
          p_age_group?: string
          p_city?: string
          p_kind?: Database['v2']['Enums']['team_kind']
          p_name: string
          p_org_id?: string
          p_primary_color?: string
          p_short_name?: string
        }
        Returns: {
          age_group: string | null
          city: string | null
          created_at: string
          created_by: string | null
          id: string
          kind: Database['v2']['Enums']['team_kind']
          logo_path: string | null
          name: string
          org_id: string
          primary_color: string
          short_name: string | null
          slug: string
          sport: string
          updated_at: string
        }
        SetofOptions: {
          from: '*'
          to: 'teams'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_friendly: { Args: { p_match: string }; Returns: undefined }
      delete_team: { Args: { p_team: string }; Returns: undefined }
      edition_for_invite: {
        Args: { p_code: string }
        Returns: {
          concluded: boolean
          edition_id: string
          format: Database['v2']['Enums']['competition_format']
          location: string
          name: string
          primary_color: string
          season_label: string
          slug: string
          team_count: number
        }[]
      }
      edition_photo_rights: { Args: { p_edition: string }; Returns: Record<string, unknown> }
      feed: {
        Args: { p_actor?: string; p_before?: string; p_limit?: number; p_post?: string; p_scope?: string }
        Returns: {
          author_actor_id: string
          author_color: string
          author_handle: string
          author_kind: Database['v2']['Enums']['actor_kind']
          author_name: string
          author_verified: boolean
          body: string
          comment_count: number
          created_at: string
          edited_at: string
          id: string
          kind: Database['v2']['Enums']['post_kind']
          like_count: number
          liked_by_me: boolean
          match_id: string
          posted_by: string
        }[]
      }
      friendly_can_be_confirmed: { Args: { p_match: string }; Returns: boolean }
      friendly_next_reminder: { Args: { p_match: string }; Returns: string }
      generate_bracket: { Args: { p_edition: string; p_teams: string[] }; Returns: number }
      grant_team_access: {
        Args: {
          p_handle: string
          p_role: Database['v2']['Enums']['org_role']
          p_step_down?: boolean
          p_team: string
        }
        Returns: undefined
      }
      health: { Args: Record<PropertyKey, never>; Returns: Json }
      invite_team_to_edition: {
        Args: { p_edition: string; p_group?: string; p_team: string }
        Returns: string
      }
      invite_to_team: {
        Args: {
          p_captain?: boolean
          p_handle: string
          p_jersey?: number
          p_position?: Database['v2']['Enums']['position']
          p_role?: Database['v2']['Enums']['membership_role']
          p_team: string
        }
        Returns: string
      }
      join_edition_by_invite: { Args: { p_code: string; p_team: string }; Returns: string }
      leave_team: { Args: { p_membership: string }; Returns: undefined }
      lock_match: { Args: { p_lock: boolean; p_match: string }; Returns: undefined }
      log_event: {
        Args: {
          p_assist?: string
          p_client_event_id?: string
          p_match: string
          p_membership?: string
          p_minute?: number
          p_team: string
          p_type: string
        }
        Returns: string
      }
      log_friendly: {
        Args: {
          p_client_request_id?: string
          p_kickoff: string
          p_my_home: boolean
          p_my_score: number
          p_my_team: string
          p_opponent: string
          p_opponent_name: string
          p_their_score: number
          p_timezone?: string
          p_venue: string
        }
        Returns: string
      }
      mark_notifications_read: { Args: Record<PropertyKey, never>; Returns: undefined }
      match_photo_rights: { Args: { p_match: string }; Returns: Record<string, unknown> }
      min_signup_age: { Args: Record<PropertyKey, never>; Returns: number }
      my_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
          last_body: string
          last_message_at: string
          last_sender: string
          other_color: string
          other_handle: string
          other_name: string
          other_profile_id: string
          unread: number
        }[]
      }
      redraw_bracket: { Args: { p_edition: string; p_teams: string[] }; Returns: number }
      remind_friendly: { Args: { p_match: string }; Returns: string }
      request_entry: {
        Args: {
          p_contact: string
          p_edition: string
          p_note?: string
          p_phone: string
          p_team?: string
          p_team_name?: string
        }
        Returns: string
      }
      request_roster_claim: { Args: { p_membership: string }; Returns: undefined }
      reset_bracket: { Args: { p_edition: string }; Returns: number }
      resolve_entry_request: {
        Args: { p_accept: boolean; p_group?: string; p_request: string }
        Returns: undefined
      }
      resolve_roster_claim: { Args: { p_approve: boolean; p_membership: string }; Returns: undefined }
      respond_entry_invite: { Args: { p_accept: boolean; p_invite: string }; Returns: undefined }
      respond_friendly: {
        Args: { p_confirm: boolean; p_match: string; p_reason?: string }
        Returns: undefined
      }
      respond_team_invite: { Args: { p_accept: boolean; p_membership: string }; Returns: undefined }
      resubmit_friendly: { Args: { p_match: string }; Returns: undefined }
      set_competition_staff: {
        Args: { p_edition: string; p_handle: string; p_role: Database['v2']['Enums']['staff_role'] }
        Returns: undefined
      }
      set_edition_concluded: {
        Args: { p_champion?: string; p_concluded: boolean; p_edition: string }
        Returns: undefined
      }
      set_edition_invite_link: { Args: { p_edition: string; p_enable: boolean }; Returns: string }
      set_event_player: {
        Args: { p_assist?: string; p_event: string; p_membership: string }
        Returns: string
      }
      set_org_member: {
        Args: { p_handle: string; p_org: string; p_role: Database['v2']['Enums']['org_role'] }
        Returns: undefined
      }
      start_direct_conversation: { Args: { p_other: string }; Returns: string }
      team_on_scout: { Args: { p_team: string }; Returns: boolean }
      undo_last_event: { Args: { p_match: string }; Returns: string }
      void_event: { Args: { p_event: string }; Returns: undefined }
    }
    Enums: {
      actor_kind: 'person' | 'organization'
      competition_format: 'league' | 'groups' | 'knockout'
      event_type:
        | 'goal'
        | 'penalty_goal'
        | 'own_goal'
        | 'penalty_miss'
        | 'yellow_card'
        | 'red_card'
        | 'second_yellow'
        | 'motm'
      match_kind: 'competition' | 'friendly' | 'pickup'
      match_status: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled'
      membership_role: 'player' | 'coach' | 'staff'
      membership_status: 'invited' | 'requested' | 'active' | 'declined' | 'left' | 'removed'
      org_kind: 'club' | 'college' | 'academy' | 'community' | 'sponsor' | 'league_operator'
      org_role: 'owner' | 'admin' | 'manager' | 'editor' | 'scorekeeper'
      person_role: 'player' | 'coach' | 'referee' | 'scout' | 'fan'
      position: 'GK' | 'DEF' | 'MID' | 'FWD'
      post_kind: 'post' | 'activity'
      staff_role: 'organizer' | 'scorekeeper'
      team_kind: 'club' | 'college' | 'community' | 'pickup'
      trust_level: 'pending' | 'confirmed' | 'verified' | 'disputed' | 'void'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'v2'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  v2: {
    Enums: {
      actor_kind: ['person', 'organization'],
      competition_format: ['league', 'groups', 'knockout'],
      event_type: [
        'goal',
        'penalty_goal',
        'own_goal',
        'penalty_miss',
        'yellow_card',
        'red_card',
        'second_yellow',
        'motm',
      ],
      match_kind: ['competition', 'friendly', 'pickup'],
      match_status: ['scheduled', 'live', 'finished', 'postponed', 'cancelled'],
      membership_role: ['player', 'coach', 'staff'],
      membership_status: ['invited', 'requested', 'active', 'declined', 'left', 'removed'],
      org_kind: ['club', 'college', 'academy', 'community', 'sponsor', 'league_operator'],
      org_role: ['owner', 'admin', 'manager', 'editor', 'scorekeeper'],
      person_role: ['player', 'coach', 'referee', 'scout', 'fan'],
      position: ['GK', 'DEF', 'MID', 'FWD'],
      post_kind: ['post', 'activity'],
      staff_role: ['organizer', 'scorekeeper'],
      team_kind: ['club', 'college', 'community', 'pickup'],
      trust_level: ['pending', 'confirmed', 'verified', 'disputed', 'void'],
    },
  },
} as const
