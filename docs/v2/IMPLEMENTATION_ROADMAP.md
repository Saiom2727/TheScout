# The Scout V2: Implementation Roadmap

**Status:** Proposal, awaiting approval. No V2 implementation has started. **Date:** 27 Nov 2026

Each phase is small enough to review, test and ship on its own. Phases end with a deployable app; nothing is left half-migrated.

**Relative size:** S ≈ a few days · M ≈ 1–2 weeks · L ≈ 2–4 weeks, for one developer. These are rough guides, not commitments.

## Sequence at a glance

```text
Phase 0  Stabilise & baseline ─────────────┐
Phase 1  Identity, organisations, perms ───┤
                                           ├── Football track ───────────────┐   Social track ──────────────────┐
                                           │   2 Team membership v2          │   6 Social core (follows, media,  │
                                           │   3 Matches v2 (kinds, lineups, │     org posts, feed v2)           │
                                           │     officials, audit)           │   7 Messaging v2 (realtime)       │
                                           │   4 Verification & disputes     │   8 Trust & safety + verified     │
                                           │   5 Stats ledger & provenance   │                                   │
                                           └─────────────────────────────────┴───────────────────────────────────┘
                                                        ── V2 launch (P0 complete) ──
Phase 9  Reels, stories, video pipeline · Phase 10 Leaderboards · Phase 11 Ratings
```

After Phase 1, the **football track** and the **social track** touch mostly different tables, so two people can work in parallel. The touch points are notifications (Phase 2 creates the table, Phase 6 extends it) and activity posts (Phase 6 consumes match results from Phase 4/5).

---

## Phase 0: Stabilise and baseline · S–M

**Goal:** a reproducible, tested foundation. **Nothing in V2 starts until this is done.**

