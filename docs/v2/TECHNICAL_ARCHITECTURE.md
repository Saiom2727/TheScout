# The Scout V2: Technical Architecture

**Status:** Revision 2, clean rebuild, **awaiting approval**. Nothing here is implemented. **Date:** 27 Nov 2026
**Supersedes:** revision 1 (extend the prototype schema), kept in git history at tag `prototype-v1`.

Diagrams: [ARCHITECTURE_DIAGRAM.md](ARCHITECTURE_DIAGRAM.md) · UML: [UML_DIAGRAMS.md](UML_DIAGRAMS.md).

Requirement IDs (ACC-, TEAM-, SOC-, FOOT-, VER-, STAT-, RANK-, PLAT-) → [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md). Decision IDs (D-xx) → [OPEN_DECISIONS.md](OPEN_DECISIONS.md).

## Principles

1. **The database owns integrity and permissions.** RLS + checked RPCs enforce every rule, so any client (web today, mobile later) gets the same guarantees.
2. **The server owns writes.** The browser never writes tables directly. Server actions validate (zod), then call an RPC or a single insert.
3. **Derive, don't duplicate.** Scores, stats and standings are computed from participation and events. Stored aggregates are rebuildable caches.
4. **Boring, managed infrastructure.** Next.js on Vercel + Supabase (Postgres, Auth, Storage, Realtime, `pg_cron`). Add services only for a proven need (video: D-09; monitoring: D-24).
5. **Designed for two developers.** Clear domain boundaries, small modules, tests next to behaviour, written decisions.

---

## 1. Stack and standards

| Concern       | Choice                                                                                    | Notes                                                                   |
| ------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Framework     | Next.js 16 App Router, React 19, TypeScript `strict`                                      | Prototype confirmed Next 16 conventions: `proxy.ts`, async request APIs |
| Styling       | Tailwind CSS v4 with design tokens; small in-house UI kit on accessible primitives (D-26) | Ported identity: ink/volt/paper, Barlow Condensed + Geist               |
| Validation    | zod schemas shared by forms and server actions                                            | One schema per input                                                    |
| Data          | Supabase (Postgres 15+), `@supabase/ssr`, generated types (`supabase gen types`)          | No `any` on data access (lint rule)                                     |
| Testing       | Vitest (unit), pgTAP via `supabase test db` (schema + RLS), Playwright (e2e)              | See §9                                                                  |
| Quality gates | ESLint, Prettier, `tsc --noEmit`, GitHub Actions                                          | Required checks on PRs                                                  |
| Hosting       | Vercel (D-23)                                                                             | Demo phase: one Supabase project shared with the prototype (D-21)       |
| Monitoring    | Error tracking + structured logs (D-24)                                                   | No PII in logs                                                          |

## 2. Repository structure

```text
src/
  app/                         # routes only: thin pages/layouts that compose features
    (public)/ (app)/ (admin)/  # route groups by access level
  features/                    # one folder per domain; nothing imports another feature's internals
    identity/   orgs/   teams/   competitions/   matches/   stats/
    social/     feed/   messaging/   notifications/   moderation/   media/
      └─ each: components/  actions.ts  queries.ts  schemas.ts  types.ts  *.test.ts
  ui/                          # design system: tokens, primitives (Button, Dialog, Tabs…), TeamBadge
  lib/
    supabase/                  # server/browser/proxy clients, typed via generated types
    auth/                      # getViewer(), requireViewer(), acting-as context
    errors.ts  result.ts  time.ts  env.ts (zod-validated env)
  proxy.ts
supabase/
  migrations/                  # forward-only, numbered
  tests/                       # pgTAP: schema, RLS matrix, RPC behaviour
  seed.sql                     # local demo data (no real personal data)
  config.toml
tests/e2e/                     # Playwright
docs/v2/  docs/development/
```

**Boundaries:**

- `features/*/queries.ts` are server-only (`import 'server-only'`).
- `features/*/actions.ts` are the only write path.
- Shared types come from generated DB types plus each feature's `types.ts`.

