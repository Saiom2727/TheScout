# Developer Log

Chronological record of development work on The Scout. **Newest entries at the bottom.**

**Rules**
- Add an entry after every meaningful task, in the same PR as the work.
- Record only what was actually done and observed. Anything planned but not done goes under *Incomplete / limitations* or *Next steps*.
- "Tested" means a command was run, or a manual check performed, and its result is written here.
- Database changes also go in [DATABASE_CHANGELOG.md](DATABASE_CHANGELOG.md); new or resolved problems in [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

<details>
<summary>Entry template</summary>

```markdown
## YYYY-MM-DD: <short title>
**Phase:** <roadmap phase> · **Branch:** <branch> · **Author(s):** <names>

**Implemented / changed**
-

**Key files / modules**
-

**Decisions (and why)**
-

**Database changes**
- None / migration `<file>` (applied to: v2-local | v2-demo | final)

**Tests run and outcomes**
- `<command>`: <result>

**Incomplete / known limitations / bugs**
-

**Commits**
- `<hash>` <subject>

**Next steps**
-
```
</details>

---

## Before 2026-11-26: Prototype V1 (reconstructed)

**Phase:** Prototype · **Branch:** `main` · **Source:** git history and code reading, not first-hand.

**Implemented**
- Next.js app scaffolded with create-next-app (`d6a57d3`).
- `929a9cc` INIT: Supabase auth (email/password), onboarding with a single role (athlete/coach/academy/sponsor), role-themed profiles, edit profile, highlights, achievements, free-form stats, endorsements, coach shortlist, text feed with likes and comments, discover filters, 1:1 messaging.
- `a5546aa`: `.gitignore` update.

**Database changes**
- Core tables were created in the Supabase dashboard. **No migrations exist for them.**

**Tests run:** none recorded; no test suite exists.

**Known limitations (found later in the 27 Nov audit)**
- Messaging not real-time; `markChatAsRead` never called.
- Browser components write directly to tables.
- RLS policies unknown.

---

## 2026-11-26: Prototype sports layer, Next 16 fixes, design refresh

**Phase:** Prototype · **Branch:** `feature/tournaments` (uncommitted until 27 Nov) · **Author(s):** Claude (AI assistant), with the user

**Implemented / changed**
- Env var `NEXT_PUBLIC_SUPABASE_ANON_KEY` → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, to match the user's `.env.local`. This fixed "URL and Key are required" at start-up.
- `middleware.ts` → `proxy.ts` (Next 16 convention; exported function renamed `proxy`).
- Design system: ink/volt/paper tokens, Barlow Condensed + Geist, shared utilities, mobile bottom tab bar.
- Sports layer:
  - teams, rosters (player / coach / staff), roster claims;
  - tournaments (league / groups / knockout-by-name), team entry, round-robin generator with home balancing, single fixtures;
  - standings with form; top scorers / assists / discipline;
  - match centre with scorekeeper panel, goal events updating the score, Realtime refresh;
  - "Teams & stats" card on profiles.
- `FEATURES.md` (written 27 Nov).

**Key files**
- `supabase/migrations/20261126000000_teams_tournaments.sql`
- `app/actions/sports.ts`, `lib/sports/*`, `app/components/sports/*`
- `app/tournaments/**`, `app/teams/**`, `app/matches/**`
- `app/globals.css`, `app/layout.tsx`, `app/components/Navbar.tsx`, `NavLinks.tsx`

**Decisions**
- Roster spots don't require accounts, so hosts can register players up front. Claims are approved by the team admin.
- Score is stored on the match and maintained by a trigger from goal events, plus manual +/- for unknown scorers.
- Everything is publicly readable, so results can be shared.

**Database changes**
- Migration `20261126000000_teams_tournaments.sql` written. Applied to the live prototype project by the user (confirmed present on 27 Nov; exact time unknown).

**Tests run and outcomes**
- `npx tsc --noEmit`: pass.
- `npx next build`: pass (21 routes).
- `npx eslint` on the new files: clean. The whole repo has 31–32 problems, all in pre-existing files.
- Migration applied twice to a throwaway `postgres:15-alpine` container with Supabase stubs: pass (idempotent).
- SQL behaviour test (same container):
  - goal + own goal → 2–0; deleting the own goal → 1–0;
  - wrong-team player rejected;
  - a stranger's updates, inserts and deletes are blocked or affect 0 rows;
  - claim → duplicate claim rejected; self-approval rejected; host approval links the profile;
  - anon can read; anon can't write.

  All as expected.
- Ad-hoc Node script for `roundRobin` (2–6 teams) and `computeStandings`: correct pairings; home games balanced after the fix; correct table order.
- `curl` smoke test on a temporary dev server: public pages 200, protected pages 307 to login, unknown slugs 404.
- Headless Chrome screenshots of `/tournaments` at desktop and mobile widths: layout correct; one overflow fixed.

**Incomplete / limitations**
- No committed tests.
- Only the host can score.
- No bracket view.
- `adjustScore` race condition.
- Kick-off times converted with the browser's *current* UTC offset (wrong across DST changes).
- Host can add teams without consent.

**Commits**
- None that day. The work was committed on 27 Nov as `921b59e`.

---

## 2026-11-27: Prototype audit and first V2 plan

**Phase:** V2 planning (Phase A–D of the audit brief) · **Branch:** `feature/tournaments` · **Author(s):** Claude (AI assistant)

**Implemented / changed**
- `FEATURES.md`: feature inventory. Corrected: messages are **not** marked read (`markChatAsRead` is never called).
- `docs/v2/`: PRODUCT_REQUIREMENTS, CURRENT_STATE_AUDIT (with gap table), TECHNICAL_ARCHITECTURE (rev 1), IMPLEMENTATION_ROADMAP (rev 1), OPEN_DECISIONS (rev 1).

**Findings worth remembering**
- `feature/tournaments` had **no commits**; all sports work was only in the working tree.
- The sports migration **is applied** to the live project.
- Unowned "registry" tables exist in the database with no code in the repository.
- `profiles` is fully readable by anonymous visitors.

**Tests run**
- `tsc`: pass.
- `next build`: pass.
- `eslint .`: 32 problems, all pre-existing (26 `no-explicit-any`).
- Live REST probes with the publishable key: table existence, columns, row counts.

**Commits**
- Included in `921b59e` (below).

---

## 2026-11-27: V2 Phase 0 (prototype backup, live DB assessment, clean-rebuild plan)

**Phase:** V2 P0 (Backup & assessment) · **Branch:** `feature/tournaments` · **Author(s):** Claude (AI assistant)

**Context**
- The team decided the existing app is a prototype and V2 will be a **clean rebuild** on a dedicated branch.
- No V2 implementation until the revised architecture and roadmap are approved.

**Implemented / changed**
- **Backup:**
  - Committed the full prototype working tree, including the previously uncommitted sports work, as `921b59e`, and created the annotated tag `prototype-v1`.
  - Created a git bundle `/home/omg/TheScout-backups/2026-11-27-prototype-v1.bundle`. `git bundle verify` reports "The bundle records a complete history".
  - Exported every anonymously readable table to JSON: `/home/omg/TheScout-backups/2026-11-27-db-anon-export/` (21 files, 66 rows total; counts in `_counts.txt`). The folder is outside the repo, with directory mode 700.
- **Assessment:**
  - Added `docs/v2/LIVE_DATABASE_ASSESSMENT.md`.
  - New finding: **email confirmation is off** (`mailer_autoconfirm: true`).
- **Plan, revision 2:**
  - `IMPLEMENTATION_ROADMAP.md` rewritten: reuse / redesign / discard tables, branch and environment strategy, phases P0–P15.
  - `TECHNICAL_ARCHITECTURE.md` rewritten as a clean design.
  - `OPEN_DECISIONS.md` revised (new D-21…D-28; D-04 and the old D-17 superseded).
  - Context notes added to `CURRENT_STATE_AUDIT.md`; PLAT-6…9 added to `PRODUCT_REQUIREMENTS.md`.
- **Developer documentation created:** this log, `DATABASE_CHANGELOG.md`, `KNOWN_ISSUES.md`.

**Decisions (proposed; awaiting approval)**
- V2 on branch `v2`, in new Supabase projects (D-21); the prototype project frozen.
- The prototype is kept checked out via `git worktree` for reference.

**Database changes**
- **None.** All database access was read-only (anon REST and `/auth/v1/settings`).

**Tests run and outcomes**
- `git bundle verify`: complete history.
- Secret scan before committing: the publishable key prefix, `sb_secret` and `service_role` patterns were not found in any file to be committed; `.env.local` is git-ignored.
- `git ls-remote origin`: **hung** (SSH probably waiting for a key passphrase or host-key confirmation). Stopped. **Nothing was pushed.**

**Incomplete / limitations**
- **Not pushed to GitHub.** The only copies are this machine and the bundle on the same disk.
- **No full database dump yet.** It needs the DB password; commands are in LIVE_DATABASE_ASSESSMENT.md §4.
- RLS policies of dashboard-created tables are still unknown.
- AGENTS.md and CLAUDE.md deletions (made before this session) are included in the snapshot commit; their content is still in history at `a5546aa`.

**Commits**
- `921b59e` Prototype snapshot: teams, tournaments, matches and live scoring (tag `prototype-v1`)
- Docs commit, "docs: V2 clean-rebuild plan, live DB assessment and developer docs". Its hash is recorded in the next entry.

**Next steps**
1. **You:**
   - push `feature/tournaments` and tag `prototype-v1`: `git push origin feature/tournaments --follow-tags`;
   - take the full `pg_dump`;
   - optionally enable email confirmation on the prototype.
2. **You + your brother:** answer the "before P1" decisions (D-03, D-19, D-21, D-23–D-26, D-28) and approve the architecture and roadmap.
3. **After approval:** create the `v2` branch and start P1 (Foundations).

---

## 2026-11-27: Decisions D-21 and D-28 (shared Supabase project, no bot protection)

**Phase:** V2 P0 (planning) · **Branch:** `feature/tournaments` · **Author(s):** Claude (AI assistant), decisions by the user

**Context**
- Previous entry's docs commit: `4dd1eec`.
- The user clarified that V2 is, for now, a prototype for discussion with teammates and friends; the final version comes later.

**Decisions (and why)**
- **D-28:** no bot protection or CAPTCHA for now. The audience is known people; revisit before any public launch.
- **D-21:** keep the existing Supabase project instead of creating new ones; a new project will be made for the final version.
  - **How:** all V2 objects live in a separate Postgres schema `v2` (plus `v2-*` storage buckets), created only by migrations.
  - **Why a separate schema:** the prototype already uses `public.profiles`, `teams`, `matches`, `posts`, `messages`. Sharing `public` would collide with V2's tables and break the prototype.
  - `auth.users` is shared, so existing accounts work in both apps.
- **D-15** (paid plan) deferred until the final-version project.
- **KI-004** (email confirmation off) downgraded to "accepted for demo".

**Implemented / changed**
- Docs only:
  - `OPEN_DECISIONS.md` (D-21, D-28 decided; D-15 deferred);
  - `TECHNICAL_ARCHITECTURE.md` (§1, §4 schemas, §6 auth, §10 environments);
  - `IMPLEMENTATION_ROADMAP.md` (§1.3, §2, P1, P11, phase rules);
  - `LIVE_DATABASE_ASSESSMENT.md` (§1, §3, §5);
  - `PRODUCT_REQUIREMENTS.md` (PLAT-6);
  - `DATABASE_CHANGELOG.md` (environments);
  - `KNOWN_ISSUES.md` (KI-004);
  - this log's entry template.

**Database changes**
- None.

**Tests run**
- None; documentation-only change.

**Incomplete / limitations**
- The `v2` schema still has to be added under Supabase → Project Settings → Data API → Exposed schemas before V2 can read it through the API. It's a dashboard step for the user, and the schema doesn't exist yet: P1's first migration creates it.
- Still pending from the previous entry:
  - push to GitHub (KI-002);
  - full DB dump (KI-003);
  - decisions D-03, D-19, D-23–D-26;
  - approval of the architecture and roadmap.

**Commits**
- "docs: record D-21 (shared project, v2 schema) and D-28 (no bot protection)". Hash in the next entry.

**Next steps**
- Same as the previous entry, minus D-21 and D-28.
