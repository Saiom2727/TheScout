> **Superseded for scheduling (3 Dec 2026):** the build order now lives in [FINAL_PLAN.md](FINAL_PLAN.md), based on `The-Scout-Build-Blueprint.pdf` (v1.0). This file remains the architecture-era roadmap.

# The Scout V2: Implementation Roadmap (clean rebuild)

**Status:** Revision 2, **awaiting approval**. No V2 code has been written. **Date:** 27 Nov 2026
**Supersedes:** revision 1 (incremental migration of the prototype), which is kept in git history at tag `prototype-v1`.

**The decision this reflects:** the existing app is a **prototype**. V2 is a clean implementation on its own branch and its own Supabase projects. The prototype is a reference for features, design identity and lessons learned; nothing is carried over without evaluation.

Related: [Architecture](TECHNICAL_ARCHITECTURE.md) · [Requirements](PRODUCT_REQUIREMENTS.md) · [Open decisions](OPEN_DECISIONS.md) · [Prototype audit](CURRENT_STATE_AUDIT.md) · [Live DB assessment](LIVE_DATABASE_ASSESSMENT.md) · [Developer log](../development/DEVELOPER_LOG.md)

---

## 1. What to reuse, redesign or discard from the prototype

### 1.1 Reuse

These are ported into V2 **after review**, with tests, and rewritten to V2's conventions where needed.

| Item                                                                                                                    | Prototype location                                                                   | Why it's worth keeping                                | How it's reused                                               |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------- |
| **Design identity:** ink / volt / paper palette, Barlow Condensed + Geist, condensed italic headlines, scoreboard style | `app/globals.css`, `app/layout.tsx`                                                  | Distinctive, sporty, liked; works in the browser      | Becomes the V2 design-token file and typography scale         |
| Team **monogram badge** (initials in team colour, readable-text contrast)                                               | `components/sports/TeamBadge.tsx`, `lib/sports/format.ts` (`initials`, `readableOn`) | Good fallback when there's no logo                    | Ported into `ui/` with unit tests                             |
| Match card, scoreboard, timeline, standings table, leaderboard **layouts**                                              | `components/sports/*`, `app/matches/[id]`, `app/tournaments/[slug]/*`                | Proven on desktop and mobile in screenshots           | Visual reference; rebuilt on V2 data types                    |
| Mobile bottom tab bar + desktop pill nav                                                                                | `components/NavLinks.tsx`                                                            | Mobile-first navigation                               | Rebuilt in the V2 app shell                                   |
| **Round-robin generator** (circle method + home balancing)                                                              | `lib/sports/standings.ts` (`roundRobin`)                                             | Correct; checked with an ad-hoc script                | Ported as-is, with a committed Vitest suite                   |
| **Standings algorithm** (points, GD, GF, form, groups)                                                                  | `lib/sports/standings.ts` (`computeStandings`)                                       | Correct ordering, checked                             | Ported; later fed from the stat ledger                        |
| Score-from-events trigger, event validation trigger                                                                     | `supabase/migrations/20261126…sql`                                                   | Puts integrity rules in the database                  | Concept kept; rewritten for participants and the audit log    |
| **Roster-spot claim** flow (unlinked spot → "this is me" → admin approves)                                              | migration + `teams/[slug]`                                                           | Key for hosts registering players who have no account | Concept kept inside V2 memberships                            |
| Server actions + `useActionState` + `useFormStatus` form pattern                                                        | `app/actions/sports.ts`, `FormBits.tsx`                                              | Fits Next 16; progressive enhancement                 | Kept, plus shared zod schemas                                 |
| Next 16 `proxy.ts` Supabase session refresh                                                                             | `proxy.ts`, `utils/supabase/*`                                                       | Correct for Next 16                                   | Re-scaffolded from current Supabase SSR guidance              |
| Realtime "refresh on change" for live matches                                                                           | `matches/[id]/LiveRefresher.tsx`                                                     | Simple and effective                                  | Kept as a pattern                                             |
| Timezone lesson: render times in the viewer's timezone on the client                                                    | `FormBits.tsx` (`LocalTime`)                                                         | Avoids server/client mismatch                         | Kept; V2 also stores the venue's IANA timezone (see redesign) |

