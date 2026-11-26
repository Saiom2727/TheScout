# The Scout: Prototype Audit

> **Context update (27 Nov 2026):** the team decided the existing app is a **prototype**, and V2 is a clean rebuild. This audit stays as the factual record of the prototype. Where it recommends _extending_ prototype tables (§9, §10 and the "Proposed change" column in Part 2), read those as **requirements for the V2 design**. The reuse / redesign / discard decisions are in [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md) §1. The prototype is preserved at tag `prototype-v1` (`921b59e`); its database is assessed in [LIVE_DATABASE_ASSESSMENT.md](LIVE_DATABASE_ASSESSMENT.md).

**Date:** 27 Nov 2026 · **Audited from:** local working copy at `/home/omg/TheScout` and the live Supabase project, queried with the public (publishable) key only.

Each finding is labelled:

- **[Verified]**: checked directly in code, git, a command result or a live API response.
- **[Assumption]**: inferred but not confirmed.
- **[Unknown]**: could not be checked with the access available. The item says what is needed to check it.

---

## 1. Summary

- The app is a **Next.js 16 + Supabase** project of about 5,600 lines of TypeScript.
- The **social core** works but is basic:
  - text-only posts, likes, comments
  - role-themed profiles, discover
  - 1:1 messaging, which is not real-time
- The **sports layer** (teams, tournaments, matches, live scoring) works and its database migration **is applied** to the live project. However, **its code exists only as uncommitted changes on one machine.**
- There are **no automated tests**, and the core tables' security policies are **not in the repository**.
- Your brother has a third, separate system in the database (clubs / competitions / seasons / player claims / verification records). It has **no code in this repository** and overlaps conceptually with the sports layer.

## 2. Repository and branches