## 3. Request and write path

```text
Browser form ──► Server Action (zod parse → requireViewer → call RPC / insert) ──► Postgres (RLS + triggers)
     ▲                         │ returns Result<T> {ok, data} | {ok:false, error, fieldErrors}
     └── useActionState ◄──────┘   then revalidateTag / revalidatePath for the affected entity only
Reads: Server Components ──► features/*/queries.ts (typed) ──► Postgres (RLS)
Live:  Client island ──► Supabase Realtime (RLS-filtered) ──► router.refresh() or local state
```

- **Multi-step business operations are Postgres RPCs** (`security definer`, explicit permission checks, `set search_path`). Examples: accept invite, submit result, finalise match, post as org. This makes them atomic and reusable by future clients.
- **Error handling:** actions never throw to the UI. They return a typed `Result`. Unexpected errors are reported to monitoring with a request id, and the user sees a generic message.

## 4. Database conventions

- `snake_case`, plural table names; `uuid` primary keys (`gen_random_uuid()`); `created_at` / `updated_at` (trigger) on every mutable table.
- Status sets that rarely change are Postgres enums (e.g. `membership_status`). Extensible lists (event types per sport) live in reference tables.
- **Foreign keys use `on delete restrict` for anything history depends on** (memberships, participants, events). Soft-deletion uses explicit status columns, never silent deletes.
- **Every table has RLS enabled in the migration that creates it**, and a pgTAP test in the same PR.
- Schemas:
  - `v2`: app tables. While V2 shares the prototype's Supabase project (D-21), the prototype owns `public`. In the final-version project the app tables can move to `public`;
  - `private`: helper functions and internal tables not exposed to the API;
  - `registry`: external reference data (D-03);
  - `audit`: history tables.

## 5. Domain model

### 5.1 Identity and organisations (ACC-*)

```text
profiles            id (= auth.users.id), actor_id, display_name, sport, primary_position, city, country, onboarding_state
profile_private     profile_id, date_of_birth, phone, contact_email, privacy settings        -- owner-only RLS (PLAT-4)
actors              id, kind person|organization, handle citext unique, display_name, avatar_path, bio, verified_at
person_roles        profile_id, role player|coach|referee|scout|fan, is_primary
organizations       id, actor_id, kind club|college|academy|community|sponsor|league_operator,
                    sport, city, country, founded_year, registry_club_id null (D-03)
organization_members org_id, profile_id, role owner|admin|manager|editor|scorekeeper, invited_by
org_role_permissions role, permission                                                        -- seeded catalogue
```

- **Permissions are checked by name** through `private.has_org_permission(org_id, permission)`. The table below is the initial catalogue.
- **At least one owner:** a trigger blocks removing or demoting the last owner.

| Permission                                                        | owner | admin | manager | editor | scorekeeper |
| ----------------------------------------------------------------- | ----- | ----- | ------- | ------ | ----------- |
| `org.manage_admins`                                               | ✓     | ✓     |         |        |             |
| `org.edit_profile`                                                | ✓     | ✓     |         |        |             |
| `team.manage_roster`                                              | ✓     | ✓     | ✓       |        |             |
| `match.arrange` (friendlies, accept requests, enter competitions) | ✓     | ✓     | ✓       |        |             |
| `match.score_own`                                                 | ✓     | ✓     | ✓       |        | ✓           |
| `content.post_as_org`                                             | ✓     | ✓     | ✓       | ✓      |             |
| `org.delete`                                                      | ✓     |       |         |        |             |

**"Acting as":** the UI lets a person act as themselves or as an org they have permissions in. Server actions receive the actor id and re-check permission server-side every time.

### 5.2 Teams and memberships (TEAM-*)

```text
teams               id, org_id, slug, name, short_name, kind club|college|community|pickup,
                    gender, age_group, primary_color, logo_path
team_memberships    id, team_id, profile_id null, display_name, role player|coach|staff, staff_title,
                    jersey_number, position, is_captain,
                    status invited|requested|active|declined|left|removed,
                    started_on, ended_on, claim_profile_id null, decided_by, decided_at
```