### 1.2 Redesign

The concept is valid, but the prototype's model is wrong for V2.

| Concept                                                                      | Prototype problem                                                         | V2 design                                                                                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Identity & roles                                                             | One `profiles.role_type` value; academies and sponsors modelled as people | `profiles` + `actors` (handles) + `person_roles` + `organizations` + `organization_members`                                            |
| Teams                                                                        | Owned by one user (`created_by`)                                          | Owned by an organisation; permission-based admin                                                                                       |
| Roster                                                                       | `team_members` with an `active` flag; no invites, requests or history     | `team_memberships` with a status lifecycle and dates                                                                                   |
| Competitions                                                                 | `tournaments` with `host_id` only; knockout by name                       | `competitions` → `competition_editions` → stages / groups / rounds, with organiser and scorekeeper staff; team entries need consent    |
| Matches                                                                      | Home/away teams; host-only control; no kinds                              | Kinds (competition, friendly, pickup), officials, participants and lineups, verification status, **venue timezone**                    |
| Events                                                                       | Insert/delete only; no audit; member-based                                | Participant-based, editable, append-only history                                                                                       |
| Stats                                                                        | Computed in TypeScript on each request                                    | Per-match stat ledger with provenance; rebuildable                                                                                     |
| Posts                                                                        | Text only; authored by a user                                             | Authored by an actor (person or org); media; kinds (post, activity, later reel and story)                                              |
| Messaging                                                                    | sender/receiver rows; not real-time; read state unused                    | Conversations + members + Realtime + `last_read_at`                                                                                    |
| Profile page                                                                 | One large file with role-specific colour themes                           | Composed from domain sections (identity, career, stats, posts)                                                                         |
| Discover                                                                     | `ilike` over profiles                                                     | Search across actors (people + orgs), teams and competitions                                                                           |
| Permissions                                                                  | Owner-id checks                                                           | Named permissions resolved by `has_org_permission()` etc.                                                                              |
| Free-form scouting extras: highlights, achievements, endorsements, shortlist | Bespoke tables per feature                                                | Highlights → video posts; achievements → career timeline entries; endorsements and shortlists **deferred** (revisit post-launch, D-27) |

### 1.3 Discard

| Item                                                                                        | Reason                                                                                                  |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| The prototype's **database schema** (all dashboard-created tables and the sports migration) | V2 gets its own `v2` schema, built only from migrations (D-21). Only data selected by D-22 is imported. |
| `profiles.team_name`, `profiles.achievements`, `twitter_url`, `age` (as public text)        | Duplicates or unused; age becomes a private date of birth                                               |
| Free-form `player_stats` (text values)                                                      | Can't be aggregated; replaced by match-derived stats + structured historical claims                     |
| **Direct database writes from browser components**                                          | All writes go through validated server actions or RPCs                                                  |
| `any`-typed Supabase access                                                                 | Generated database types + typed query modules                                                          |
| `revalidatePath('/', 'layout')` after every write                                           | Targeted revalidation per route or tag                                                                  |
| Dashboard-made schema changes                                                               | Migrations only, reviewed in PRs                                                                        |
| Role-specific profile colour themes (blue/red/green/amber)                                  | One design system; identity shown through badges and roles instead                                      |
| Logging user emails in auth actions                                                         | Privacy                                                                                                 |

## 2. Branch, environment and repository strategy

