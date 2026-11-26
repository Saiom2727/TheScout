# The Scout V2: Technical Architecture Proposal

**Status:** Proposal for review. Nothing here is implemented yet. **Date:** 27 Nov 2026

**Guiding principles**
1. **Extend what works.** The sports layer (teams, rosters, claims, tournaments, matches, events, standings) is the foundation. It is extended, not rewritten.
2. **The database enforces the rules.** Every permission is an RLS policy or a checked `security definer` function, so the same rules apply whether a write comes from the web app, a future mobile app or a script.
3. **Derive, don't duplicate.** Scores, stats and standings are computed from participation and events. Stored aggregates are caches that can always be rebuilt.
4. **No new infrastructure until it's needed.** Stay on Next.js + Supabase (Postgres, Auth, Storage, Realtime, `pg_cron`). The one likely exception is video processing (D-09).

Requirement IDs refer to [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md). Decision IDs (D-xx) refer to [OPEN_DECISIONS.md](OPEN_DECISIONS.md).

---

## 1. Accounts, organisations and identity

### 1.1 Four separate concepts (ACC-7)

| Concept | Table | Answers |
|---|---|---|
| **Identity** | `profiles` (1:1 with `auth.users`) | Who is this person? |
| **Public handle** | `actors` | What's the @handle and avatar, for a person or an organisation? |
| **Global roles** | `person_roles` | What does this person do in sport generally (player, coach, referee, scout)? |
| **Organisation permissions** | `organization_members` | What can this person do *on behalf of* an organisation? |
| **Sporting membership** | `team_memberships` (evolved `team_members`) | Who plays for or coaches this team, and when? |

Keeping organisation permissions separate from sporting membership is what makes VER-9 true: a scorekeeper or social-media editor isn't a player, and a player isn't an admin.

### 1.2 Actors: one handle space for people and organisations (recommended, D-02)

Follows, posts, mentions, notifications and verification badges all need to point at "a person **or** an organisation". Rather than adding two nullable columns everywhere, both get a row in `actors`:

```text
actors
  id            uuid pk
  kind          'person' | 'organization'
  handle        citext unique            -- @handle, 3–30 chars, reserved words blocked
  display_name  text
  avatar_path   text                     -- storage path in `avatars`
  bio           text
  verified_at   timestamptz null         -- SOC-9
  created_at

profiles        + actor_id uuid unique fk actors   (existing table, add column)
organizations   id, actor_id fk actors, kind, sport, city, country, founded_year,
                registry_club_id fk clubs null     -- link to your brother's registry (D-03)
                created_by, created_at
```

- `organizations.kind`: `club | college | academy | community | sponsor | league_operator`.
- **Migration:** create an `actors` row for each existing profile (handle generated from the name and editable once). Existing `role_type in ('academy','sponsor')` profiles get an organisation created and the person becomes its owner (D-04).

### 1.3 Global roles (ACC-3)

```text
person_roles(profile_id, role, primary boolean, created_at)   pk (profile_id, role)
  role: 'player' | 'coach' | 'referee' | 'scout' | 'fan'
```

`profiles.role_type` stays read-only during the transition, then is dropped. Onboarding becomes multi-select.

### 1.4 Organisation administrators and permissions (ACC-5, ACC-6)

```text
organization_members(org_id, profile_id, role, invited_by, created_at)   pk (org_id, profile_id)
  role: 'owner' | 'admin' | 'manager' | 'editor' | 'scorekeeper'
```

Roles map to permissions in a small static table, so code checks **permissions**, never role names:

| Permission | owner | admin | manager | editor | scorekeeper |
|---|---|---|---|---|---|
| `org.manage_admins` | ✓ | ✓ | | | |
| `org.edit_profile` | ✓ | ✓ | | | |
| `team.manage_roster` (invite, approve, remove) | ✓ | ✓ | ✓ | | |
| `match.create_and_accept` (friendlies) | ✓ | ✓ | ✓ | | |
| `match.score` (own team's matches) | ✓ | ✓ | ✓ | | ✓ |
| `content.post_as_org` | ✓ | ✓ | ✓ | ✓ | |
| `org.delete` | ✓ | | | | |

- `has_org_permission(org_id, permission) returns boolean`: a `security definer`, `stable` function used by every policy.
- There must always be at least one owner. A trigger blocks removing or demoting the last owner.

## 2. Teams and membership

### 2.1 Organisation → teams (recommended, D-01)

A club or college fields several teams (first team, U-18s, women's team). An organisation therefore **has many** teams:

```text
teams  (existing)  + organization_id fk organizations
                   + kind: 'club' | 'college' | 'community' | 'pickup'
                   + gender, age_group (nullable)
```

- Creating a "community team" from the UI creates its organisation automatically, so simple users never see the distinction.
- **Backfill:** each existing team gets an organisation whose owner is `teams.created_by`.
- `can_manage_team()` is rewritten as `has_org_permission(team.organization_id, 'team.manage_roster')`.

### 2.2 Membership with status and history (TEAM-2..9)

`team_members` evolves into `team_memberships`. Renaming is optional; adding columns is enough.

```text
team_memberships
  id, team_id, profile_id null, display_name, role ('player'|'coach'|'staff'), staff_title,
  jersey_number, position, is_captain,
  status:      'invited' | 'requested' | 'active' | 'declined' | 'left' | 'removed'
  started_on   date null,  ended_on date null
  invited_by / decided_by / decided_at
  claim_profile_id (existing)
```

- **Invite:** an admin inserts `status='invited'` for a profile. The person accepts (→ `active`) or declines.
- **Request to join:** a person inserts `status='requested'`. An admin approves or rejects.
- **Unlinked roster spot:** `profile_id` is null and `status` is `active`. The existing claim flow links it later.
- **Leaving:** sets `status='left'` and `ended_on`. **Rows are never deleted** while match participation references them (FK `on delete restrict`), which guarantees TEAM-9.
- **Multiple roles:** one row per role (already supported). A unique index on `(team_id, profile_id, role)` applies only where `status in ('invited','requested','active')`, so history rows don't conflict.

All transitions go through RPCs (`invite_member`, `request_to_join`, `respond_to_invite`, `decide_join_request`, `leave_team`), and each creates a notification.

## 3. Matches and events

### 3.1 Match kinds (FOOT-2, FOOT-3, FOOT-10)

```text
matches (existing) +
  kind:                'tournament' | 'friendly' | 'pickup'
  sport:               text default 'football'               -- PLAT-1
  acceptance_status:   'pending' | 'accepted' | 'declined'   -- friendlies (VER-5)
  verification_status: see §4
  home_formation, away_formation  text null                  -- e.g. '4-3-3'
  player_of_match_participant_id  fk match_participants null -- STAT-4
  finalized_at, finalized_by
```

| Kind | Who creates | Sides | Who controls the result |
|---|---|---|---|
| `tournament` | Tournament organisers | Teams entered in the tournament | Tournament organisers and scorekeepers |
| `friendly` | Admin (`match.create_and_accept`) of either team | Two real teams; the opponent must accept | Each side's scorekeepers enter events; the opponent confirms |
| `pickup` | Any registered user | Two `teams.kind='pickup'` sides created for the match (e.g. "Bibs" / "Skins") | Organiser + scorekeepers; participants confirm |

Using throwaway **pickup teams** means pickup games reuse the same tables, events, stats and UI as every other match, with no special cases.

### 3.2 Tournaments, organisers and scorekeepers (VER-1, VER-7, VER-8)

```text
tournaments (existing) + organization_id null, competition_id null, season_id null   (D-03)
                       + match_minutes int default 90, season_label text
tournament_staff(tournament_id, profile_id, role: 'organizer'|'scorekeeper')
match_officials(match_id, profile_id, role: 'scorekeeper'|'referee', granted_by)
```

`can_score_match(match_id)` is true when any of these hold:
- the user is a tournament organiser or tournament scorekeeper (tournament matches);
- the user is a match official with the scorekeeper or referee role;
- the user has `match.score` for one of the teams (friendlies; **own side's events only**);
- the user organised the pickup game.

None of these paths grants team-admin rights (VER-9).

### 3.3 Participation: lineups, substitutions, minutes (FOOT-4, FOOT-6, STAT-1)

```text
match_participants
  id, match_id, side ('home'|'away'),
  membership_id fk team_memberships null     -- roster spot (linked or not)
  profile_id    fk profiles null             -- pickup players without a roster spot
  display_name, shirt_number, position, is_starter, is_captain,
  formation_slot text null                   -- e.g. 'LCB'
  unique (match_id, membership_id), unique (match_id, profile_id)
```

- **Minutes played** are derived: a starter plays from 0, a substitute from their `sub_on` minute, and both until their `sub_off` or red-card minute, or the match length (`tournaments.match_minutes`, default 90).
- If a match has **no lineup recorded**, players who appear in events count as appearances with unknown minutes, and minutes-based stats exclude that match (D-18).

### 3.4 Events (STAT-6) and audit (VER-10)

`match_events` gains types and a participant reference:

```text
type += 'sub_on' | 'sub_off' | 'save' | 'penalty_saved'
participant_id fk match_participants null   -- replaces member_id for new data
related_participant_id null                 -- assist, or the player replaced in a sub
period ('1H'|'2H'|'ET1'|'ET2'|'PEN'), minute, stoppage_minute
```

- **Goals conceded and clean sheets** are derived from the opponent's goals while each goalkeeper is on the pitch. They are not entered.
- **Audit:** a trigger on `match_events` (and on score and status columns of `matches`) writes to `match_event_history(id, match_id, event_id, action insert|update|delete, old jsonb, new jsonb, actor_id, at)`. History is readable by match officials and organisers, insert-only, and never updated.
- **Edits are allowed** (currently they're delete + re-insert). Every edit is in the history.
- The existing score trigger stays. `adjustScore` is replaced by an atomic `update ... set home_score = home_score + 1` inside an RPC, which fixes the race in audit §6.

## 4. Verification and disputes (VER-2..4)

### 4.1 States

```mermaid
stateDiagram-v2
    [*] --> scheduled
    scheduled --> live
    live --> submitted: scorer marks full time
    scheduled --> submitted: result entered after the fact
    submitted --> verified: organiser finalises / opponent confirms / pickup threshold met
    submitted --> disputed: other side disputes (reason required)
    disputed --> submitted: submitter corrects result
    disputed --> verified: organiser or platform admin resolves
    submitted --> unverified: no response within N days (D-06)
```

How a match reaches `verified` depends on its kind: the tournament organiser or a scorekeeper finalises it (tournament); the opponent's admin confirms it (friendly); or enough participants confirm it (pickup).

| Status | Meaning | Counts in "verified" stats | Counts in standings |
|---|---|---|---|
| `scheduled` / `live` | Not finished | No | No |
| `submitted` | Result entered, awaiting confirmation | No | Tournament: yes, once the organiser finalises (finalising sets `verified`) |
| `verified` | Confirmed by the controlling authority | **Yes** | Yes |
| `unverified` | Confirmation window expired | No (shown as "unverified") | No |
| `disputed` | Other side disagrees | No, and flagged in the UI | No |

```text
match_confirmations(match_id, side or participant_id, profile_id, decision 'confirm'|'dispute', reason, created_at)
```

RPCs: `submit_result(match_id)`, `confirm_result(match_id)`, `dispute_result(match_id, reason)`, `resolve_dispute(match_id, outcome)`. Each one checks the actor's rights for that match kind and creates notifications. A `pg_cron` job moves stale `submitted` matches to `unverified`.

## 5. Statistics (STAT-*)

### 5.1 Provenance: where every number comes from (STAT-8)

| Provenance | Source | Badge in UI |
|---|---|---|
| `match_verified` | Events in matches with `verification_status='verified'` | ✓ Verified |
| `match_unverified` | Events in `submitted` / `unverified` matches | Unverified |
| `external_verified` | Your brother's `player_claims` with a matching `verification_record` | Verified by source (e.g. AIFF) |
| `self_reported` | Legacy `player_stats`, unmatched `player_claims` | Self-reported |

The default views and leaderboards use **`match_verified` only**. Other provenances are shown separately and never summed silently.

### 5.2 Ledger

On `finalize_match` (and whenever events of a finalised match change), one function **recomputes** a per-player, per-match row:

```text
player_match_stats
  match_id, participant_id, membership_id, profile_id null, team_id, side,
  started, appeared, minutes null, goals, assists, own_goals, pens_scored, pens_missed,
  yellow, red, saves, goals_conceded, clean_sheet, player_of_match,
  provenance, competition_id/tournament_id/season, played_on, position
  pk (match_id, participant_id)
```

- **Rebuildable:** the function deletes and re-inserts a match's rows, so a corrected event fixes every stat automatically.
- **Season and career totals** are plain `GROUP BY` queries over this table. If they get slow, add materialised views refreshed by `pg_cron`. Postgres handles millions of rows here comfortably with the right indexes.
- **Team stats and standings** come from a `team_match_stats` ledger built the same way. The TypeScript `computeStandings` keeps working off `matches` and can later read from the ledger.
- **Stats follow the person:** rows reference the roster spot (`membership_id`). When a spot is claimed, a profile's career is the sum over every membership ever linked to it, including teams they've left.

## 6. Rankings (RANK-*)

- **Leaderboards (P1):** SQL views over `player_match_stats` with filters for competition, season, team, location (from team, organisation or tournament city) and position (from the participant). Minimum-appearance thresholds apply, e.g. goals per 90 needs ≥ 450 minutes.
- **Rating (P2, D-10):** a published, position-specific formula such as per-90 contributions weighted by position, scaled 0–100 within a comparison pool.
  - Shown only with ≥ N verified minutes.
  - Always labelled "Provisional rating based on X verified matches", with a "How is this calculated?" link.
  - Computed from verified data only; never shown for under-18s by default (D-11).

## 7. Social layer

### 7.1 Posts

```text
posts (existing) +
  author_actor_id fk actors       -- person or organisation (SOC-10)
  posted_by fk profiles           -- who actually clicked post (for org posts)
  kind: 'post' | 'reel' | 'story' | 'activity'
  expires_at null                 -- stories: created_at + 24h
  shared_post_id null             -- shares (SOC-5)
  match_id / tournament_id / team_id null   -- context for activity cards
  visibility: 'public' | 'followers'
post_media(post_id, position, storage_path, type 'image'|'video', width, height, duration_s, poster_path, status)
bookmarks(profile_id, post_id)    hashtags(id, tag citext unique)
post_hashtags(post_id, hashtag_id)   post_mentions(post_id, actor_id)
follows(follower_profile_id, followee_actor_id, created_at)
```

- Hashtags and mentions are parsed **server-side** in the create-post server action, never trusted from the client.
- **Migration:** `posts.user_id` is kept; `author_actor_id` is backfilled from the profile's actor.

### 7.2 Feed (SOC-11)

**V2 approach: fan-out on read, chronological.**

```sql
-- conceptually
select * from posts
where (author_actor_id in (followed actors) or author_actor_id = me)
  and (expires_at is null or expires_at > now())
  and author not blocked
order by created_at desc, id desc
limit 20  -- keyset/cursor pagination on (created_at, id)
```

- **Sports activity in the feed:** when a match is finalised, a trigger or RPC creates `kind='activity'` posts authored by each team's organisation (and the tournament's), linked by `match_id`. They render as result cards. Following a team brings its results into your feed with no separate feed system.
- Fixtures ("Next match tomorrow") are generated the same way by a daily `pg_cron` job, which keeps the feed one table.
- **When to change:** at tens of thousands of active users, add a `feed_items` fan-out-on-write table populated by a worker. The query interface stays the same.

### 7.3 Media storage and processing (SOC-1..3)

| Item | Approach |
|---|---|
| Buckets | `avatars` (public), `media` (public read, unguessable `<actor>/<uuid>` paths), `logos` (existing). Private buckets with signed URLs only if `followers` visibility needs to protect media (D-12). |
| Images | Resized and compressed **in the browser** before upload (max ~2048 px, WebP/JPEG). Thumbnails use Supabase image transformations if the plan includes them; otherwise a second, smaller upload. |
| Video (posts, reels) | **Launch:** short MP4s (≤ 60 s) uploaded directly with resumable uploads, a poster frame captured in the browser, and size and duration limits enforced. **Later:** a transcoding/streaming service (Mux, Cloudflare Stream or similar) when reels matter (D-09). Supabase Storage alone does not transcode. |
| Stories | `expires_at` + RLS hides expired stories + a `pg_cron` job deletes expired story media. |
| Upload safety | MIME and size checked by bucket config **and** in the server action; EXIF location data stripped in the browser; storage policies limit writes to your own actor folder. |

### 7.4 Notifications (SOC-7)

```text
notifications(id, recipient_profile_id, type, actor_id, entity_type, entity_id, data jsonb, read_at, created_at)
```

- **Created by** the RPCs and triggers that cause them: follow, like, comment, mention, team invite, join request, claim, friendly request, result confirmation or dispute, match starting.
- **Delivered by** a Realtime subscription on `notifications` filtered by `recipient_profile_id`; RLS ensures you only receive your own. An unread badge in the navbar.
- **Grouping** ("Ali and 4 others liked…") is done at read time.
- **Later:** Web Push / email digests by a scheduled function. Not in V2 P0.

### 7.5 Messaging (SOC-8)

```text
conversations(id, kind 'direct'|'group'|'team', team_id null, created_at)
conversation_members(conversation_id, profile_id, last_read_at, muted, role)
messages (existing) + conversation_id; sender_id kept; receiver_id deprecated
```

- **Migration:** for each distinct sender/receiver pair, create a `direct` conversation and set `messages.conversation_id`.
- **Realtime:** subscribe to `messages` filtered by `conversation_id` (RLS: members only). Typing indicators via Realtime Broadcast (no database writes).
- **Read state:** `last_read_at` per member. This replaces the unused `is_read`/`markChatAsRead`.
- **Team chats:** `kind='team'` conversations whose membership is synced from active team memberships.
- **Safety:** blocked users can't message you. Under-18 accounts can only receive DMs from people they follow, or from staff of their own teams (D-11).

## 8. Security and RLS strategy

1. **Baseline first.** Pull the live schema and policies into a migration (`supabase db pull`, or `pg_dump --schema-only`) before changing anything. From then on, every change is a versioned migration in `supabase/migrations/`, and nothing is created in the dashboard.
2. **RLS on every table**, with default deny. Reads are public only where the product needs it (public profiles, posts, teams, matches, stats).
3. **Private profile data** (email, phone, date of birth) moves to `profile_private` with owner-only RLS (PLAT-4).
4. **Writes with business rules go through RPCs or server actions**, not direct table inserts. This covers invites, results, confirmations, finalising and posting as an organisation. The 9 components that write from the browser today are migrated to server actions.
5. **Permission helpers** (`has_org_permission`, `can_score_match`, `is_tournament_organizer`, `is_blocked`) are `security definer`, `stable` and `set search_path = public`. They're unit-tested with RLS tests.
6. **Rate limits** on sign-up, post, comment, message and claim. Start with a `rate_limits` table checked in RPCs or Postgres; move to edge middleware if needed.
7. **Moderation:** `reports(reporter, entity, reason, status)` and `blocks(blocker, blocked)`; `platform_admins` can hide content and resolve disputes. All admin actions are audited.
8. **Secrets:** the service-role key is never used in the browser. It's used only in server code or scheduled functions, and only where RLS truly can't express the rule.
9. **Generated types:** run `supabase gen types typescript` in CI, which removes `any` from data access.

## 9. Multi-sport readiness (PLAT-1)

```text
sports(code pk, name, positions jsonb, event_types jsonb, periods jsonb,
       default_match_minutes, points_win, points_draw, points_loss)
```

- `matches.sport`, `teams.sport` and `tournaments.sport` reference `sports.code`.
- Forms read positions and event types from this table, and the event validation trigger checks `type` against the sport's list.
- The stat ledger keeps a core set of columns plus `extra jsonb` for sport-specific stats.
- **Only football rows ship in V2.** This structure just avoids hard-coding football into the database.

## 10. Code organisation (Next.js)

```text
app/(social)/...      feed, post, profile, messages, notifications
app/(sports)/...      teams, tournaments, matches, leaderboards
app/(admin)/...       platform admin
lib/db/               generated types + typed query helpers per domain
lib/sports/           (existing) standings, round-robin, formatting
lib/social/           feed queries, hashtag/mention parsing
app/actions/*.ts      server actions per domain (sports.ts exists)
supabase/migrations/  all schema changes
supabase/tests/       SQL/RLS tests
tests/                Vitest unit tests; e2e/ Playwright
```

## 11. Testing strategy (PLAT-5)

| Layer | Tool | What |
|---|---|---|
| Pure logic | **Vitest** | Standings, round-robin, minutes calculation, rating formula, hashtag parsing |
| Database & RLS | **Local Supabase** (`supabase start`, Docker is available on the dev machine) + SQL tests (pgTAP, or Vitest against the local database) | Every permission path: owner / admin / scorekeeper / stranger / anonymous, for every table and RPC |
| End-to-end | **Playwright** | Sign up → create org → create team → invite → friendly → score → confirm → stat appears in profile and feed |
| CI | GitHub Actions | lint, `tsc`, build, Vitest, database tests on each PR |