- An organisation **has many** teams (D-01). A community team auto-creates a hidden single-team organisation.
- **Unlinked roster spots** (`profile_id` null) support hosts registering players who have no account. People claim them later; an admin approves.
- **One row per role** lets the same person be player and coach. **History rows are never deleted** (TEAM-9).
- All lifecycle changes go through RPCs, and each creates a notification.

### 5.3 Competitions (FOOT-1, FOOT-5)

```text
competitions          id, org_id null, slug, name, sport, registry_competition_id null
competition_editions  id, competition_id, season_label, starts_on, ends_on, timezone (IANA),
                      match_minutes, points_win/draw/loss, status draft|published|completed
competition_staff     edition_id, profile_id, role organizer|scorekeeper
stages                id, edition_id, kind league|groups|knockout, name, order
stage_groups          id, stage_id, name
entries               edition_id, team_id, group_id null, seed, status invited|accepted|declined|withdrawn
```

- A competition (e.g. "Sunday Super League") persists across seasons. Each season is an **edition** with its own staff, entries and rules.
- Entering a team you don't administer creates an `invited` entry that the team must accept (D-08).
- Standings come from the **ported prototype algorithm** run over the stat ledger.

### 5.4 Matches, participation and events (FOOT-2..10, VER-*, STAT-6)

```text
matches             id, kind competition|friendly|pickup, sport, edition_id null, stage_id null, group_id null,
                    round_label, home_team_id, away_team_id, kickoff_at, timezone, venue,
                    status scheduled|live|finished|postponed|cancelled,
                    arrangement pending|accepted|declined          -- friendlies (VER-5)
                    verification unverified|submitted|verified|disputed|expired
                    home_score, away_score, home_pens, away_pens, home_formation, away_formation,
                    player_of_match_id null, created_by, finalized_at, finalized_by
match_officials     match_id, profile_id, role scorekeeper|referee, granted_by
match_participants  id, match_id, side, membership_id null, profile_id null, display_name, shirt_number,
                    position, is_starter, is_captain, formation_slot
match_events        id, match_id, side, type, participant_id null, related_participant_id null,
                    period, minute, stoppage_minute, created_by, updated_by
audit.match_event_history  event_id, match_id, action, old jsonb, new jsonb, actor_id, at   -- insert-only (VER-10)
```

- **Pickup games** use throwaway `teams.kind = 'pickup'` sides, so every match shares one model.
- **Match times:** `kickoff_at` is UTC and `timezone` is the venue's IANA zone. This fixes the prototype's daylight-saving bug: times are shown in the venue's or the viewer's zone deliberately.
- **Score** is maintained by trigger from goal events, with an atomic manual adjustment RPC for goals whose scorer isn't known.
- **Who can score:** `private.can_score_match(match_id, side)` is true for:
  - competition organisers and scorekeepers;
  - match officials;
  - team members holding `match.score_own` (their own side only);
  - the pickup organiser.

  None of these grants team-admin rights (VER-9).

- **Minutes played** are derived from starters, `sub_on` / `sub_off` and red-card minutes, capped at the edition's or default match length.

### 5.5 Verification (VER-2..4)

```mermaid
stateDiagram-v2
    [*] --> unverified: match created
    unverified --> submitted: result submitted (full time)
    submitted --> verified: organiser finalises / opponent confirms / pickup threshold met
    submitted --> disputed: other side disputes (reason required)
    disputed --> submitted: submitter corrects
    disputed --> verified: organiser or platform admin resolves
    submitted --> expired: no response in N days (D-06)
```

- `match_confirmations(match_id, profile_id, side, decision confirm|dispute, reason)`.
- RPCs: `submit_result`, `confirm_result`, `dispute_result`, `resolve_dispute`.
- A `pg_cron` job handles expiry.
- **Only `verified` matches count toward verified stats and official standings.**

### 5.6 Statistics (STAT-*)