| Item      | Plan                                                                                                                                                                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prototype | Frozen at tag **`prototype-v1`** (`921b59e`) on `feature/tournaments`. Kept checked out side-by-side with `git worktree add ../TheScout-prototype prototype-v1` for reference.                                                                              |
| V2 branch | **`v2`**, created from the current commit. Its first commit removes the prototype app code (preserved by the tag) and keeps `docs/`. Feature branches `v2/<area>-<topic>` merge into `v2` via PRs.                                                          |
| `main`    | Unchanged until V2 launch, then fast-forwarded or merged to `v2`.                                                                                                                                                                                           |
| Supabase  | **Demo phase:** the existing project, with all V2 objects in a separate `v2` schema (D-21); the prototype's `public` tables are left alone. A **local** stack (Supabase CLI + Docker) runs migrations and DB tests first. **Final version:** a new project. |
| Hosting   | Vercel (D-23): one demo deployment of `v2` for teammates and friends.                                                                                                                                                                                       |
| Commits   | Conventional-style messages (`feat:`, `fix:`, `db:`, `docs:`, `test:`). Every PR updates `DEVELOPER_LOG.md`, and `DATABASE_CHANGELOG.md` when it includes a migration.                                                                                      |

## 3. Phases

**Size:** S ≈ days · M ≈ 1–2 weeks · L ≈ 2–4 weeks for one developer. These are rough guides only. Every phase ends with: CI green, the developer log updated, known issues updated, and a demoable build on the demo deployment.

```text
P0 Backup & assessment ──► P1 Foundations ──► P2 Identity & orgs ─┬─► Football track: P3 Teams ► P4 Competitions ► P5 Matches ► P6 Verification ► P7 Stats
                                                                  └─► Social track:   P8 Social core ► P9 Messaging
                                                     both tracks ──► P10 Trust & safety ──► P11 Launch readiness ──► V2 LAUNCH
Post-launch: P12 Reels/stories/video · P13 Leaderboards · P14 Ratings · P15 Second sport
```

### P0: Backup and assessment · S · _mostly done_

|                           |                                                                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Done**                  | Prototype committed (`921b59e`) and tagged `prototype-v1`; verified git bundle; anonymous-data JSON export; live DB assessment ([LIVE_DATABASE_ASSESSMENT.md](LIVE_DATABASE_ASSESSMENT.md)); developer docs created |
| **Remaining (needs you)** | Push branch + tag to GitHub (SSH needed your key). Full `pg_dump` with the DB password. Export the RLS policies. Answer D-03 with your brother.                                                                     |
| **Acceptance**            | The prototype can be restored from GitHub **and** from the bundle; the full dump file exists and `pg_restore --list` reads it                                                                                       |

### P1: Foundations · M · **built 2026-11-27 (local); not yet pushed or on the demo project**

> **Status:** done and verified locally (see the developer log). Differences from the plan below:
>
> - no staging project (D-21: shared demo project instead);
> - no CAPTCHA (D-28);
> - monitoring deferred (D-24);
> - Lighthouse replaced by automated axe checks in e2e;
> - dialog/tabs/toast primitives deferred until a feature needs them.
>
> **Remaining for P1 to count as shipped:** push `v2`, see CI pass on GitHub, apply the migration to the demo project (KNOWN_ISSUES KI-102, KI-103).

|                        |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | `v2` branch scaffold (Next 16, TypeScript strict, Tailwind v4, ESLint + Prettier); folder structure (architecture §2); Supabase CLI local stack, `config.toml`, seed script; staging project; generated DB types; zod; Vitest, Playwright, pgTAP via `supabase test db`; GitHub Actions (lint, typecheck, unit, DB tests, build, e2e smoke); design tokens + base UI primitives (button, input, select, dialog, tabs, toast, avatar/badge); app shell (top nav, mobile tab bar); **auth** (sign up with email confirmation, log in, log out, password reset, protected routes); error and not-found pages; logging/monitoring hook (D-24) |
| **Depends on**         | P0; decisions D-23, D-24, D-25, D-26 (D-21 decided: shared project, `v2` schema); the `v2` schema exposed in the dashboard                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Migrations**         | `0001_extensions_and_conventions.sql` (citext, `updated_at` trigger function, helper schemas)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Security**           | No CAPTCHA (D-28); email confirmation follows the shared project's setting; security headers (CSP, frame-ancestors); no service-role key in client bundles (CI check)                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Tests / acceptance** | CI green on an empty-feature PR; `supabase db reset` + `supabase test db` pass locally and in CI; Playwright: sign up → confirm (Inbucket local mail) → log in → log out; Lighthouse accessibility ≥ 95 on the shell                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Risks**              | Over-engineering the scaffold. Keep primitives minimal and add components as features need them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