| | |
|---|---|
| **Scope** | 1. Commit the sports work on `feature/tournaments`, push it, open a PR and merge it to `main` (fast-forward; `main` hasn't moved). 2. Restore `AGENTS.md`/`CLAUDE.md` or consciously drop them. 3. Agree the fate of the verification tables with your brother (D-03). 4. **Baseline the live schema and policies** into a migration (`supabase db pull` or `pg_dump --schema-only`; needs the DB password from the dashboard). 5. Set up the local Supabase stack, Vitest, generated types and a CI workflow. 6. Fix verified bugs: dynamic Tailwind class, user emails in logs, `adjustScore` race. 7. Review the exported core-table policies and fix gaps (audit S1, S3). |
| **Depends on** | Your brother's input on the verification tables and access to the DB password. |
| **Files** | `.github/workflows/ci.yml`, `supabase/config.toml`, `supabase/migrations/<ts>_baseline.sql`, `lib/db/types.ts` (generated), `vitest.config.ts`, `tests/sports/*.test.ts`, `app/profile/[id]/page.tsx`, `app/login/actions.ts`, `app/actions/sports.ts` |
| **Migrations** | Baseline (no-op on prod; captures existing state). Any policy fixes found in step 7, **additive only**. |
| **Security** | First time core policies are visible. Expect to find and fix issues. |
| **Tests / acceptance** | CI is green on a PR. `supabase db reset` locally reproduces production's schema. Vitest covers standings and round-robin (porting the ad-hoc checks already run). RLS tests cover the sports layer, ported from the Docker checks already run. Core-table policy review is written up. |
| **Risks** | The baseline dump may include your brother's in-progress tables; agree ownership first. The dashboard may hold settings (auth, email templates) that need documenting. |

## Phase 1: Identity, organisations and permissions · L

**Requirements:** ACC-1..8, PLAT-4

| | |
|---|---|
| **Scope** | `actors` (handles, avatars), `person_roles`, `organizations`, `organization_members` + permission map + `has_org_permission()`, `profile_private`. Teams are linked to organisations (backfill one per team). Existing academy/sponsor profiles are migrated per D-04. UI: handle picker, avatar upload, multi-role onboarding, an "Organisations" switcher, org profile page, org admin management. `can_manage_team()` is rewritten on top of org permissions. |
| **Depends on** | Phase 0; decisions D-01, D-02, D-04, D-16 |
| **Files** | `supabase/migrations/*_identity_orgs.sql`, `app/onboarding/page.tsx`, `app/edit-profile/*`, `app/profile/[id]/page.tsx`, new `app/orgs/[handle]/*`, `app/components/Navbar.tsx` (account switcher), `lib/db/*`, `app/actions/orgs.ts` |
| **Migrations** | Additive: new tables and columns, then backfill (an actor per profile, an org per team, owner = `created_by`). `profiles.role_type` is **kept** and read-only until Phase 8. |
| **Security** | New permission helpers are central to everything that follows, so test them heavily. Last-owner protection. `contact_email` moves out of public `profiles`. |
| **Tests / acceptance** | RLS matrix tests for each org role × each permission. A person can be player + coach; can own 2 orgs; an org can have 3 admins with different roles; an editor can't manage the roster; anonymous visitors can't read private fields. Existing team admins can still manage their teams after the backfill. |
| **Risks** | Handle collisions during backfill (need a deterministic suffix strategy). Getting the org/team split wrong is expensive later, so confirm D-01 first. |

## Phase 2: Team membership v2 + notifications foundation · M

**Requirements:** TEAM-1..9, SOC-7 (base)

| | |
|---|---|
| **Scope** | `team_memberships` status and history columns; RPCs for invite, accept/decline, request, approve/reject, leave; `teams.kind`. `notifications` table + Realtime subscription + navbar bell. Claims get notifications and a rate limit. Team page shows current vs former players. |
| **Depends on** | Phase 1 |
| **Files** | `supabase/migrations/*_memberships.sql`, `app/teams/[slug]/**`, `app/actions/sports.ts` (split into `teams.ts`), new `app/notifications/*`, `app/components/NotificationBell.tsx` |
| **Migrations** | Additive columns; backfill `status = active/left` from `active`; replace the unique index with a partial one. |
| **Security** | Only the invitee can accept an invite. Only admins with `team.manage_roster` can approve. Nobody can self-approve a join request. |
| **Tests / acceptance** | Each transition has an allowed-actor test and a forbidden-actor test. A player who leaves keeps their historical goals on their profile. A notification arrives in real time for an invite. |
| **Risks** | The existing `removeMember` soft-delete must map cleanly to `status='removed'`. |

## Phase 3: Matches v2 (kinds, officials, lineups, events, audit) · L

**Requirements:** FOOT-2..8, FOOT-10, VER-1, VER-5, VER-7..10, STAT-6, PLAT-1 (design)

| | |
|---|---|
| **Scope** | `matches.kind`, `acceptance_status`, formations; the `sports` reference table (football only). `tournament_staff` (co-organisers, scorekeepers) and `match_officials`; `can_score_match()`. `match_participants` with a lineup builder UI (starters, bench, formation, shirt numbers). New event types (subs, saves, penalty saved), editable events, and the `match_event_history` audit trigger. Create-a-friendly flow (request → opponent accepts). Pickup creation with throwaway sides (can ship as P1 within this phase). Atomic score RPC. |
| **Depends on** | Phase 2 |
| **Files** | `supabase/migrations/*_matches_v2.sql`, `app/matches/[id]/*` (controls split into lineup / events / officials), new `app/matches/new/*`, `app/tournaments/[slug]/manage/*`, `lib/sports/types.ts`, `lib/sports/minutes.ts` (new) |
| **Migrations** | Additive. Existing matches backfilled to `kind='tournament'`; existing events keep `member_id`, with `participant_id` nullable for legacy rows. |
| **Security** | Scorekeepers can't edit rosters (VER-9). In friendlies, each side's scorekeeper edits only its own side's events. The audit table is insert-only. |
| **Tests / acceptance** | Minutes calculation unit tests (starter, sub, red card, no lineup). RLS: a stranger can't score; a team scorekeeper can't score the opponent's events; a tournament scorekeeper can't edit the tournament. Every event edit appears in history with the actor. Tournament flows from today keep working (regression E2E). |
| **Risks** | The scope is large; split into 3a (officials + audit), 3b (lineups + minutes) and 3c (friendlies + pickup) if needed. The lineup UI on mobile needs design time. |

## Phase 4: Verification and disputes · M

**Requirements:** VER-2..4, VER-6

| | |
|---|---|
| **Scope** | `verification_status`, `match_confirmations`, RPCs (`submit_result`, `confirm_result`, `dispute_result`, `resolve_dispute`), a `pg_cron` expiry job, badges in UI (Verified / Unverified / Disputed), a dispute queue for organisers and platform admins. |
| **Depends on** | Phase 3; D-05, D-06 |
| **Files** | `supabase/migrations/*_verification.sql`, `app/matches/[id]/*`, `app/components/sports/MatchCard.tsx` (badges), new `app/admin/disputes/*` |
| **Migrations** | Additive. Existing finished tournament matches are backfilled to `verified`. |
| **Security** | Only the *other* side can confirm a friendly. The submitter can't confirm their own result. Disputes require a reason. Resolution is audited. |
| **Tests / acceptance** | State-machine tests for each kind × each actor. Expired submissions become `unverified`. Disputed results are excluded from verified stats and standings. |
| **Risks** | Social friction (teams never confirming). The D-06 timeout policy matters. |

## Phase 5: Stats ledger and provenance · M

**Requirements:** STAT-1..8, FOOT-9

| | |
|---|---|
| **Scope** | `player_match_stats` and `team_match_stats` ledgers; `finalize_match` recompute function; provenance labels. The profile "Career" section shows verified / unverified / external / self-reported separately. Your brother's `player_claims` / `verification_records` are integrated as `external_verified` per D-03. Player of the Match (P1). Tournament stats pages read from the ledger. |
| **Depends on** | Phases 3–4; D-03, D-18 |
| **Files** | `supabase/migrations/*_stat_ledger.sql`, `lib/sports/standings.ts` (ledger-backed variant), `app/tournaments/[slug]/stats/*`, `app/components/sports/ProfileTeams.tsx` → `ProfileCareer.tsx`, `app/profile/[id]/page.tsx` |
| **Migrations** | New tables + one-off backfill from existing events. |
| **Security** | Ledger tables are writable only by the recompute function (no direct writes); readable publicly except for minors' detailed stats if D-11 says so. |
| **Tests / acceptance** | A golden-file test: a scripted match (lineups, subs, goals, own goal, red card, GK change) produces exact expected ledger rows. Editing an event and recomputing changes the stats. A clean sheet is credited only to keepers on the pitch for the whole shutout. Self-reported numbers never appear in verified totals. |
| **Risks** | Stat definitions need sign-off (D-18). Recompute performance on large tournaments, mitigated by per-match recompute. |

## Phase 6: Social core · L

**Requirements:** SOC-1, SOC-4, SOC-5, SOC-6, SOC-7 (extend), SOC-10, SOC-11

| | |
|---|---|
| **Scope** | `follows`; posts authored by actors (person or org, with "post as" picker); `post_media` + `media`/`avatars` buckets + browser-side image compression; bookmarks; shares; hashtag and mention parsing + hashtag pages; feed v2 (following + own, cursor pagination, activity cards for results and fixtures); like/comment/follow/mention notifications. The old feed components are migrated to server actions. |
| **Depends on** | Phase 1 (actors), Phase 2 (notifications). Activity cards need Phase 4 (can ship with a stub first). |
| **Files** | `supabase/migrations/*_social_core.sql`, `app/page.tsx`, `app/components/PostCard.tsx`, `PostForm.tsx` (rewritten as server-action forms), new `app/p/[id]/*`, `app/tags/[tag]/*`, `app/actions/social.ts`, `lib/social/*` |
| **Migrations** | Additive; backfill `author_actor_id`. Posts keep `user_id`. |
| **Security** | Posting as an org requires `content.post_as_org`. Storage writes are limited to your own actor folder. Server-side MIME/size checks; EXIF stripping. Mentions only notify, never grant access. |
| **Tests / acceptance** | The feed shows only followed and own posts, paginates without duplicates, and hides blocked authors. An org editor can post as the org; a team scorekeeper can't. A finalised match appears as a result card for followers of either team. |
| **Risks** | Media cost and abuse. Feed query performance needs the right indexes (`follows(follower)`, `posts(author_actor_id, created_at)`). |

## Phase 7: Messaging v2 · M

**Requirements:** SOC-8

| | |
|---|---|
| **Scope** | `conversations` + `conversation_members`; migrate existing 1:1 messages; Realtime message delivery; typing indicators (Broadcast); unread counts via `last_read_at`; team group chats synced from active memberships; message pagination. |
| **Depends on** | Phase 1; Phase 8 block rules (can ship together) |
| **Files** | `supabase/migrations/*_messaging_v2.sql`, `app/inbox/**` (rewrite), `app/components/Navbar.tsx` (unread badge) |
| **Migrations** | Additive + backfill conversations from sender/receiver pairs. `receiver_id` and `is_read` are kept until verified, then dropped in a later cleanup. |
| **Security** | Members-only RLS on messages and Realtime. Blocks enforced. Minors' DM rules (D-11). |
| **Tests / acceptance** | Two browsers receive messages in under 1 s without refresh. A non-member can't read or subscribe. All historical messages are present after migration. |
| **Risks** | Realtime connection limits on the Supabase plan; check the quota before launch. |

## Phase 8: Trust, safety and verified accounts · M

**Requirements:** PLAT-2, PLAT-3, SOC-9

| | |
|---|---|
| **Scope** | Reports and blocks; `platform_admins` + admin area (reports queue, hide content, resolve disputes, verification requests); verified badges; age handling per D-11; rate limits on posting, messaging, claims and sign-up; drop legacy `profiles.role_type`, `team_name`, `achievements` (after confirming they're unused). |
| **Depends on** | Phases 1, 6, 7 |
| **Files** | `supabase/migrations/*_safety.sql`, new `app/admin/**`, report/block menus in `PostCard`, profile and inbox |
| **Migrations** | Additive, plus the **first destructive cleanup**: dropping legacy columns. Only after a backup and a release in which nothing reads them. |
| **Security** | Admin role can't be self-granted (seeded by migration only). All admin actions audited. |
| **Tests / acceptance** | A blocked user disappears from feed, search and DMs. An admin can hide a post; a non-admin can't reach admin routes or RPCs. |
| **Risks** | Policy and legal questions (D-11) may delay launch if left late, so start the decision early. |

**→ V2 launch:** all P0 requirements met after Phases 0–8.

## Phase 9: Reels, stories and video pipeline · M–L (P1)

- **Scope:** `kind = reel/story`, `expires_at`, a vertical reel viewer, a stories tray, a `pg_cron` cleanup, and a video transcoding provider if D-09 chooses one.
- **Risks:** cost and the provider decision.

## Phase 10: Leaderboards · M (P1)

- **Scope:** leaderboard views over the ledger with competition, season, team, location and position filters; minimum-minutes thresholds; verified-only default.
- **Depends on:** Phase 5.
- **Acceptance:** filters combine correctly, and thresholds are visible to users.

## Phase 11: Player ratings · M (P2)

- **Scope:** a published, position-aware formula (D-10); a provisional label; a methodology page; hidden below the data threshold and for minors by default.
- **Acceptance:** a rating is reproducible from the published formula; no rating shows below the threshold.

---

## Cross-cutting rules for every phase

1. **Migrations are additive.** Destructive changes (drops, renames) happen only in a later cleanup release, after a backup, once no code reads the old column.
2. **Every migration ships with RLS tests** for the tables it touches.
3. **Each PR is deployable.** Use feature flags (an env var or `app_settings` row) to hide unfinished UI.
4. **Each phase has a short changelog**, and `FEATURES.md` is updated.
5. **No schema changes in the Supabase dashboard** after Phase 0.