```text
player_match_stats  match_id, participant_id, membership_id, profile_id null, team_id, edition_id null,
                    season_label, played_on, position, started, appeared, minutes null, goals, assists,
                    own_goals, pens_scored, pens_missed, yellow, red, saves, goals_conceded, clean_sheet,
                    player_of_match, provenance, extra jsonb
team_match_stats    match_id, team_id, gf, ga, result, clean_sheet, provenance
career_entries      profile_id, organization/club text or registry ref, from/to, role, self-reported totals,
                    provenance self_reported|external_verified, evidence (registry verification ref)
```

- **Recompute** is one function per match (delete + insert), called on finalise and on any later event edit. It's idempotent and testable.

**Provenance** is labelled everywhere and never silently summed:

| Provenance          | Source                                       |
| ------------------- | -------------------------------------------- |
| `match_verified`    | Events in `verified` matches                 |
| `match_unverified`  | Events in `submitted` or `expired` matches   |
| `external_verified` | Registry-verified claims (D-03)              |
| `self_reported`     | Career entries the player entered themselves |

- **Leaderboards (post-launch)** are views over `player_match_stats`. **Ratings (D-10)** are computed only from verified data, with thresholds and a published formula.

### 5.7 Social: posts, follows, feed (SOC-*)

```text
follows       follower_profile_id, followee_actor_id
posts         id, author_actor_id, posted_by_profile_id, kind post|activity|reel|story, body, visibility,
              expires_at null, shared_post_id null, match_id/edition_id/team_id null, created_at
post_media    post_id, position, storage_path, type image|video, width, height, duration_s, poster_path, status
likes, comments(with parent_id for replies), bookmarks
hashtags, post_hashtags, post_mentions          -- parsed server-side on create
```

- **Feed:** fan-out on read, chronological, keyset pagination on `(created_at, id)`, over the people you follow plus your own posts, excluding blocked authors.
- **Sports activity in the feed:** results and fixtures appear as `kind = 'activity'` posts, authored by the team's or competition's org actor and created by the finalise RPC and a daily fixtures job. Following a team therefore brings its results into your feed through the same mechanism.
- **Scaling path:** add a `feed_items` fan-out-on-write table behind the same query interface when volume demands it.

### 5.8 Media (SOC-1..3)

**Buckets:**

- `avatars` (public);
- `media` (public read; paths `<actor_id>/<uuid>.<ext>`);
- `logos` (public).

All writes are restricted to your own actor folder (or an org you have `content.post_as_org` for), via storage RLS.

**Images:**

- resized and compressed in the browser (≤ 2048 px, WebP/JPEG);
- EXIF stripped;
- MIME and size checked by bucket config and again in the server action.

**Video:**

- **Launch:** short MP4 clips (≤ 60 s, size-capped, resumable upload, poster frame from the browser).
- **Reels and stories (post-launch):** a streaming/transcoding provider (D-09).

**Stories:** `expires_at` hides them via RLS; `pg_cron` purges the files.

### 5.9 Notifications and messaging (SOC-7, SOC-8)

```text
notifications         id, recipient_profile_id, type, actor_id, entity_type, entity_id, data, read_at
conversations         id, kind direct|group|team, team_id null
conversation_members  conversation_id, profile_id, role, last_read_at, muted
messages              id, conversation_id, sender_profile_id, body, created_at, edited_at, deleted_at
```

- **Notifications** are written by the RPCs and triggers that cause them, and delivered via Realtime filtered by recipient (RLS).
- **Messaging:**
  - Realtime on `messages` (members only);
  - typing indicators via Broadcast;
  - unread state from `last_read_at`;
  - team chats sync membership from active team memberships;
  - DM rules respect blocks and minors' settings (D-11).

### 5.10 Moderation and platform administration (PLAT-2, PLAT-3, SOC-9)

```text
reports(reporter, entity_type, entity_id, reason, status, resolved_by)   blocks(blocker, blocked)
platform_admins(profile_id)   verification_requests(actor_id, evidence, status, reviewed_by)
audit.admin_actions(actor_id, action, entity, at, details)
```