### P2: Identity and organisations · L

|                        |                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | `profiles`, `profile_private`, `actors` (handles), `person_roles`, `organizations`, `organization_members`, permission catalogue + `has_org_permission()`; onboarding (handle, name, roles, date of birth, sport); profile page shell; organisation create/edit/profile page; admin management with last-owner protection; account switcher ("acting as") |
| **Depends on**         | P1; D-01, D-02, D-11, D-16                                                                                                                                                                                                                                                                                                                                |
| **Security**           | Private fields owner-only; handles validated in DB + zod; age-based defaults if D-11 is adopted                                                                                                                                                                                                                                                           |
| **Tests / acceptance** | pgTAP permission matrix (each org role × each permission, plus anon/stranger); e2e: one person creates 2 orgs and adds a co-admin with the editor role; that editor can't manage admins                                                                                                                                                                   |
| **Risks**              | Handle squatting (reserved list, rate limit)                                                                                                                                                                                                                                                                                                              |

### P3: Teams, memberships and notifications core · M (football track)

|                        |                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | `teams` (org-owned, kind, age group), `team_memberships` (status lifecycle, multiple roles, history, unlinked spots, claims); invite, request, approve, reject, leave, remove RPCs; team page (squad, staff, former players); `notifications` table + Realtime bell (needed for invites and requests) |
| **Depends on**         | P2                                                                                                                                                                                                                                                                                                    |
| **Tests / acceptance** | Lifecycle tests per transition and actor; a leaver stays in history; a claim requires an admin; notifications delivered in real time in e2e                                                                                                                                                           |

### P4: Competitions and fixtures · M (football track)

|                        |                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | `competitions`, `competition_editions` (season label, timezone, points rules, match length), `competition_staff` (organiser, scorekeeper), `stages` (league / group / knockout), `stage_groups`, `entries` (team entry with consent, D-08); fixture generation (ported round-robin; knockout seeding + bracket); standings view (ported algorithm); competition pages |
| **Depends on**         | P3; D-07, D-08, D-20, D-03 (optional registry link)                                                                                                                                                                                                                                                                                                                   |
| **Tests / acceptance** | Round-robin and standings Vitest suites (ported); entries require acceptance from teams the organiser doesn't administer; bracket advances winners                                                                                                                                                                                                                    |

### P5: Matches, lineups, live scoring and audit · L (football track)

|                        |                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | `matches` (kind, venue timezone, status), `match_officials`, `match_participants` (lineups, formations), `match_events` (all STAT-6 types) + `match_event_history`; RPCs for start/score/edit/finalise; friendly request/accept; pickup creation (P1-priority sub-scope); live match centre with Realtime; scorekeeper console optimised for phones |
| **Depends on**         | P3, P4                                                                                                                                                                                                                                                                                                                                              |
| **Tests / acceptance** | Minutes calculation suite; permission tests (team scorekeeper edits only its own side; scorekeeper ≠ admin); every edit is in history; e2e: run a full match from lineup to full time on a mobile viewport                                                                                                                                          |
| **Risks**              | Scorekeeper UX under pressure at the pitch-side. Test with a real tournament host early.                                                                                                                                                                                                                                                            |

### P6: Verification and disputes · M (football track)

|                        |                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | Verification state machine, confirmations, disputes, `pg_cron` expiry, badges, organiser/admin dispute queue            |
| **Depends on**         | P5; D-05, D-06                                                                                                          |
| **Tests / acceptance** | State-machine tests per match kind × actor; disputed and unverified matches excluded from verified totals and standings |