| Item                  | Finding                                                                                                                                                                                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework             | **[Verified]** Next.js 16.2.9 (App Router, Turbopack), React 19.2.4, TypeScript 5.9.3, Tailwind CSS 4.3.1, ESLint 9.39.4                                                                                                                                                                                       |
| Backend               | **[Verified]** Supabase: `@supabase/supabase-js` 2.108.2, `@supabase/ssr` 0.12.0. Auth, Postgres, Storage, Realtime                                                                                                                                                                                            |
| Other deps            | **[Verified]** `lucide-react` 1.81.0 (icons; added on the sports branch)                                                                                                                                                                                                                                       |
| Commits               | **[Verified]** 3 commits in total: `d6a57d3` create-next-app, `929a9cc` INIT, `a5546aa` gitignore                                                                                                                                                                                                              |
| `main`                | **[Verified]** At `a5546aa`, same as `origin/main`                                                                                                                                                                                                                                                             |
| `feature/tournaments` | **[Verified]** **Points at the same commit `a5546aa`; it has no commits of its own.** All sports work is uncommitted in the working tree: 13 tracked files changed (10 modified, 1 renamed, 2 deleted) and 9 new untracked paths, not counting these docs. It is not pushed, so your brother does not have it. |
| Uncommitted deletions | **[Verified]** `AGENTS.md` and `CLAUDE.md` are deleted in the working tree. `AGENTS.md` held the note that Next 16 has breaking changes.                                                                                                                                                                       |
| Migrations in repo    | **[Verified]** Only `supabase/migrations/20261126000000_teams_tournaments.sql` (sports layer). There are **no migrations for the core social tables**; they were presumably created in the Supabase dashboard **[Assumption]**.                                                                                |
| Tests / CI            | **[Verified]** No test files, no test runner config, no `.github/` workflows.                                                                                                                                                                                                                                  |
| Environment           | **[Verified]** `.env.local` holds `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. It is git-ignored (`.env*`).                                                                                                                                                                          |

### Branch differences

The two branches have no committed difference. The real difference is between `main` and the **working tree**:

| Change                                                                                   | Files                                                                                                                                               |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Env var renamed `NEXT_PUBLIC_SUPABASE_ANON_KEY` → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `utils/supabase/{client,server,middleware}.ts`, `README.md`                                                                                         |
| `middleware.ts` → `proxy.ts` (Next 16 convention)                                        | `proxy.ts`                                                                                                                                          |
| New design system (tokens, fonts, utilities)                                             | `app/globals.css`, `app/layout.tsx`                                                                                                                 |
| New navbar with a mobile tab bar                                                         | `app/components/Navbar.tsx`, `app/components/NavLinks.tsx`                                                                                          |
| Sports layer                                                                             | `app/actions/sports.ts`, `app/components/sports/*`, `app/tournaments/**`, `app/teams/**`, `app/matches/**`, `lib/sports/*`, `supabase/migrations/*` |
| "Teams & stats" card on profiles                                                         | `app/profile/[id]/page.tsx` (2-line insertion)                                                                                                      |
| Docs                                                                                     | `FEATURES.md`, README "Set up the database" section                                                                                                 |

**Merge risk:** low. Nothing on `main` has changed since the branch point, so committing the working tree and merging is a fast-forward. **The risk is the reverse:** the work could be lost because it isn't committed.

## 3. Checks run

| Check                                              | Result                                                                                                                                                                            |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx tsc --noEmit`                                 | **[Verified]** Passes, 0 errors                                                                                                                                                   |
| `npx next build`                                   | **[Verified]** Compiles; 21 routes, all dynamic                                                                                                                                   |
| `npx eslint .`                                     | **[Verified]** 32 problems (29 errors, 3 warnings), **all in pre-existing files**: 26× `no-explicit-any`, 3× unused vars, 3× unescaped entities. The new sports code lints clean. |
| Sports migration on throwaway Postgres 15 (Docker) | **[Verified]** (26 Nov) Applies cleanly and re-applies idempotently. Score trigger, event validation, RLS (host vs stranger vs anonymous) and the claim flow behave as designed.  |
| Round-robin and standings logic                    | **[Verified]** (26 Nov) Ad-hoc script: every pair meets exactly once, no team double-booked, home games balanced, correct table ordering. Not a committed test.                   |
| Automated test suite                               | **None exists.**                                                                                                                                                                  |

## 4. Live database

Queried through the REST API with the publishable key, i.e. as an **anonymous visitor**. "Visible to anon" means RLS allows unauthenticated reads.

### 4.1 Core social tables (no migration in repo)

| Table             | Columns (verified)                                                                                                                                                                                                           | Rows visible to anon | Used by code                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------- |
| `profiles`        | id, full_name, role_type, sport, onboarding_completed, updated_at, position, height, weight, location, bio, achievements, team_name, instagram_url, twitter_url, experience_level, age, linkedin_url, contact_email, website | 7 (all)              | Yes. **`twitter_url`, `age` and `achievements` are never used by the code** [Verified, grep]. |
| `posts`           | id, user_id, content, created_at                                                                                                                                                                                             | 4                    | Yes (text only)                                                                               |
| `likes`           | id, post_id, user_id, created_at                                                                                                                                                                                             | 1                    | Yes                                                                                           |
| `comments`        | id, post_id, user_id, content, created_at                                                                                                                                                                                    | 2                    | Yes                                                                                           |
| `messages`        | sender_id, receiver_id, content, is_read, created_at (from code)                                                                                                                                                             | 0                    | Yes. Anon sees nothing; whether that's RLS or no rows is **[Unknown]**.                       |
| `achievements`    | id, user_id, title, organization, date_achieved, type, created_at                                                                                                                                                            | 1                    | Yes                                                                                           |
| `highlights`      | (from code) id, user_id, title, video_url, created_at                                                                                                                                                                        | 0                    | Yes                                                                                           |
| `endorsements`    | id, athlete_id, coach_id, content, created_at                                                                                                                                                                                | 1                    | Yes                                                                                           |
| `player_stats`    | id, user_id, season, stat_name, stat_value (text), created_at                                                                                                                                                                | 4                    | Yes. Free-form, self-reported.                                                                |
| `saved_prospects` | (from code) id, coach_id, athlete_id                                                                                                                                                                                         | 0                    | Yes                                                                                           |

**RLS policies for these tables: [Unknown].** They aren't in the repo, and policies can't be read with the publishable key. To export them, run this in the Supabase SQL Editor:

```sql
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname in ('public', 'storage') order by tablename, policyname;
```

### 4.2 Sports layer (`20261126000000_teams_tournaments.sql`), applied

**[Verified]** All six tables exist with the expected columns, and the `logos` storage bucket exists (a missing object returns "Object not found", not "Bucket not found").

| Table              | Rows | Notes                                                                                                |
| ------------------ | ---- | ---------------------------------------------------------------------------------------------------- |
| `teams`            | 2    | Managed by `created_by` (single admin)                                                               |
| `team_members`     | 1    | Roster spots; `profile_id` optional; `claim_profile_id` for pending claims; soft-delete via `active` |
| `tournaments`      | 1    | `host_id` controls everything                                                                        |
| `tournament_teams` | 1    | Optional `group_name`                                                                                |
| `matches`          | 0    | `tournament_id` already nullable; `home_team_id` / `away_team_id`                                    |
| `match_events`     | 0    | goal, penalty_goal, own_goal, penalty_miss, yellow_card, red_card                                    |

**Database functions (from the migration):**

- `is_tournament_host`, `can_manage_team`, `can_manage_match`: permission helpers (security definer).
- `validate_match_event` (trigger): checks the team is playing and the player is on that roster.
- `apply_goal_event` (trigger): updates the score on goal insert/delete; own goals count for the opponent.
- `request_roster_claim`, `resolve_roster_claim`: claim workflow.

**Realtime:** `matches` and `match_events` are added to the `supabase_realtime` publication.

### 4.3 Unowned "verification" system, likely your brother's

**[Verified]** These tables exist and are readable by anon, but **no code in this repository references them**.

| Table                  | Columns                                                                                                                                         | Rows | What it appears to be                                                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `clubs`                | id, name, normalized_name, country, source, created_at                                                                                          | 21   | Registry of real clubs. Sources: ISL_REGISTRY 8, OFFICIAL_AIFF 4, ILEAGUE_REGISTRY 3, ACADEMY_REGISTRY 3, USER_SUBMITTED 2, AIFF_REGISTRY 1 |
| `competitions`         | id, name, normalized_name, organizer, country, created_at                                                                                       | 10   | Real competitions (e.g. Indian Super League, AIFF Youth League)                                                                             |
| `seasons`              | id, competition_id, name, start_date, end_date                                                                                                  | 10   | Seasons of those competitions                                                                                                               |
| `player_claims`        | id, player_id, club_id, competition_id, season_id, claimed_matches, claimed_goals, claimed_assists, verification_status, created_at, updated_at | 2    | A player's claimed historical stats. Statuses seen: `OFFICIAL_RECORD_MATCH`, `RECORD_NOT_FOUND`                                             |
| `verification_records` | id, claim_id, record_id, confidence_score, discrepancy_flags, source, source_url, verified_at                                                   | 1    | Result of checking a claim against an external source (e.g. `AIFF_PUBLIC_ROSTER`, confidence 0.95)                                          |

- **[Assumption]** `verification_records.record_id` points at a table of official records I couldn't find by probing likely names. It may be in another schema or not created yet.
- **[Assumption]** This is in-progress work by your brother. **It overlaps directly with V2 requirement STAT-8** (manual vs verified stats) and conceptually with `teams` and `tournaments`. See [OPEN_DECISIONS.md](OPEN_DECISIONS.md), D-03.

### 4.4 Storage and Realtime

| Item             | Finding                                                                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Buckets          | **[Verified]** `logos` (public; 2 MB limit; PNG/JPG/WebP; writes limited to `<user id>/` folders). Other buckets: **[Unknown]**. |
| Realtime in code | **[Verified]** Only `app/matches/[id]/LiveRefresher.tsx` subscribes. **Messaging has no realtime subscription.**                 |

## 5. Application map

### 5.1 Routes

| Route                                                             | Access                                | Purpose                                                                                | Branch                              |
| ----------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------- |
| `/`                                                               | Login required (redirects)            | Feed: post form + all posts                                                            | main                                |
| `/login`                                                          | Public                                | Email/password sign-in & sign-up (server actions)                                      | main                                |
| `/onboarding`                                                     | Login                                 | Name + role (athlete / coach / academy / sponsor)                                      | main                                |
| `/profile/[id]`                                                   | Public                                | Role-themed profile, posts, highlights, timeline, stats, endorsements, coach shortlist | main (+ Teams card on working tree) |
| `/edit-profile`                                                   | Login                                 | Profile form, highlights, achievements, free-form stats                                | main                                |
| `/discover`                                                       | Login                                 | Profile search with filters                                                            | main                                |
| `/inbox`                                                          | Login                                 | 1:1 conversations                                                                      | main                                |
| `/auth/signout`                                                   | POST                                  | Sign out                                                                               | main                                |
| `/tournaments`, `/tournaments/new`                                | Public / Login                        | Hub; create                                                                            | working tree                        |
| `/tournaments/[slug]` (+ `/table`, `/stats`, `/teams`, `/manage`) | Public; manage = host only            | Tournament pages                                                                       | working tree                        |
| `/teams`, `/teams/new`, `/teams/[slug]`, `/teams/[slug]/manage`   | Public / Login / admin                | Teams                                                                                  | working tree                        |
| `/matches/[id]`                                                   | Public; scorekeeper panel = host only | Match centre + live scoring                                                            | working tree                        |

### 5.2 How data is written

| Pattern                                                                   | Where                                                                                                                                                                 | Notes                                                                           |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Browser writes directly to Supabase** (security relies entirely on RLS) | `PostForm`, `PostCard`, `ProfileForm`, `onboarding/page`, `AchievementForm`, `HighlightForm`, `EndorsementForm`, `SaveProspectButton`, `ChatBox` (9 files) [Verified] | No server-side validation. Safe only if the (unknown) RLS policies are correct. |
| **Server actions**                                                        | `app/login/actions.ts`, `app/inbox/actions.ts`, `app/actions/sports.ts`                                                                                               | Sports actions validate input; permissions are enforced by RLS.                 |
| **Database RPCs / triggers**                                              | Sports migration only                                                                                                                                                 | Score keeping, validation, claims                                               |

## 6. What works, what's incomplete, what's broken

### Working **[Verified by code reading; sports layer also by DB tests]**

- **Auth:** email/password sign-up, login, logout; session refresh in `proxy.ts`.
- **Onboarding:** role selection.
- **Profiles:** role themes, edit form, highlights (YouTube embeds), timeline, free-form stats, endorsements, coach shortlist.
- **Feed:** create, edit and delete own posts; likes; comments.
- **Discover:** filters by name, role, sport and level.
- **Messaging:** 1:1 conversation list and history.
- **Sports layer:** teams, rosters, claims, tournaments (league / groups / knockout-by-name), round-robin generation, standings, leaderboards, match centre, live scoring with realtime refresh.

### Incomplete

| Item                                                                                                                         | Finding                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Messaging realtime                                                                                                           | **[Verified]** No subscription; new messages appear only after a refresh or after you send one. README claims real-time. |
| Read receipts                                                                                                                | **[Verified]** `markChatAsRead` (`app/inbox/actions.ts`) is **never called**; `is_read` is never set.                    |
| Posts                                                                                                                        | **[Verified]** Text only. No media, sharing, hashtags or mentions.                                                       |
| Feed scale                                                                                                                   | **[Verified]** Feed and profile load **all** posts with all likes and comments in one query, with no pagination.         |
| Inbox scale                                                                                                                  | **[Verified]** Loads **all** of a user's messages, then filters in memory.                                               |
| Notifications, follows, bookmarks, stories, reels                                                                            | Not implemented.                                                                                                         |
| Knockout brackets, lineups, substitutions, minutes, friendlies UI, pickup games, scorekeeper delegation, result verification | Not implemented. The schema allows standalone matches, but there is no UI to create them.                                |

### Bugs **[Verified]**

1. `app/profile/[id]/page.tsx:157` builds the Tailwind class `md:grid-cols-${isOrg ? '3' : '4'}` dynamically. Tailwind can't detect it, so the class is never generated and the grid stays at 2 columns on desktop.
2. `markChatAsRead` is dead code (see above).
3. In the sports layer, `adjustScore` reads then writes the score. Two scorekeepers pressing +1 at the same moment could lose an update. This is low-impact today because there's only one scorekeeper per match.
4. In the sports layer, kick-off times are converted using the browser's **current** UTC offset. A fixture scheduled across a daylight-saving change would shift by one hour.

## 7. Technical debt

| Item                                                                  | Impact                                                                                       |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| No migrations for the core schema; policies not in source control     | Can't reproduce the database, review security or run local tests. **Highest-priority debt.** |
| No generated database types; 26 `any`s                                | Type errors in queries are invisible.                                                        |
| 9 components write to the database from the browser                   | Validation and business rules live only in UI code.                                          |
| `profiles.role_type` is a single value                                | Contradicts ACC-3 (multiple roles). Academy and sponsor are modelled as _people_.            |
| `profiles.team_name` (free text) vs `teams`                           | Two notions of "my team".                                                                    |
| `profiles.achievements` (unused text column) vs `achievements` table  | Duplicate.                                                                                   |
| `player_stats` (free-form text values)                                | Can't be aggregated reliably; must be labelled self-reported in V2.                          |
| Every sports server action calls `revalidatePath('/', 'layout')`      | Simple, but invalidates every page on each write.                                            |
| Old pages use inline styles and the old blue theme                    | Visual inconsistency with the new design system.                                             |
| `console.log` of login and sign-up attempts in `app/login/actions.ts` | Leaks user emails into server logs.                                                          |

## 8. Security risks

| #   | Risk                                                                                                                                                                                  | Status                                    | Severity                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------- |
| S1  | **Core-table RLS policies unknown.** With 9 components writing from the browser, a missing or loose policy would let any user edit or delete others' posts, profiles or endorsements. | [Unknown] Export policies (query in §4.1) | **High until verified** |
| S2  | `profiles` is fully readable by anonymous visitors, **including `contact_email`** (currently empty for all 7 users, so no data is exposed today).                                     | [Verified]                                | Medium (privacy)        |
| S3  | Endorsements and saved prospects are "coach only" in the UI, but whether the database enforces this is unknown. Any user may be able to post an endorsement.                          | [Unknown]                                 | Medium                  |
| S4  | Sports layer: a tournament host can add **any** team to their tournament without the team's consent.                                                                                  | [Verified], by design for the MVP         | Low–Medium              |
| S5  | Sports layer: any signed-in user can file a claim on any unlinked roster spot. The admin must approve, but there's no rate limit, so claims could be spammed.                         | [Verified]                                | Low                     |
| S6  | No report/block, no moderation tools, no age handling, yet the product targets academies and colleges, where many users will be minors.                                               | [Verified], absent                        | **High for V2 launch**  |
| S7  | Unowned verification tables are readable by anon, including `player_claims.player_id` with claimed stats.                                                                             | [Verified] readable; intent [Unknown]     | Low–Medium              |
| S8  | No rate limiting on posts, messages, sign-ups or claims.                                                                                                                              | [Verified], absent                        | Medium                  |
| S9  | User emails logged on login and sign-up (§7).                                                                                                                                         | [Verified]                                | Low                     |

## 9. Duplicated or conflicting implementations

| Concept                      | Implementations                                                                                                                                    | Recommendation                                                                                                                                                       |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Team / club                  | `profiles.team_name` (text) · `teams` (sports layer) · `clubs` (verification registry)                                                             | `teams` becomes the operational entity, owned by an **organisation**; `clubs` becomes an external _registry_ that organisations can link to; `team_name` is retired. |
| Competition                  | `tournaments` (platform-hosted) · `competitions` + `seasons` (external registry)                                                                   | Keep both, with different purposes. Tournaments may optionally link to a competition and season. Needs agreement with your brother (D-03).                           |
| Player stats                 | `player_stats` (self-reported, free-form) · `player_claims` + `verification_records` (externally verified claims) · `match_events` (match-derived) | Three **provenance levels**, all kept and clearly labelled (see architecture §6).                                                                                    |
| Roster claim vs player claim | `team_members.claim_profile_id` ("this roster spot is me") · `player_claims` ("I played N games for club X")                                       | Different things. Rename in the UI to avoid confusion ("Claim roster spot" vs "Add career history").                                                                 |
| Organisation identity        | `profiles.role_type in ('academy','sponsor')` · `teams`                                                                                            | V2 adds `organizations`; existing academy/sponsor _profiles_ are migrated (D-04).                                                                                    |
| Achievements                 | `profiles.achievements` (unused) · `achievements` table                                                                                            | Drop the column after confirming it's empty.                                                                                                                         |

## 10. What to preserve

| Keep as is                                                                           | Keep, but extend                                                                   | Replace over time                                         |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Supabase Auth + `proxy.ts` session refresh                                           | `profiles` (add handle, avatar, date of birth, privacy)                            | `profiles.role_type` → multi-role table                   |
| Design system (`globals.css`, fonts, `TeamBadge`, `MatchCard`, `TabNav`, `FormBits`) | `teams` (+ organisation, kind), `team_members` (+ status, history)                 | Direct browser writes → server actions                    |
| Standings and round-robin logic (`lib/sports/standings.ts`)                          | `matches` (+ type, verification, formations), `match_events` (+ more types, audit) | `messages` (sender/receiver) → conversations model        |
| Score trigger, event validation, claim RPCs                                          | `tournaments` (+ organisers, scorekeepers, stages)                                 | `computePlayerStats` in TypeScript → database stat ledger |
| Achievements, highlights, endorsements, saved prospects                              | `posts` (+ media, author actor, kind)                                              | Free-form `player_stats` → labelled "self-reported"       |
| `logos` bucket and its policies                                                      | Discover (+ orgs, teams, handles)                                                  |                                                           |

---

# Part 2: Gap analysis

Columns: **Requirement** (ID from [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md)) · **Existing** · **Gap** · **Proposed change** · **Dependencies** · **Priority**.

| Req        | Existing                                                            | Gap                                               | Proposed change                                                                                                                                                      | Depends on     | Priority      |
| ---------- | ------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------- |
| ACC-1      | `profiles` 1:1 with auth user                                       | No public handle or avatar                        | Add `actors` (handle, display name, avatar) linked to profile                                                                                                        | —              | P0            |
| ACC-2      | Academy/sponsor are _personal_ profiles; `teams` has one admin      | No organisation accounts                          | `organizations` table (club, college, academy, community, sponsor) with an `actors` row                                                                              | ACC-1          | P0            |
| ACC-3      | `profiles.role_type` (single)                                       | Can't be player + coach                           | `person_roles(profile_id, role)`; keep `role_type` as legacy "primary role" until migrated                                                                           | —              | P0            |
| ACC-4      | `team_members` allows many teams                                    | Works; no history or status                       | See TEAM-8                                                                                                                                                           | —              | ✓ mostly done |
| ACC-5/6    | `teams.created_by` only                                             | No multi-admin or permissions                     | `organization_members(org, profile, role)` + role→permission map + `has_org_permission()`                                                                            | ACC-2          | P0            |
| ACC-7      | Mixed together in `role_type`                                       | Concepts conflated                                | Separate tables: profiles / person_roles / team_memberships / organization_members                                                                                   | ACC-2,3,5      | P0            |
| ACC-8      | None                                                                | No handles                                        | `actors.handle` unique, case-insensitive, reserved words                                                                                                             | ACC-1          | P0            |
| TEAM-1     | Generic `teams`                                                     | No team kind                                      | `teams.kind` (club, college, community, pickup) + `organization_id`                                                                                                  | ACC-2          | P0            |
| TEAM-2/3/4 | None                                                                | No invites or join requests                       | `team_memberships.status` (invited / requested / active / declined / left) + RPCs to accept, approve, reject + notifications                                         | ACC-5, SOC-7   | P0            |
| TEAM-5     | Roster spots + claims **working**                                   | Claims not rate-limited                           | Keep; add rate limit and notification                                                                                                                                | SOC-7          | ✓ extend      |
| TEAM-6/7   | Multiple rows per role allowed                                      | —                                                 | Keep                                                                                                                                                                 | —              | ✓ done        |
| TEAM-8/9   | Soft delete via `active`                                            | No start/end dates                                | `started_on`, `ended_on`, `status='left'`; stats keyed to the membership row, never deleted                                                                          | —              | P0            |
| SOC-1      | Text posts                                                          | No media                                          | `post_media` table + `media` bucket + client-side compression                                                                                                        | Media pipeline | P0            |
| SOC-2/3    | None                                                                | No reels or stories                               | `posts.kind` (post, reel, story, activity) + `expires_at` for stories + scheduled cleanup                                                                            | SOC-1, D-09    | P1            |
| SOC-4      | None                                                                | No follows                                        | `follows(follower_profile_id, followee_actor_id)`                                                                                                                    | ACC-1          | P0            |
| SOC-5      | Likes, comments **working**                                         | No share or bookmarks                             | `posts.shared_post_id`, `bookmarks` table                                                                                                                            | —              | P1            |
| SOC-6      | None                                                                | No hashtags or mentions                           | Parse on save (server action): `hashtags`, `post_hashtags`, `post_mentions`                                                                                          | ACC-8          | P1            |
| SOC-7      | None                                                                | No notifications                                  | `notifications` table written by triggers/RPCs; realtime delivery                                                                                                    | ACC-1          | P0            |
| SOC-8      | 1:1 messages, not real-time                                         | No realtime; read receipts dead                   | `conversations` + `conversation_members` + realtime + `last_read_at`; migrate existing messages                                                                      | —              | P0            |
| SOC-9      | None                                                                | No verification                                   | `actors.verified_at` + `verification_requests` + platform admin review                                                                                               | PLAT-3         | P1            |
| SOC-10     | Posts tied to `user_id`                                             | Orgs can't post                                   | `posts.author_actor_id` + `posted_by` (the person who clicked) + permission check                                                                                    | ACC-2,5        | P0            |
| SOC-11     | Feed = all posts, chronological                                     | No following-based feed or sports activity        | Feed query over followed actors + `activity` posts auto-created on match final / team announcements; cursor pagination                                               | SOC-4, FOOT    | P0            |
| FOOT-1     | League, groups, knockout-by-name **working**                        | No bracket, stages or multiple organisers         | `tournament_staff` (organiser, scorekeeper); bracket view (P1)                                                                                                       | ACC-5          | P0 / P1       |
| FOOT-2/10  | `tournament_id` nullable                                            | No UI, no approval                                | `matches.kind = friendly` + request/accept flow between team admins                                                                                                  | ACC-5, VER-5   | P0            |
| FOOT-3     | None                                                                | No pickup games                                   | `matches.kind = pickup`, ad-hoc sides as `teams.kind='pickup'`, open participant list                                                                                | VER-6          | P1            |
| FOOT-4/6   | None                                                                | No participants, lineups, subs or formations      | `match_participants` (person or roster spot, side, starter, shirt, position, minutes on/off) + `matches.home_formation/away_formation` + `sub_on` / `sub_off` events | TEAM-8         | P0            |
| FOOT-5     | Round-robin generator + single fixtures **working**                 | —                                                 | Keep; add knockout seeding (P1)                                                                                                                                      | —              | ✓             |
| FOOT-7/8   | Live scoring + timeline **working** for host                        | Only host can score; events can't be edited       | Scorekeepers (VER-7); event edits allowed with audit                                                                                                                 | VER-7,10       | P0            |
| FOOT-9     | TypeScript aggregation per request                                  | Not scalable; no minutes, appearances or GK stats | Stat ledger (see STAT-7)                                                                                                                                             | FOOT-4         | P0            |
| VER-1      | Host-only control                                                   | No delegated scorekeepers                         | `tournament_staff` + `match_officials`                                                                                                                               | ACC-5          | P0            |
| VER-2/4    | None                                                                | No confirmation or dispute                        | `matches.verification_status` + `match_confirmations`; state machine in architecture §5                                                                              | FOOT-2, SOC-7  | P0            |
| VER-3      | None                                                                | —                                                 | Participant confirmation threshold (D-05)                                                                                                                            | FOOT-3         | P1            |
| VER-5      | —                                                                   | —                                                 | Friendly created as `pending_acceptance` until the opponent accepts                                                                                                  | FOOT-2         | P0            |
| VER-7/8/9  | None                                                                | —                                                 | `match_officials(match, profile, role scorekeeper/referee)`; `can_score_match()` independent of team admin                                                           | —              | P0 / P1       |
| VER-10     | None                                                                | No audit                                          | `match_event_history` written by trigger (who, when, old, new)                                                                                                       | —              | P0            |
| STAT-1..6  | Goals, assists, cards only                                          | No appearances, minutes, starts, GK stats or POTM | Participation + extended events → `player_match_stats` ledger computed on finalise                                                                                   | FOOT-4, VER-2  | P0            |
| STAT-7     | Partially (events)                                                  | —                                                 | Ledger recomputed from events (idempotent)                                                                                                                           | FOOT-4         | P0            |
| STAT-8     | `player_stats` (self) · `player_claims` (external) · events (match) | Not labelled                                      | `provenance` on every stat surface: verified-match / unverified-match / externally-verified / self-reported                                                          | D-03           | P0            |
| RANK-1/2   | Tournament top-scorer lists                                         | No cross-competition leaderboards or filters      | SQL views over the ledger, filtered by competition, season, team, location, position                                                                                 | STAT-*         | P1            |
| RANK-3..6  | None                                                                | —                                                 | Transparent, position-aware, minimum-minutes rating, labelled "provisional"                                                                                          | RANK-1, D-10   | P2            |
| PLAT-1     | `sport` text column                                                 | Event types and positions hard-coded for football | `sports` reference table (event types, positions, points rules) used by forms and validation                                                                         | —              | P0 (design)   |
| PLAT-2     | None                                                                | —                                                 | `reports`, `blocks`; blocked users hidden from feed and DMs                                                                                                          | —              | P0            |
| PLAT-3     | None                                                                | —                                                 | `platform_admins` + admin pages                                                                                                                                      | —              | P0            |
| PLAT-4     | Profiles fully public                                               | Contact email exposed                             | Move private fields to `profile_private` (owner-only RLS); visibility settings                                                                                       | —              | P0            |
| PLAT-5     | None                                                                | —                                                 | Vitest + local Supabase + RLS tests + Playwright smoke tests + CI                                                                                                    | —              | P0            |