## 6. Security

| Area          | Approach                                                                                                                                                                                                                           |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth          | Email confirmation (shared project setting, currently off; on for the final version); password reset; no CAPTCHA for the demo (D-28); sessions refreshed in `proxy.ts`; `getUser()` (server-validated) for authorisation decisions |
| Authorisation | Default-deny RLS on every table; permission helpers in `private` schema (`security definer`, `stable`, fixed `search_path`); RPCs for multi-step operations                                                                        |
| Privacy       | Private data in `profile_private`; minors' defaults (D-11); public reads limited to what the product shows                                                                                                                         |
| Input         | zod on every action; DB constraints as a second layer; server-side parsing of hashtags and mentions                                                                                                                                |
| Abuse         | Rate limits in RPCs (`private.rate_limits`); reports and blocks; audit of admin actions                                                                                                                                            |
| Storage       | Bucket MIME/size limits + storage RLS + server-side checks                                                                                                                                                                         |
| Secrets       | Validated env module; service-role key only in server or scheduled code, never `NEXT_PUBLIC_*`; CI grep check                                                                                                                      |
| Headers       | CSP, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`                                                                                                                                                             |
| Dependencies  | Dependabot or Renovate + `npm audit` in CI                                                                                                                                                                                         |

## 7. Multi-sport readiness (PLAT-1)

```text
sports(code pk, name, positions jsonb, event_types jsonb, periods jsonb, default_match_minutes, default_points jsonb)
```

- `teams.sport`, `competitions.sport` and `matches.sport` reference `sports.code`.
- Event-type validation and forms read from this table. The ledger has `extra jsonb` for sport-specific stats.
- **V2 seeds only football.**

## 8. Performance and accessibility

**Performance:**

- Server Components by default; client islands only for interactivity.
- Paginate every list.
- Indexes defined with each query in the same PR; `explain analyze` on feed, standings and profile queries before launch.
- Images through `next/image` with remote patterns for Supabase Storage.

**Accessibility:**

- WCAG 2.2 AA target; keyboard-operable dialogs and menus;
- colour-contrast checks on team colours (prototype's `readableOn` helper);
- reduced-motion support.

## 9. Testing strategy

| Layer      | Tool                       | Minimum coverage                                                                                                                                                         |
| ---------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pure logic | Vitest                     | Round-robin, standings, minutes, stat recompute expectations, hashtag/mention parsing, time zones                                                                        |
| Database   | pgTAP (`supabase test db`) | Every table's RLS for anon / stranger / member / admin / owner; every RPC's allowed and forbidden paths; triggers (score, audit, last owner)                             |
| E2E        | Playwright                 | Golden journeys: sign up → org → team → invite → competition → live match → verify → stats on profile → result card in follower's feed; mobile viewport for scorekeeping |
| CI         | GitHub Actions             | All of the above on each PR; e2e smoke on preview deploys                                                                                                                |

## 10. Environments and delivery

| Env                         | Supabase | Web | Data |
| --------------------------- | -------- | --- | ---- |
| **Now (demo phase, D-21):** |

| Env         | Supabase                                                            | Web           | Data                             |
| ----------- | ------------------------------------------------------------------- | ------------- | -------------------------------- |
| Local       | CLI + Docker (`supabase start`) for running migrations and DB tests | `next dev`    | `seed.sql` demo data             |
| Shared demo | Existing project, `v2` schema                                       | Vercel (D-23) | Teammates' and friends' accounts |

**Final version:** a new Supabase project (paid tier, backups, D-15), plus a staging project if needed.

**Applying migrations:**

1. Local: `supabase db reset` (tests run here first).
2. Shared demo project: applied by a maintainer with `supabase db push` (needs the DB password), then recorded in the database changelog.

Every migration is recorded in [DATABASE_CHANGELOG.md](../development/DATABASE_CHANGELOG.md) with the environments it has reached.