### P7: Stats ledger and provenance · M (football track)

|                        |                                                                                                                                                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | `player_match_stats`, `team_match_stats`, recompute on finalise or edit; career and season views; provenance labels; historical career entries (structured, self-reported) and registry-verified claims (D-03); Player of the Match |
| **Depends on**         | P5, P6; D-17, D-18                                                                                                                                                                                                                  |
| **Tests / acceptance** | Golden-match fixture produces exact ledger rows; editing an event and recomputing changes the totals; self-reported numbers are never included in verified totals                                                                   |

### P8: Social core · L (social track, parallel with P3–P7)

|                        |                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Scope**              | `follows`; `posts` (actor-authored, kinds post/activity), `post_media` with browser-side image compression and `media`/`avatars` buckets, short video clips (≤ 60 s, D-09); likes, comments, bookmarks, shares; hashtags and mentions; feed (following + own, cursor pagination); activity cards from match results (stubbed until P6/P7); like/comment/follow/mention notifications |
| **Depends on**         | P2, P3 (notifications)                                                                                                                                                                                                                                                                                                                                                               |
| **Tests / acceptance** | Feed correctness and pagination (no duplicates or gaps); posting as an org requires permission; storage policies limit writes to your own folder; EXIF stripped                                                                                                                                                                                                                      |

### P9: Messaging · M (social track)

|                        |                                                                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | `conversations`, `conversation_members`, `messages`; Realtime delivery; typing indicator (Broadcast); unread counts; team group chats; minors' DM rules (D-11) |
| **Depends on**         | P2, P8 (blocks arrive in P10; build the hook now)                                                                                                              |
| **Tests / acceptance** | Two-browser e2e under 1 s delivery; non-members can't read or subscribe; pagination                                                                            |

### P10: Trust, safety and verified accounts · M

|                        |                                                                                                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | Reports, blocks, `platform_admins`, admin area (reports, disputes, verification requests, content hiding), verified badges (D-14), rate limits, audit of admin actions |
| **Depends on**         | P8, P9                                                                                                                                                                 |
| **Tests / acceptance** | Blocked users are invisible in feed, search and DMs; admin routes and RPCs are unreachable for non-admins                                                              |

### P11: Launch readiness · M

|                |                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**      | New Supabase project for the final version + backups (D-15); apply all V2 migrations there; data import per D-22 (prototype users invited, registry seed); performance pass (Core Web Vitals, query plans, indexes); accessibility audit (WCAG 2.2 AA target); security review (RLS matrix, storage, headers, dependency audit); privacy policy and terms (needs your input); monitoring and alerting; runbook |
| **Depends on** | P1–P10                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Acceptance** | Launch checklist signed off; restore-from-backup rehearsed on a non-production project                                                                                                                                                                                                                                                                                                                         |

**→ V2 launch:** all P0-priority requirements in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) met.

### Post-launch

- **P12 · Reels, stories and video pipeline** (D-09).
- **P13 · Leaderboards:** filters for competition, season, team, location and position.
- **P14 · Player ratings** (D-10).
- **P15 · Second sport:** proves the multi-sport design.

## 4. Rules that apply to every phase

1. **Definition of done:**
   - code reviewed by the other developer;
   - lint, typecheck, unit, DB and e2e tests green in CI;
   - RLS tests for any new table or RPC;
   - docs updated (developer log, plus the database changelog and known issues where relevant);
   - deployed to the demo environment.
2. **Migrations:**
   - forward-only, one per PR, never edited after merge;
   - destructive changes only in a dedicated PR with a backup step.
3. **No unverified claims.** The developer log records only what was actually run and observed.
4. **Small PRs**, ideally under 400 changed lines excluding generated files and tests.
5. **Feature flags** hide unfinished UI in the demo deployment.
