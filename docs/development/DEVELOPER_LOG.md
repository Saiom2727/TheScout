# Developer Log

Chronological record of development work on The Scout. **Newest entries at the bottom.**

**Rules**

- Add an entry after every meaningful task, in the same PR as the work.
- Record only what was actually done and observed. Anything planned but not done goes under _Incomplete / limitations_ or _Next steps_.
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

**Phase:** Prototype · **Branch:** `feature/tournaments` (uncommitted until 27 Nov)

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
- Kick-off times converted with the browser's _current_ UTC offset (wrong across DST changes).
- Host can add teams without consent.

**Commits**

- None that day. The work was committed on 27 Nov as `921b59e`.

---

## 2026-11-27: Prototype audit and first V2 plan

**Phase:** V2 planning (Phase A–D of the audit brief) · **Branch:** `feature/tournaments`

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

**Phase:** V2 P0 (Backup & assessment) · **Branch:** `feature/tournaments`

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

**Phase:** V2 P0 (planning) · **Branch:** `feature/tournaments`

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

---

## 2026-11-27: V2 P1 Foundations (scaffold, tooling, auth, design system)

**Phase:** V2 P1 · **Branch:** `v2` (new, from `21a223e`)

**Context**

- Previous entry's docs commit: `21a223e`.
- The user said "let's build v2". I took that as approval of the revised architecture and roadmap, and as acceptance of the recommended P1 decisions (D-19, D-23, D-25, D-26; D-24 deferred). D-03 is still open; it doesn't block P1.
- Disk: initially 1.4 GB free (unrelated Docker images). The user freed space (22 GB free after) before the local Supabase stack was pulled. I deleted only my own regenerable `.next` build cache (861 MB).

**Implemented / changed**

- **Branch setup:**
  - created `v2`;
  - removed the prototype app code (kept at tag `prototype-v1`; checked out at `../TheScout-prototype` via `git worktree`);
  - moved prototype `FEATURES.md`, `README.md` and its SQL to `docs/prototype/`.
- **Tooling:**
  - `src/` layout (Next 16, `src/proxy.ts`); TypeScript strict + `noUncheckedIndexedAccess`;
  - ESLint (no `any`, no cross-feature deep imports, Prettier-compatible), Prettier;
  - Vitest, Playwright (system Chrome locally), `@axe-core/playwright`;
  - Supabase CLI 3.4 (`config.jsonc`), zod 4, `tailwind-merge`;
  - npm scripts (`check`, `test:db`, `test:e2e`, `db:*`).
- **Security dependency fix:** `npm audit` reported a critical advisory in `next@16.2.9` plus high ones in `sharp`/`postcss`. Upgraded `next` and `eslint-config-next` to `16.4.6`, then ran `npm audit fix` → 0 vulnerabilities.
- **Database:** migration `20261127120000_v2_foundations.sql` (schemas `v2`/`private`/`audit`, `citext`, default privileges, `private.set_updated_at()`, `v2.health()`); pgTAP tests; generated types.
- **Core library:**
  - zod-validated env (`env-schema.ts` / `env.ts`);
  - typed Supabase clients for server, browser and proxy, all pinned to schema `v2`;
  - the proxy forwards the library's no-store headers on auth-cookie responses (the prototype didn't);
  - `getViewer` / `requireViewer` (uses `getUser()`);
  - `ActionResult` type; `safeNextPath` (open-redirect guard); `reportError` (no personal data).
- **Design system:**
  - tokens ported from the prototype (ink/volt/paper, Barlow Condensed + Geist);
  - primitives: Button/ButtonLink (incl. `outlineLight` for dark backgrounds), Field (accessible hint and error), SubmitButton, FormAlert, Card, Logo, TeamBadge with contrast-checked monogram colours.
- **App shell:** sticky header, desktop nav, mobile bottom tab bar.
- **Auth:**
  - sign up, log in, log out, forgot and reset password, `/auth/confirm` (PKCE `code` and `token_hash`);
  - protected `/account`;
  - errors mapped to safe messages; password reset answers the same whether or not the account exists.
- **Other pages:** landing page, 404, error boundary, global error, `/api/health`.
- **CI:** `.github/workflows/ci.yml` (quality job; database + e2e job with generated-types drift check; client-bundle secret check). PR template, `CONTRIBUTING.md`, new `README.md`.

**Key files**

- `src/lib/{env-schema,env,result,redirect,errors}.ts`, `src/lib/supabase/{server,client,proxy}.ts`, `src/lib/auth/viewer.ts`, `src/proxy.ts`
- `src/features/auth/{actions,schemas,errors,components,heading}.tsx?`, `src/features/shell/{header,nav}.tsx`
- `src/ui/*`, `src/app/**`
- `supabase/config.jsonc`, `supabase/migrations/20261127120000_v2_foundations.sql`, `supabase/tests/database/00_foundations.test.sql`
- `tests/e2e/{auth,a11y,mobile}.spec.ts`, `playwright.config.ts`, `vitest.config.mts`

**Decisions (and why)**

- **Local Supabase config** (local stack only; hosted projects keep their own settings):
  - minimum password length 8;
  - redirect allow-list includes port 3100 for e2e;
  - email rate limit raised to 100/h so the reset test can run repeatedly.
- **E2E runs a production build** in `.next-e2e` (via `NEXT_DIST_DIR`) against the local stack, never the shared project, so it doesn't clobber `.next` or create users in the demo project.
- **`tailwind-merge` in `cx()`:** screenshots showed overridden classes silently losing (invisible hero button; header link not hidden on mobile). Merging makes the last class win; covered by unit tests.
- **Contrast tokens:** axe found 8 contrast failures.
  - `--color-live` changed `#e5322d` → `#b42318`;
  - muted text standardised on `text-ink/65`.

  Ratios were computed before choosing (ink/65 ≈ 5.9:1 on paper).

**Database changes**

- `20261127120000_v2_foundations.sql`: applied to **v2-local only**. See DATABASE_CHANGELOG.

**Tests run and outcomes** (all on this machine, 27 Nov)

- **`supabase test db` (pgTAP):**
  - first run: 11/12 passed. Real bug: API roles could execute `private.set_updated_at()`, because a per-schema default-privilege revoke can't override the global default.
  - Fixed with an explicit revoke and added a guard test; then 13/13 passed.
  - Negative check: re-granting EXECUTE in a rolled-back transaction makes the guard query flag `private.set_updated_at()`.
- **`npm test` (Vitest):** 38/38 passed (env parsing, open-redirect guard, contrast/initials, auth schemas, `cx` merge).
- **`npx playwright test`:**
  - first run: 7/11 passed. Failures were test-selector issues: Next's route announcer also has `role=alert`, a label substring matched two fields, and the mobile nav count was wrong. Fixed the tests, not the app; then 11/11.
  - After adding axe: 4 contrast failures → fixed tokens → **18/18 passed**.
  - Coverage: sign up, duplicate sign-up, validation, protected redirect + return, open-redirect attempt, password reset via a real email in local Mailpit, no account enumeration, health, 404, security headers, mobile tab bar, axe on 7 page states.
- **After upgrading to Next 16.4.6:** `npm run check` (lint, typecheck, format, unit, build) passed; `test:db` 13/13; e2e 11/11 (before axe), then 18/18 after.
- **Visual check:** headless-Chrome screenshots of home (desktop + mobile), sign-up with errors (mobile) and account (desktop). Found 3 layout bugs (above), fixed, re-screenshotted.
- **CI secret check run locally** against `.next/static`: no matches.

**Incomplete / known limitations**

- Not pushed; CI never run on GitHub (KI-102).
- Migration not applied to the shared demo project, and `v2` isn't exposed there (KI-103).
- Auth URL configuration for deployments not set (KI-105).
- Reset links only work in the same browser (KI-104).
- CSP partial (KI-100); no monitoring (KI-101).
- Not deployed to Vercel (needs the user's account).

**Commits** (branch `v2`)

- `e7ce74d` chore(v2): start clean V2 branch; move prototype references to docs/prototype
- …plus the P1 commits that follow this entry (tooling; database; app; CI and docs). Hashes recorded in the next entry.

**Next steps**

1. **You:**
   - `git push origin feature/tournaments v2 --follow-tags`;
   - in the Supabase dashboard, add `v2` to Data API → Exposed schemas and set the Auth Site URL and redirect URLs;
   - then `npx supabase link` + `npx supabase db push` (or I can, with the DB password).
2. Optionally deploy `v2` to Vercel for teammates and friends.
3. **P2: Identity & organisations.** Needs D-01, D-02, D-11, D-16 (recommendations are in OPEN_DECISIONS).

---

## 2026-11-27: V2 foundations applied to the shared demo project

**Phase:** V2 P1 (rollout) · **Branch:** `v2` · **Author(s):** the user (dashboard steps)

**Context**

- P1 commits from the previous entry: `20bba57` (tooling), `7aa6189` (db), `26d2313` (app), `3b7be61` (CI and docs).

**What happened**

1. **`supabase db push` failed** with "Connection timed out" to the session pooler.
   - A TCP check from the dev machine showed outbound 5432 and 6543 blocked to Supabase _and_ to a neutral test host; 443 is reachable.
   - So the network blocks Postgres ports; credentials were not the problem (KI-109).
2. **Applied through the SQL Editor (HTTPS) instead.**
   - Built a paste-in script: the migration file inside a transaction, plus a `supabase_migrations.schema_migrations` row, using the same columns the local CLI created (`version`, `statements`, `name`).
   - Tested it twice on a throwaway Postgres 15 container first: it applies and re-applies harmlessly.
   - The user ran it in the SQL Editor; result `{"ok": true, "schema": "v2", "migration": "20261127120000"}`.
3. **The user exposed `v2`** under Data API → Exposed schemas.

**Tests run and outcomes**

- **REST over HTTPS with the publishable key:**
  - `rpc/health` on profile `v2` → ok;
  - profile `private` → PGRST106 "Invalid schema" (correctly not exposed);
  - prototype `profiles` → 200 (prototype unaffected).
- **V2 app (`next dev` on port 3200, using `.env.local` → shared project):**
  - `/api/health` → `{"app":"ok","db":"ok",…}`;
  - `/` → 200; `/sign-up` → 200.
  - Server stopped afterwards.

**Database changes**

- `20261127120000_v2_foundations.sql` → v2-demo ✓ (see DATABASE_CHANGELOG).

**Incomplete / limitations**

- **KI-110:** the DB password was pasted into chat; the user still needs to reset it.
- **KI-105:** Auth Site URL / redirect URLs not yet confirmed as configured.
- **Not tested:** sign-up and password reset on the shared project. That would create real users, and the project has email confirmation off (KI-004).
- **KI-109:** `db push` remains impossible from this network.

**Commits**

- "docs: record v2 foundations rollout to the shared demo project" (this entry).

**Next steps**

- Reset the DB password.
- Set the Auth URL configuration.
- Push the branches (KI-002).
- Decide D-01, D-02, D-11, D-16, then start P2.

---

## 2026-11-27: V2 "prototype parity" build (P2–P9 basics, text-only)

**Phase:** V2 parity milestone (user asked to match the prototype first, no photos/video) · **Branch:** `v2`
**Decisions:** D-01, D-02, D-11, D-16 taken as recommended. Minimum age 13; under-18s only get new DMs from people they follow.

**Implemented**

- **Database** (4 migrations, local only):
  - actors/handles, profiles (+ private DOB), multi-role, organisations with role→permission admins, follows;
  - teams owned by orgs, roster spots with history and claims;
  - competitions/editions/staff (organiser, scorekeeper)/entries; matches and events with a score trigger and audit history;
  - posts, likes, comments, feed RPC with auto result posts; direct messages.
- **App:**
  - onboarding, profile page/edit, org create/page/manage;
  - teams list/create/page/manage + claims;
  - tournaments hub/create/matches/table/stats/teams/manage (round-robin generator with Euler home/away balancing, venue timezones);
  - match centre with scorekeeper panel and live refresh;
  - feed/composer/post page; Discover; messages; nav with unread badge.
- **Fixes found by tests:**
  - ambiguous PostgREST embeds (profiles↔actors via follows); fixed with explicit FK hints;
  - React form reset wiping input after errors (new `ActionForm`);
  - "unread" default; chat list markup (a11y);
  - prototype's round-robin bug (unbalanced home games, odd team counts).

**Tests (run 27 Nov)**

- pgTAP: 89/89.
- Vitest: 61/61.
- Playwright: 26/27. The live-DM test failed, then I wrote a fix (`setAuth` before subscribing). It's **untested**, and the test is marked `fixme`.
- lint, typecheck and build clean after the final change.

**Not done / next:** see KNOWN_ISSUES KI-111…KI-118.

**Commit:** "feat(v2): prototype-parity build" (this entry).

---

## 2026-12-03: Plan review and final build plan

**Phase:** planning · **Branch:** `v2`

- **Reviewed** the two blueprint PDFs. `The-Scout-Build-Blueprint.pdf` (v1.0) becomes the spec of record.
- **Wrote** `docs/v2/FINAL_PLAN.md`:
  - mapping of the spec to the existing code (keep equivalents);
  - decisions FP-1…FP-5 (India launch 18+, `social` flag, pilot on the shared project, custom SMTP, scorekeeper speed);
  - phases 0–3, then P1, then Stage 2.
- **Marked** IMPLEMENTATION_ROADMAP as superseded for scheduling.
- **No code or database changes. No tests run** (docs only).

---

## 2026-12-03: Phase 0 (pilot-ready)

**Phase:** FINAL_PLAN Phase 0 · **Branch:** `v2`

**Done**

- Confirmed migrations 0002–0005 are on the shared project: anon REST read of `v2.teams` returns a row.
- **Migration 0006:** configurable minimum sign-up age, default 18 (FP-1). The onboarding form reads it.
- **Feature flag** `NEXT_PUBLIC_FEATURE_SOCIAL` (default off, `src/lib/flags.ts`). Off hides:
  - Feed and Composer; Home becomes a dashboard of your tournaments, your teams and live matches;
  - Messages (nav plus `/messages*` routes return 404);
  - post pages, Follow/Message buttons, posts sections on profiles and orgs.

**Tests**

- pgTAP: all pass. Updated for 18+, with explicit overrides to 13 to keep the minor-DM rule tested.
- Vitest: 61/61.
- Playwright (flag on): 25 passed, 2 skipped (live DM `fixme`; under-18 UI test, now covered by pgTAP).
- Build with flag off: compiles.
- **Not verified in a browser with the flag off.**

**Remaining for Phase 0 (user)**

- Paste `apply-0006-min-age.sql` in the SQL Editor.
- Set Auth URLs; deploy to Vercel with `NEXT_PUBLIC_FEATURE_SOCIAL=false`.
- Run one real tournament.

---

## 2026-12-03: Phase 1A (match engine v2 + Tap-Pad)

**Phase:** FINAL_PLAN Phase 1, Track A · **Branch:** `v2`

**Done**

- **Migration 0007:**
  - trust level and organiser lock/unlock (audited);
  - score derived from events only;
  - undo/remove = void, never delete;
  - idempotent taps (`client_event_id`);
  - strict event order (`seq`);
  - MOTM and second yellow;
  - knockout shoot-out rule;
  - events RPC-only;
  - backfill keeps old manual scores.
- **App:**
  - the scorekeeper panel uses the RPCs, with an Undo button, Lock/Unlock and an "Open Tap-Pad" link;
  - trust badge on finished results;
  - voided events excluded from all stats;
  - **Tap-Pad** at `/matches/[id]/score`: full-screen, player sheet, assist step, retry chip, wake lock, undo.

**Bugs found by tests**

- "Undo last" picked by timestamp, and timestamps can tie: added the `seq` column.
- An audit-count expectation in a test was wrong (fixed).

**Tests**

- pgTAP: 96/96.
- Vitest: 61/61.
- Playwright: 25 passed, 2 skipped. The tournament journey now covers the Tap-Pad goal + undo, lock → Verified, and axe on the Tap-Pad.
- lint, typecheck and build clean.

**Not done yet (Phase 1A):**

- knockout bracket builder and auto-advance;
- auto-lock after the grace period;
- live match clock.

**Not done yet (Track B):** share cards, PWA, OTP, OG.

**User action:** paste `apply-0007-match-engine.sql` into the SQL Editor (once).

## 2026-12-03 · Phase 1A (bracket) + Phase 1B (share cards, PWA, OTP, OG)

**Done**

- **Knockout bracket (migration 0008):** organiser draws a bracket (random or entry order) from Manage; byes for top seeds; winners (incl. shoot-outs) advance automatically; the final appears when both semis are decided. New **Bracket** tab replaces Table for knockout competitions.
- **Share Card Studio** (`/share/match/[id]`, `/share/player/[handle]`): canvas cards in 9:16 and 4:5, three templates, optional own photo (stays in the browser), QR + watermark + trust badge, Download PNG / Web Share. Links from finished matches and your own profile.
- **PWA:** manifest, generated icons, static-only service worker, offline page, install prompt / iOS hint.
- **OTP sign-in:** `/log-in/code` sends a 6-digit code and verifies it in the same browser/installed app.
- **OG image** for match links; `metadataBase` set from `NEXT_PUBLIC_SITE_URL`.

**Decisions:** bracket matches are created only when both teams are known (no placeholder rows); the service worker caches static assets only (W6), never pages or data.

**Bugs found by tests**

- The share page called a client-only `formatTime` from a server component (crash): replaced with `Intl.DateTimeFormat`.
- Test bugs: the e2e test scored a match without setting it Live (score hidden while "Not started"); the region name `Final` also matched `Semi-finals` (now exact).

**Tests (run 2026-12-03)**

- pgTAP 107/107 (new `03_bracket`, 11 tests).
- Playwright 28 passed, 2 skipped (existing DM skip/fixme). New `phase1.spec.ts`: OTP sign-in, knockout draw → semi → final + share card sizes and PNG download, PWA endpoints.
- lint, typecheck, build clean.

**Not done:** auto-lock, live clock, table/top-scorer card, OG for tournaments/profiles, bracket re-seat after an edited result.

**User actions:** paste `apply-0006-min-age.sql`, `apply-0007-match-engine.sql`, `apply-0008-bracket.sql` (in that order, each once); edit the hosted Magic Link template to include `{{ .Token }}`; set up custom SMTP.

## 2026-12-04 · Fix: /tournaments 500 when a competition has dates

- **Bug (found by the user in `npm run dev`):** `dateRange()` in `edition-card.tsx` (server) called `formatTime` from the client module `@/ui/client`, so any tournament list with start/end dates crashed. The e2e tests didn't catch it because their competitions have no dates.
- **Fix:** `formatTime` moved to `src/lib/format-time.ts` (usable on server and client); `@/ui/client` re-exports it.
- **Tests:** lint, typecheck and build clean; Playwright 28 passed, 2 skipped. Not yet covered by a test with dated competitions.

## 2026-12-04 · Code sign-in behind a flag

- The hosted free plan won't let you edit the Magic Link email body without custom SMTP (seen in the dashboard), so hosted emails can't contain the 6-digit code yet.
- New flag `NEXT_PUBLIC_FEATURE_CODE_LOGIN` (default off): hides "Email me a code" and makes `/log-in/code` 404. It is on in Playwright (the local stack has the template).
- Friends sign up and log in with email and password. "Confirm email" stays off on the shared project, so no email is sent.
- **Tests:** checks clean; auth + phase1 e2e 13 passed. One run showed the knockout test failing once and passing on retry (flaky; see KI-122).

## 2026-12-04 · Fix: team entered into a group competition without a group

- **Report (user):** TEST FC showed in an unnamed table above Group A. The shared DB showed its `group_label` was null: the Group field was optional and had been left blank.
- **Fix:**
  - In group-stage competitions, Group is now required (in the form and checked on the server).
  - New `setEntryGroup` action plus an inline Group editor on Manage → Teams. Blank groups are outlined red. No DB change: organisers already had update rights on `group_label`.
- **Tests:** new e2e test `groups: a team needs a group…`. Full Playwright run and checks: see the commit.

## 2026-12-04 · Phase 2: invites, friendlies, notifications, trust-split stats

**Done**

- **Migration 0009** (see DATABASE_CHANGELOG).
- **Notifications:** a bell in the header with the unread count, updated live through Realtime (`setAuth` before subscribing). `/notifications` has a "Waiting for you" section with Accept/Decline/Confirm/Dispute (read from the current state, not from notifications) and an Activity list. Viewing the page marks everything read.
- **Team invites:** Manage team → "Invite by @handle" with search-as-you-type, role and shirt number. Pending invites are listed with Cancel. Invited players only join the roster when they accept.
- **Competition invites:** Manage tournament → "Invite a team" (search, group required for group stages). Open invites are listed with Cancel. The team's admin accepts from the inbox.
- **Friendlies:** `/friendlies/new` (linked from Home and Manage team). Pick your team, then a registered or name-only opponent, date, home/away, venue and score. The result is finished + Pending.
  - On the match page, the opponent's admins Confirm (→ Confirmed and locked) or Dispute with a reason.
  - The logger sees the reason, fixes the score and Resubmits.
- **Claims (F2):** you can't claim a second spot on a team you're on. Admins get notified, and claimants hear the decision.
- **Profile stats** split into Verified / Confirmed / Pending tabs (never blended; disputed counts as Pending). The tab opens on the highest-trust one that has data. The player share card uses the same bucket and labels it.
- **Error messages:** RPC messages for 23505 ("already…") and 42501 ("Only…") are now shown to users.

**Decisions**

- The name-only opponent becomes an unclaimed team (an organisation with no members), so the logger can never confirm their own result.
- The 5-step friendly log is one page with 5 numbered parts, not a wizard (faster to build; same fields).

**Tests (run 2026-12-04)**

- pgTAP 138/138 (new `04_phase2`, 31 tests).
- Vitest 61/61.
- Playwright: 33 passed, 2 skipped. New `phase2.spec.ts` covers the invite with the live bell, friendly log→dispute→fix→resubmit→confirm, the name-only friendly, and the competition invite.
- lint, typecheck, build clean.

**Not done:** see KI-113 and KI-123.

**User action:** paste `apply-0009-phase2.sql` once, after 0008.

## 2026-12-05 · Polish: profile photos + colour banner

**Done**

- **Profile photo:** Settings → Edit profile → Upload / Change / Remove. The browser crops the photo to a square and resizes it to 512px WebP, then uploads it to bucket `v2-avatars/<uid>/avatar-<ms>.webp` (a new name each time, so no stale cache). The `setAvatar` server action checks the path, saves it and deletes the previous file.
- **Shown in:** the profile header and the site header (`Avatar` now takes `src`).
- **Profile banner:**
  - A soft glow in the profile colour behind the photo, a faint full-width tint and faint pitch lines; the photo has a white ring.
  - Light colours glow softer so the white text stays readable.
  - The near-black default colour falls back to the brand lime.
  - Checked by screenshot with near-black, yellow and red.
- **`npm run dev:lan`** and `allowedDevOrigins` (private network ranges) let us test on phones over Wi-Fi.
- **Test fixes:** KI-122 (bracket draw wait) and the Tap-Pad hydration race.

**Bug found:** the glow first painted over the name and chip (an absolutely positioned layer above unpositioned text). Fixed with `isolate` plus `-z-10`.

**Tests (run 2026-12-05):** pgTAP 142/142 (new `05_avatars`). Playwright 34 passed, 2 skipped, twice in a row; the new `profile-photo.spec.ts` uploads a non-square PNG, checks the 512px result on the profile, then removes it. lint, typecheck and build clean.

**User action:** paste `apply-0010-avatars.sql` once, after 0009.

## 2026-12-09 · Feedback round: friendlies, teams, tournaments, profiles, share card

User feedback list (5 areas, 17 items). Everything below is in migration **0011** and the app.

**1. Friendlies & scoring**

- **Goal details replace unknown goals.** Logging a friendly creates one unknown goal per goal scored. After full time, logging a goal now fills in one of the unknown goals for the side it counts for (own goals count for the other side), so the score doesn't change.
  - Removing that goal brings the unknown goal back (`match_events.replaces_event`).
  - The event form says how many unknown goals are left. While a match is live, every goal is still a new goal.
- **Blank minute shows "–", not 0′.** Root cause: `z.coerce.number()` turns `''` into `0`.
  - The same bug saved empty penalty fields as a **0–0 shoot-out** (Match details → Save) and players added without a number as **shirt #0**.
  - Fixed everywhere with a new `optionalInt()` in `src/lib/forms.ts` (minute, penalties, shirt number, founded year).
  - Old rows are not changed (KI-126).
- **Friendly lock.** `lock_match` only allowed competition organisers. Now the creator or the logging team's admins can lock a friendly; its trust level stays the same. A disputed friendly can't be locked, and one both teams confirmed can't be unlocked. The button reads "Lock result" for friendlies and "Lock result (Verified)" for competitions.

**2. Teams**

- **Captain after adding players:** a "Captain" picker above Players, and an **Edit** option on each player (shirt, position, captain). A DB trigger keeps one captain per team.
- **@handle invites** now have Position and Captain. The captaincy applies when the invite is accepted.
- **Teams page:** "Your teams" (the ones you run) come first, each with a Manage button. Other teams appear only after "Browse all teams" or a search; signed-out visitors see the full list as before.
- **Who runs this team** (Manage team): lists the owners and admins. Owners and admins can add an admin; owners can add an owner and tick **Hand over ownership** to step down to admin. When the captain has a linked account, a one-tap "Make captain an owner" button appears. Access can be removed; the DB still keeps at least one owner. The new owner or admin gets a notification.

**3. Tournaments**

- **Invite link** (Manage → Teams): create, copy, replace or turn off.
  - `/join/<code>` shows the tournament to anyone.
  - Signed-out visitors sign up (or log in) and come straight back. `next` is now passed through sign-up → onboarding.
  - Signed-in visitors enter one of their teams or create a new one there.
  - In group competitions the team goes into the smallest group. Organisers get an `entry_joined` notification.
  - The code is in its own table that only organisers can read.
- **Groups:** "Draw groups" (random, 2–8 groups) when no group fixtures exist; each team's Group box still edits by hand.
  - "Reset unplayed fixtures" deletes scheduled group/league fixtures, so groups can change and fixtures be generated again.
  - **Bug found and fixed:** the Group boxes kept their old values after a draw until the page was reloaded (state set only on first render). They now remount when the saved group changes.
- **Knockouts after groups:** "Create knockout stage" (top 1–4 per group) reuses the bracket engine.
  - Seeding: group winners first; later ranks use the group order (rotated or reversed) that keeps same-group teams apart in round 1 (`knockoutSeeds`, unit-tested). Example: A1 v B2, B1 v A2.
  - A "Knockouts" tab appears. Knockout matches never count in the group tables, and they can't end level.
- **Conclude tournament** (Manage): the champion is pre-filled from the final's winner, or from the top of a league table. Organisers can change or reopen it.
  - Once concluded, the Matches tab starts with a summary: champion (and runner-up when there was a final), Golden Boot, Most assists, Most player-of-the-match awards, Best attack, Best defence, and the tournament in numbers.
  - The tournament shows as Completed and its invite link is turned off.

**4. Profiles**

- Saving the profile goes back to `/u/<handle>` with a "Profile saved." banner.
- **Appearances removed** from the profile header, the match record and the player share card. The internal count is renamed `matches` and only chooses which trust tab opens first.

**5. Share card**

- **7–0 showed 6 goals:** the renderer cut off at 6 lines. Scorers are now grouped ("Ana 12′, 40′", "Unknown scorer ×6"), lines fit the space for each format, and any overflow ends with "+N more". Checked by screenshot (7–0 → "Unknown scorer ×6" + "Fay Forward").
- **Photo positioning didn't work for wide photos:** only the vertical offset existed, and a landscape photo on a story card has none. Now:
  - Drag on the preview, or use the Zoom (1–3×), Left – right and Up – down sliders.
  - A **Remove photo** button.
  - A **Back** link to the match or profile.

**Other**

- `ActionButton` now shows the error a server action returns (it used to drop it silently).
- The friendly scorekeeper caption says "Only your team's admins see this".

**Tests (run 2026-12-09)**

- pgTAP **189/189** after `npm run test:db`, which resets the local DB (it only held e2e test accounts). New `06_feedback_round`: 47 tests.
- Vitest **71/71**. New: `knockoutSeeds`, `awards`, share-card scorer grouping.
- Playwright full run: **39 passed, 2 skipped**. New `feedback.spec.ts` (5 tests: friendly + share card, teams/captain/hand-over, invite link with a newcomer, groups → knockouts, conclude + awards) passed twice in a row. `phase2` invite test extended (position + captain); the `football` helper is now scoped to the add-player form.
- `npm run check` (lint, typecheck, format, unit, build): clean.

**Not done / limits:** KI-125 (existing contrast issue on match cards), KI-126 (old 0 values), KI-127 (limits of this round).

**User action:** paste `supabase/migrations/20261209120000_feedback_round.sql` into the demo project's SQL editor once, after 0010 (KI-128).

---

## 2026-12-10: Feedback round 2 (bugs, friendlies, teams, tournaments, themed dialogs)

**Phase:** feedback round · **Branch:** `v2`

**1. Bugs**

- **Tap-Pad error:** reproduced over the LAN address (`http://<lan-ip>:3100`, `isSecureContext` false): `pageerror: crypto.randomUUID is not a function` on the first tap. Browsers only offer `crypto.randomUUID` on https/localhost, and testing on phones over Wi-Fi is plain http.
  - New `src/lib/uuid.ts` falls back to `crypto.getRandomValues` (v4 format; unit-tested with `randomUUID` removed).
  - Re-checked over the LAN address after the fix: the yellow card saved ("Yellow · … ✓"), `randomUUID` still `undefined` in that page.
  - Same cause would have broken "Copy" for invite links over the LAN: new `src/lib/clipboard.ts` falls back to `execCommand('copy')`. Not separately tested on a phone.
- **Player edit stayed on "Saved.":** the roster spot editor now folds away after a successful save, so the row shows the new values. e2e asserts the form is hidden after saving.

**2. Friendlies**

- **No confirmation for teams not on The Scout** (`v2.team_on_scout`: does anyone run the team?). The logger sees "<team> isn't on The Scout, so there's nobody to confirm this result" instead of "Waiting for…". Such teams never had admins to notify, so no request was being sent; only the wording was wrong.
  - Typing an existing team's name as the opponent now reuses that team (needed once names are unique).
- **Delete result:** "Delete result" on the match page for the logger / logging team's admins (`v2.delete_friendly`). Refused once both teams confirmed it. An unclaimed opponent team left with no matches is removed too. The old "Delete match" in Match details also routes friendlies through this.

**3. Teams and profiles**

- **Unique team names**, ignoring case and surrounding spaces: unique index + trigger with a readable message shown on the Team name field.
- **Delete team** (owners, Manage → bottom). Deletes the team, its roster, the friendlies it logged, and its own small organisation. Refused if the team played in a tournament or is in a result another team logged (or confirmed).
- **Tournament wins:** a trophy box on the team page (and a "Titles" count in the header) and on player profiles. A player gets a title when they were in the champion team's squad (by roster dates) when the tournament ended.

**4. Tournaments**

- **Fixture spacing in minutes** for one-day events: "Days apart" or "Same day (minutes)" with minutes between kick-offs and number of pitches. Rounds stay in order and groups alternate inside a round (`src/lib/sports/schedule.ts`, unit-tested).
- **Ask to join:** an "Ask to join" button for visitors on every open tournament → `/tournaments/<slug>/request`.
  - Signed-in users pick one of their teams or name a new one, and add a contact name, phone and an optional message.
  - Organisers get a notification and a "Join requests" box on Manage with a `tel:` link. They accept (choosing a group in group competitions) or decline.
  - A new team is created on accept, owned by the requester, who is notified either way.
  - Phone numbers are readable by the requester and organisers only (RLS).
- **After concluding** the organiser lands on the tournament home with the summary.
- **Share card for every award:** each award card (Champions, Golden Boot, Most assists, Most player of the match, Best attack, Best defence, In numbers) has a "Share card" link to `/share/tournament/<slug>/<award>`, using the existing studio with a new `award` card layout.

**5. Themed confirmation dialogs**

- `src/ui/confirm.tsx`: `confirmDialog(message)` + `<ConfirmHost />` (native `<dialog>`, `role="alertdialog"`, Esc/backdrop cancel). Delete/remove wording gets a red button.
- Every `window.confirm` in `src/` is replaced, including `ActionButton`, which covers removing goals and every other existing confirm. The e2e `acceptDialogs` helper also clicks the themed dialog's confirm button.

**Decisions**

- Deleting results/teams is refused where it would erase another team's confirmed record, rather than silently changing their history.
- Join requests need an account (so organisers know who asked, and the requester gets the answer as a notification).
- Unique names: existing duplicates are renamed by the migration (" 2", " 3"…, oldest keeps the name) so the index can be built.

**Database changes**

- Migration `20261210120000_feedback_round_2.sql` (applied to: v2-local). See DATABASE_CHANGELOG.

**Tests run and outcomes (2026-12-10)**

- `npm run test:db` (resets the local DB; it only held e2e test accounts, checked first): **222/222**. New `07_feedback_round_2`: 33 tests.
- `npm run check` (lint, typecheck, format, Vitest, build): clean. Vitest **77/77** (new: `uuid`, `schedule`).
- Playwright full run: **43 passed, 2 skipped**.
  - New `feedback-2.spec.ts` (4 tests: themed dialog + friendly vs team not on The Scout + delete result; unique names + delete team; 30-minute schedule; ask to join → accept) passed 3× in a row with `--repeat-each=3`.
  - `feedback.spec.ts` was updated for the roster editor folding away, the redirect after concluding, award share cards and the team's title box.
- Tap-Pad over the LAN address: checked with a temporary Playwright spec against `http://<lan-ip>:3100`, deleted afterwards.

**Not done / limits:** KI-129 (migration not on demo), KI-130 (limits of this round), KI-131 (one unexplained console 404 over the LAN).

**User action:** paste `supabase/migrations/20261210120000_feedback_round_2.sql` into the demo project's SQL editor once, after 0011 (KI-129).

---

## 2026-12-11: Dark mode and a Settings page

**Phase:** polish · **Branch:** `v2`

**Implemented / changed**

- **Dark mode** with three choices: Light, Dark, System (default; follows the device and updates live when it switches). The choice is saved per device in `localStorage` (`scout-theme`).
  - A small inline script in `<head>` sets `class="dark"` before first paint, so there is no light flash.
  - `globals.css` swaps the palette through the existing CSS variables, so every existing class follows without edits:
    - `ink` becomes light text, `white` becomes the dark card surface, `paper` the dark page, and `live` a lighter red.
  - Surfaces that are dark or lime by design keep their light-mode look inside: scoreboards and heroes (non-interactive `bg-ink`), `bg-volt`, and headers painted in a team's/org's colour (`.theme-fixed`).
  - Primary buttons and selected pills (interactive `bg-ink`) become light-on-dark.
  - `@custom-variant dark` is available for one-off `dark:` tweaks.
- **Settings page** `/settings`, opened from a gear in the header (desktop and mobile):
  - Appearance: Light / Dark / System.
  - Profile: edit profile and photo, view my profile, my player share card, notifications.
  - Account: signed-in email, change password, Log out.
- **Header:** "Log out" moved into Settings. Signed-out visitors get a small theme menu in the header instead.
- `/account` now redirects to `/settings`; the password-changed banner moved with it.

**Key files:** `src/app/globals.css`, `src/features/theme/*`, `src/app/layout.tsx`, `src/app/(site)/settings/page.tsx`, `src/features/shell/header.tsx`.

**Tests run and outcomes (2026-12-11)**

- New `tests/e2e/dark-mode.spec.ts` (8 tests):
  - axe (WCAG 2.2 AA, which includes contrast) with the device in dark mode on `/`, `/log-in`, `/sign-up` and the 404 page.
  - In dark mode: feed, new team, team manage, team page, friendly match page, tournament manage, profile, notifications, and the confirm dialog.
  - Theme menu: choice is kept after a reload, and System follows the device.
  - Settings: gear → theme → reload → log out.
  - All pass.
- Screenshots in dark mode reviewed by eye: landing, team manage, team page, match page, Tap-Pad, profile + theme menu, Settings on desktop/mobile (and Settings in light).
- `auth.spec`/`a11y.spec` moved from `/account` to `/settings`.
- Playwright full run: **51 passed, 2 skipped**. `npm run check`: clean (Vitest 77/77, build OK).

**Known limitations:** KI-132.

## 2026-12-11: Shared demo database confirmed up to date (before Vercel hosting)

**Phase:** pilot hosting · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- Before hosting on Vercel, checked which V2 migrations are on the shared demo Supabase project (v2-demo). The check was a read-only query in the SQL Editor that looks for one column or function unique to each of the 7 migrations from `20261203120000_min_signup_age` through `20261210120000_feedback_round_2`.
- Result (run by the user): all 7 are `applied`. No SQL Editor changes are needed for hosting.
- DATABASE_CHANGELOG: those migrations are now marked v2-demo ✓. KNOWN_ISSUES: KI-111, KI-128 and KI-129 are resolved.

**Database changes**

- None (status update only).

**Tests run and outcomes**

- The presence-check query: 7/7 applied. The app was not yet deployed to Vercel, so `/api/health` on the hosted URL is not checked yet.

**Next steps**

- Create the Vercel project and set the env vars. Set Supabase auth Site URL and Redirect URLs. Check `/api/health` and sign-up on the deployed URL.

## 2026-12-11: Logic scenario test run (match engine, real-time scoring)

**Phase:** QA · **Branch:** v2 · **Author(s):** omgunjal2727

**What was done**

- Wrote 59 scenario cases that test the match engine against real football and tournament rules. Each case states the correct behaviour, so a failure means a bug. Areas: discipline, match lifecycle, penalties, bracket, roster, events, locks, tournament structure and friendlies.
- Ran them against the local V2 database as real `authenticated` users through the same RPCs and RLS the app uses. Everything ran in one transaction that was rolled back. Afterwards the dev data was unchanged: 31 matches, 98 users, no test users left.
- Also ran 4 concurrency scenarios: two overlapping psql sessions in a throwaway database (`lt_scratch`), cloned from the local schema and dropped afterwards.
- The scripts are not committed yet (local scratch only).

**Tests run and outcomes**

- Scenario suite: **15 pass, 44 fail.** All 15 passes are control cases for rules the engine already enforces: locks, knockout needs a shoot-out, the roster's team, assist rules, one MOTM in sequence, idempotent taps.
- Concurrency: **4/4 reproduce a bug.** Two MOTMs saved. Both semis finished at once → no final created. Two "-1" taps remove one goal. A double-submitted friendly is stored twice.
- Findings are recorded as KI-133 … KI-143.

**Database changes**

- None.

**Next steps**

- Fix the High items first: KI-133, 134, 135, 136, 137, 139. Turn the scenario scripts into pgTAP tests as part of each fix.

## 2026-12-14: Match-integrity fixes, performance/PWA fixes, tournament card details, team pictures, Teams/Discover redesign

**Phase:** QA fixes + feedback round 3 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- **Match engine (migration 0013, KI-133 … KI-143):** every rule in the DATABASE_CHANGELOG entry. Kept as you decided: organisers can name any entered team champion; friendlies can be logged up to a day ahead; MOTM with no player is allowed. Made to fail as you decided: finishing a match whose kick-off is more than a day away; a minute past the match length; concluding while live, and changes after concluding (re-open the tournament to correct).
- **Fixture generator:** on 2+ pitches a team never gets two matches in one time slot (needed by the new one-match-per-kick-off rule). "Days between rounds" minimum is now 1.
- **Knockout stage from groups:** "Teams through per group" offers top 1 to top 8, never more than the biggest group has and only choices sending ≥2 teams (one group of 3 → top 2 or top 3).
- **Stats:** tournament stats, team events and career totals only count live/finished matches.
- **Tournament cards (#9, migration 0014):** registration open/closed, venue, team size (5-a-side…), start date + start time, next fixture's date/time. Organisers set these in Settings (and size/start time when creating). Closed registration hides "Ask to join" and refuses join requests and the invite link. The tournament header shows the same details.
- **Team pictures (#10):** upload on the team's Manage page (resized in the browser, stored in the uploader's folder); shown on every team badge. Player photos on the squad cards and staff list.
- **Teams and Discover (#11):** dark header with search; team cards painted in the team's colour with a kit-style sash, player count and city; people cards with photo, colour edge, role tags (position for players) and city; tournament cards with a colour band and the new details.
- **Performance/PWA:**
  - Service worker: copies the response before returning it (fixes "Response body is already used"); cache renamed `scout-static-v2`.
  - `/favicon.ico` added.
  - List links (cards, rows) prefetch only on hover/touch/focus (`IntentLink`) instead of all at once.
  - Loading screens for Discover, Teams, Tournaments, Notifications, team/profile/match pages and tournament tabs. Team, profile and match pages check the record exists in a layout first, so a missing one still answers 404.
  - Header counts and the match/profile page queries run in parallel.
  - Sessions checked with `getClaims()` (proxy and `getViewer`).
  - Fonts: Barlow only 700/800 and Geist Mono dropped (8 → 5 files).
  - `Permissions-Policy`: `browsing-topics` removed.
  - Install prompt: no `preventDefault()` (the "Banner not shown" warning).
  - Manifest: `id`, `scope`, `display_override`, `orientation`, categories, wide + narrow screenshots (`public/screenshots/`, from the signed-out landing page).

**Files**

- `supabase/migrations/20261214120000_match_integrity.sql`, `20261214130000_tournament_details_team_logos.sql`, `supabase/tests/database/08_match_integrity.test.sql` (+ setup fixes in 02, 03, 04: matches set live before events; a confirmed friendly is checked as the logger).
- New: `src/ui/link.tsx`, `src/ui/skeleton.tsx`, `src/features/teams/team-card.tsx`, `src/app/favicon.ico`, loading/layout files, `public/screenshots/*`. Teams and Tournaments list pages moved into `(list)` route groups (same URLs) so their loading screen doesn't cover the detail pages.

**Decisions and reasons**

- Cancel/postpone **voids** a match's events instead of refusing, so organisers don't undo goals one by one. Back to `scheduled` is refused while events exist (likely a mistake).
- Knockout corrections are allowed until the next round exists, as long as the winner stays the same.
- The one-match-per-kick-off check covers tournament matches only: logged friendlies only have a date (saved as midday).
- The Supabase advisor warnings are in the prototype's `public` schema (KI-145), so they were left alone (D-21).

**Database changes**

- Migrations 0013 and 0014 (DATABASE_CHANGELOG). Applied to v2-local only. **Apply both to the shared demo before deploying this code** (KI-144).

**Tests run and outcomes (2026-12-14)**

- pgTAP, run against an empty copy of the local schema (so the dev data wasn't reset): **284/284** (new `08_match_integrity`: 62).
- The 2026-12-11 scenario script against the local DB (rolled back): 55 pass, 4 "fail" that are expected: F3, H10 and I5 are your "keep" rules; I2 is refused by RLS without an error, so the status doesn't change (checked in pgTAP).
- Concurrency, two overlapping sessions in a throwaway database (dropped afterwards): one MOTM; final created when both semis finish at once; two "-1" and two "+1" taps both correct (0-2); a double-submitted friendly stored once.
- Vitest 83/83 (new: scheduler slot clash, knockout options). Typecheck, lint, production build: clean.
- Playwright full run: **51 passed, 2 skipped** (labels renamed to "Start time" and the registration hint reworded so existing tests don't match two fields).
- Production build against the local DB, headless Chrome: Discover, Teams, Tournaments, a tournament and a team page load with no console errors; 10–20 `_rsc` prefetches per page (header, nav and tabs), not one per card. Screenshots reviewed (desktop and 390px).

**Known limitations:** KI-144 … KI-148.

**Next steps**

- Paste 0013, then 0014, into the shared project's SQL Editor; then deploy.
- Re-run Lighthouse on the deployed site (KI-146).

## 2026-12-14: Team logo upload

**What changed**

- Team Manage page: the team picture section is now **Team logo** ("Upload logo" / "Change logo", "Remove"). Logos are fitted whole onto a transparent 512×512 square in the browser (`fit="contain"`) instead of centre-cropped like profile photos, so wide crests aren't cut off. PNG with transparency is kept as such.
- `TeamBadge` shows the logo with `object-contain` and a small inset, alt text "<team> logo".
- Team page: managers of a team with no logo see an **Add logo** pill on the badge, linking to Manage.
- Create-team form: a line saying the logo can be uploaded on the next page.
- No database change: uses `teams.logo_path` and the `team-…` file rule from migration 0014 (still needs applying to the shared project, KI-144).

**Tests run and outcomes (2026-12-14)**

- New `tests/e2e/team-logo.spec.ts`: a manager uploads a 64×40 PNG, the team page shows it as a 512×512 image (whole image kept, screenshot reviewed), it shows on the Teams list, the "Add logo" pill disappears, then Remove takes it away. Passed, together with the profile-photo test.
- Typecheck, lint, Prettier: clean. Vitest 83/83. Full Playwright suite not re-run.

**Known limitations:** KI-144 (0014 not on the shared project, so uploads fail there until it is applied); KI-148 (4) still applies to replaced logos.

## 2026-12-15: Match history on profiles

**What changed**

- Profiles have a **Matches** section (main column, above Posts) with two tabs, chosen with `?matches=involved|squad` so they work without JavaScript:
  - **Involved:** live and finished matches where the person scored, assisted, got a card, scored an own goal, missed a penalty or was player of the match. Each card shows their part ("1 goal", "Player of the match", …).
  - **Team while in squad:** the results of every team they were a player on, from the day they joined to the day they left. The page says they may not have played in every one.
- Void matches are left out of both. The first 10 are shown, the rest behind "Show N more" (at most 100 per tab).
- It opens on Involved unless that's empty and the squad tab isn't. The Verified / Confirmed / Pending links keep the chosen tab.
- Code: `getPersonInvolvedMatches` and `getPersonSquadMatches` in `features/identity/queries.ts`, `features/identity/person-matches.tsx`. No database change.
- These are not appearances: there are still no line-ups (KI-114).

**Tests run and outcomes (2026-12-15)**

- New `tests/e2e/profile-matches.spec.ts`: a player claims a roster spot, the team logs two friendlies and she scores in one. Involved shows only that match with "1 goal"; Team while in squad shows both; the trust tabs keep `matches=squad`. Passed; screenshots of both tabs reviewed.
- Typecheck, lint, Prettier: clean. Vitest 83/83.
- Full Playwright, run twice: 52 passed, 2 skipped, 1 failed each time, a different test each time (`team-logo`, then `conclude a league`), both timeouts on a busy server. Each passes when run alone (KI-149).

**Known limitations:** KI-114, KI-149.

## 2026-12-15: Bug round 1 (database DB-1 … DB-6, app fixes)

**Phase:** QA fixes · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- Database (migration 0015): the owner-role guard, red cards after full time, cancelled invites become declined, no direct re-activation of linked roster rows, no accepting invites to concluded tournaments, and the logging team can resubmit a disputed friendly. Details are in DATABASE_CHANGELOG.
- App:
  - Forms reset their selects after saving. The entry form falls back to "new team" once the last own team is entered.
  - Team and tournament settings forms show field errors.
  - Tap-Pad: Retry only appears for network failures, and status-change errors are shown.
  - `getMatchPermission` mirrors the database rules for friendlies.
  - Team W/D/L counts every finished, non-void match (`getTeamRecord`).
  - The OG image shows the correct status and trust labels.

**Database changes**

- `20261215120000_bug_round_1.sql`: applied to v2-local; not yet on v2-demo.

**Tests run and outcomes**

- `npm run typecheck` and `npm run lint`: clean. Vitest: 83/83.
- pgTAP, each run directly against v2-local in its own rolled-back transaction:
  - `08_match_integrity`: 62/62 ok.
  - `09_bug_round_1`: 40/40 ok.
- `tests/e2e/bug-round-1.spec.ts` was added but **not run** while committing.

**Commits:** c5e3850 (DB), 416c60b (app), cff11ea (e2e), e1683d5 (AGENTS.md).

**Next steps**

- Apply 0015 to v2-demo.

**Verification after both fixers finished (2026-12-15)**

- Typecheck, lint, Prettier: clean. Vitest 83/83.
- pgTAP, all files, in a throwaway copy of the local schema: **324/324** (284 + 40 new in `09_bug_round_1`).
- Playwright full run (`--workers=3`): **55 passed, 2 skipped**, including `bug-round-1.spec.ts` (2 tests).
- `team-logo.spec.ts` was flaky (KI-149): the file was picked before the Manage page had hydrated, so the upload handler never ran. The test now waits for the loading screen to go and re-picks until "Logo updated." shows; 6/6 passes when repeated. A user picking a file in the first moment on a slow phone could hit the same thing (KI-150).
- Raised by the fixers for round 2: `delete_friendly`/`lock_match` when `created_by` is null; `removeRosterSpot` can still set an invite to 'removed'; managers see "Delete match" on confirmed friendlies that the database refuses.

## 2026-12-15: Profile header redesign (team banner + card)

**Phase:** V2 polish · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- `/u/[handle]` header rebuilt. The old dark hero (colour gradient, blurred glow, pitch lines, glass stat pills) is replaced by a striped banner in the person's colour with a white profile card overlapping it. The avatar breaks over the card's top edge, the role chips sit next to the name, and handle, position and location share one line.
- Stats are tiles on the card. The Verified / Confirmed / Pending filter is now a segmented control (selected = solid ink), so it no longer looks like the role chip. Same links, `aria-current` and `?stats=` behaviour as before.
- Buttons on the card use the light-surface variants: Edit profile is `primary`, and `MessageButton` is `secondary` (its error text is `text-live`). `MessageButton` is only used on this page.
- Five header directions were mocked up first; the user picked "Team banner + overlap". The page's trust filter is a segmented control rather than the mockup's dropdown, so it keeps working without client JavaScript.

**Key files / modules**

- `src/app/(site)/u/[handle]/page.tsx`, `src/features/messaging/components.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit` and ESLint on both files: clean.
- Screenshots (temporary spec, deleted afterwards): own profile at 1280 px and 390 px in light mode, another user's view in dark mode. All looked as intended.
- `npx playwright test dark-mode profile-photo identity-social profile-matches football --project=desktop`: 16 passed, 2 skipped, 1 failed. The failure is `football.spec.ts` "host a tournament". It failed 4 of 4 runs with this change and passed 1 of 1 without it. The cause is unrelated to the profile page: the fixture generator reads entries without `order by`, so the home side varies, and the test assumes Riverside is preselected (KI-151).

**Follow-up: fixture ordering (KI-151)**

- `generateFixtures` now orders entries by `created_at`, so the team entered first is home in the first round and fixtures come out the same every time.
- `football.spec.ts:23`: passed 3 out of 3 (before: failed 4 out of 5). Typecheck, ESLint: clean. Vitest: 83/83.

## 2026-12-16: Preparing v2 for the merge into main

**Phase:** release prep · **Branch:** v2

**Implemented / changed**

- Prettier formatting in `u/[handle]/page.tsx` and KNOWN_ISSUES.md, which had been failing the CI format check since `461f757`.
- Simplified the author fields in DEVELOPER_LOG and DATABASE_CHANGELOG.

**Database changes**

- None.

**Tests run and outcomes**

- `npm run check`: clean (Vitest 83/83, build OK). pgTAP and Playwright were not run locally; CI runs them on the push.

## 2026-12-16: Supabase RLS warning investigated

**Phase:** maintenance · **Branch:** `v2`

**Implemented / changed**

- No code or schema changes by this task. Investigated the `rls_disabled_in_public` email; findings are in [DATABASE_CHANGELOG.md](DATABASE_CHANGELOG.md).

**Database changes**

- None made by this task. `player_stats` was found with RLS on, changed outside the repository.

**Tests run and outcomes**

- `pg_class` / `pg_policies` query (run by the user in the SQL Editor): RLS is on for every `public` table.
- Anonymous row counts through the Data API: the five registry tables checked are publicly readable; `player_stats` returns 0 rows.
- `/auth/v1/settings`: sign-up open, `mailer_autoconfirm: true`.

**Incomplete / known limitations / bugs**

- KI-152 (registry tables writable by any signed-in user) and KI-153 (`player_stats` has no policies) are open.
- The dashboard's Security Advisor hasn't been rerun.

**Next steps**

- Ask the co-developer what writes to the registry tables, then remove the open write policies.

## 2026-12-16: Live Vercel site and demo migrations checked

**Phase:** maintenance · **Branch:** `v2`

**Implemented / changed**

- Docs only: migrations 0013, 0014 and 0015 marked as applied to v2-demo; KI-144 resolved.

**Database changes**

- None.

**Tests run and outcomes**

- `next build` and `next start` locally against the demo database: build passed; the main public pages loaded.
- https://the-scout-two.vercel.app (signed out, view only): `/api/health` reports app and db ok; home, auth, discover, teams, tournaments, and one team, match, player and tournament page return 200; `/settings` redirects to log-in; an unknown path returns 404.
- Migrations on v2-demo, one marker each: `matches.client_request_id` (0013), `teams.logo_path` and the edition columns (0014), trigger `team_memberships_guard_activation` (0015, query run by the user). All present.

**Incomplete / known limitations / bugs**

- Signing in, saving, live scoring and uploads were not tested on the live site.

## 2026-12-16: Landing page redesign (real matches)

**Phase:** pilot polish · **Branch:** `v2`

**Implemented / changed**

- The signed-out home page opens with a scoreboard showing a real match: a live one if there is one (it updates live), otherwise the latest verified or confirmed result with goals. Up to three more results below, then players / teams / hosts, then "Host a tournament" (through sign-up, back to the form).
- Removed "V2 in development", "What's coming" and copy about social features that are switched off.
- With no matches (or no database) the page shows without the scoreboard and results.
- Match card: higher contrast for the losing side and the "Confirmed" badge. This card is shared, so it changes everywhere.
- Install-dialog screenshots in `public/screenshots/` retaken (player names and the results list hidden).

**Key files / modules**

- `src/features/shell/landing.tsx`, `src/features/shell/featured.ts`, `src/features/share/scorers.ts` (`teamScorers`, now shared with the share card), `src/features/matches/match-card.tsx`, `src/app/globals.css` (`plate-flip`).

**Decisions (and why)**

- Matches whose names contain one of a few slurs are left off the front page, because the demo data has such a team. This isn't moderation: the names still show elsewhere (KI-154).

**Database changes**

- None.

**Tests run and outcomes**

- `npx vitest run`: 89/89. `npx playwright test`: 55 passed, 2 skipped (before the last small change: the scoreboard hides equal penalty scores).
- Screenshots at 1280, 390 and 320 px, light and dark: live match (local data), no data, and the demo database. No sideways scrolling.

**Incomplete / known limitations / bugs**

- Finished matches without a kick-off time, or with one in the future, don't appear on the landing page.
- A score changing on the board during a live match was not tested.

## 2026-12-17: Landing copy: sell the player's career record, not tournaments

**Implemented / changed**

- Signed-out home page now leads with the player's own record. Headline "Your career. On the record."; intro "Every goal. Every game. Yours forever. Get seen." (replaces "Run your tournament, score matches live from the touchline…").
- The three cards are now "Your record", "Get found" (public profile, verified/confirmed stats, link to Discover) and "Your teams" (squads, friendlies, "Host a tournament" through sign-up). The bottom call to action is "Start your record today" / "From your next match on, it all counts." → "Create your profile" (`/sign-up`). Card text kept to one short line each.
- Site meta description and PWA manifest description rewritten to match.

**Key files / modules**

- `src/features/shell/landing.tsx`, `src/app/layout.tsx`, `src/app/manifest.ts`, `tests/e2e/auth.spec.ts`.

**Decisions (and why)**

- The copy doesn't mention following or messaging, because `NEXT_PUBLIC_FEATURE_SOCIAL` is off. "Connecting" is described as being findable (public profile + Discover), which works today.
- It doesn't mention a won/drawn/lost record, because the profile doesn't show one yet (match history only).

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, eslint, prettier: clean. `npx playwright test tests/e2e/auth.spec.ts -g "guest sees the landing"`: 1 passed.

**Incomplete / known limitations / bugs**

- Not checked visually at phone widths; the intro is longer than before.
- The signed-in home still opens with "Your tournaments".

## 2026-12-18: Phone test checklist for the live site

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- Docs only: [PHONE_TEST_CHECKLIST.md](../v2/PHONE_TEST_CHECKLIST.md), a signed-in test of https://the-scout-two.vercel.app on one Android and one iPhone (auth emails and redirects, teams and invites, tournament, Tap-Pad live scoring, friendlies, share cards, install, offline, dark mode). Includes the Supabase Auth URL and Vercel env var checks still open from KI-105.

**Database changes**

- None.

**Tests run and outcomes**

- None. The checklist has not been run yet.

**Incomplete / known limitations / bugs**

- Opening the `v2` → `main` PR needs the GitHub web UI (`gh` is not installed here).

## 2026-12-18: Bigger dropdown arrows on mobile

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- New shared `Select` in `src/ui/form.tsx`: a native `<select>` with the browser arrow hidden (`appearance-none`) and our own chevron in a tinted tile inside the right edge (20px icon in a 36px tile; `compact` gives 16px in 28px for h-10 controls). On phones the native arrow was tiny and pinned to the far edge, so fields didn't read as tappable. The select still covers the whole box, so tapping anywhere opens the native picker. Right padding is applied after the caller's classes so `px-*` can't override it through tailwind-merge.
- Used by `SelectField` (every form dropdown, e.g. "Team size") and the three hand-rolled selects: knockout "Teams through per group" and entry-request "Group" (`src/features/competitions/components.tsx`), and "Post as" (`src/features/social/components.tsx`). "Post as" also grows from ~30px to 40px tall.

**Key files / modules**

- `src/ui/form.tsx`, `src/features/competitions/components.tsx`, `src/features/social/components.tsx`

**Decisions (and why)**

- The prop is `compact`, not `size`, because `size` is already a native `<select>` attribute (the number of visible rows).

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, `npx eslint` on the three files, `npx prettier`: clean.
- `npm test`: 12 files, 89 tests passed.
- Not yet checked on a real phone.

**Incomplete / known limitations / bugs**

- None known. No `<select>` outside `Select` remains in `src/`.

## 2026-12-18: Pages wider than the phone screen (horizontal scroll)

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- Fixed pages (team, player profile) that were wider than a phone and scrolled sideways, cutting off the left edge. Cause: CSS grids with columns only at a breakpoint (`lg:grid-cols-[1fr_360px]`, `sm:grid-cols-2`) fall back on phones to one implicit `auto` column, which grows to fit its widest unbreakable content. `MatchCard`'s single-line competition label ("SUNDAY SUPER LEAGUE 2026 · ROUND OF 16") is wide even when truncated, so it pushed the column, and the page, past the screen.
- Every such grid now has `grid-cols-1` (`minmax(0, 1fr)`), so it is capped at the screen width and truncation works. Two-column desktop layouts changed `[1fr_…]` to `[minmax(0,1fr)_…]` for the same reason at `lg`.

**Key files / modules**

- 21 files: page layouts under `src/app/(site)/` and grids in `src/features/*` and `src/ui/skeleton.tsx`.

**Decisions (and why)**

- Fixed the grids rather than adding `overflow-x: hidden` to `body`, which would hide the symptom and clip content.

**Database changes**

- None.

**Tests run and outcomes**

- Headless Chromium at 360px against `next dev` (demo DB, signed out), measuring `document.documentElement.scrollWidth`. Before: `/teams/gay-bois` 437, `/teams/hyd-fc` 450, `/teams/ass-fc` 437, `/u/omgunjalmtt` 437. After: 360 on all of those plus `/`, `/teams`, `/tournaments`, `/discover`, `/org/gay_bois`, three tournament pages and their `/stats`.
- `npx tsc --noEmit`, `npx eslint` on changed files, `npm test` (89 passed): clean.

**Incomplete / known limitations / bugs**

- Signed-in-only pages (manage screens, share studio) got the same fix but weren't measured.

## 2026-12-18: Symmetric match header on mobile

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- Match page header (`/matches/[id]`) rebuilt as a two-row grid: badges and score, then names and status chips. The sides are `minmax(0,1fr)`, so they're always equal width.
- Fixes on phones: the score is now centred (`justify-center` was missing); badges line up when one team name wraps and the other doesn't; FULL TIME / CONFIRMED stack under the score instead of side by side, so the middle column no longer squeezes the sides or wraps "FULL TIME"; badges are 72px on phones (96px from `sm`) so they fit their column; long unbroken team names wrap instead of overflowing.

**Key files / modules**

- `src/app/(site)/matches/[id]/page.tsx` (`Side` split into `SideBadge` and `SideName`; the badge link is `aria-hidden` and not focusable, so each team is one tab stop)

**Database changes**

- None.

**Tests run and outcomes**

- Screenshots at 360px (dark mode, `next dev`, demo DB) of four Fred Again.. FC matches: symmetric, page width 360.
- `npx tsc --noEmit`, `npx eslint`, `npm test` (89 passed): clean.

**Incomplete / known limitations / bugs**

- Not checked with double-digit scores, where the wider score narrows the side columns.

## 2026-12-18: Share card pages couldn't be scrolled on phones

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- The share studio preview canvas (match, player and tournament-award share pages) always had `touch-action: none` so a photo can be dragged inside the card. On a phone the preview fills most of the screen, so swipes landing on it didn't scroll and the format/background/share controls below were hard to reach. `touch-none` now applies only when a photo is loaded (the only time dragging does anything).
- Preview capped at 55vh on phones (70vh from `sm`), so the controls start closer to the fold and there's margin to scroll from when a photo is loaded.

**Key files / modules**

- `src/features/share/studio.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- Headless Chromium at 360×780 with touch, `/share/tournament/king-s-league-2026/golden-boot`, CDP touch swipe up starting on the preview. Before: `scrollY` 0. After: `scrollY` 445.
- `npx tsc --noEmit`, `npx eslint`, `npm test` (89 passed): clean.

**Incomplete / known limitations / bugs**

- With a photo loaded, swipes on the preview still move the photo rather than the page (by design). The page scrolls from the margins around the preview.

## 2026-12-18: Match share card: score overlapping team names

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- The score on the match share card (both Story and Feed) was drawn at 300px with its baseline 80px below the card's middle, so its top rose past the team names (baseline 110px above the middle) and overlapped them. It's now placed from its measured height (`actualBoundingBoxAscent`) 56px below the names, is shrunk to fit the card width for long scores, and is 260px in Feed. Pens and scorer lines follow from wherever the score ends.
- Badges whose colour is close to the card background (e.g. near-black teams on the Ink template) now get an outline; before, only the floating letters showed.

**Key files / modules**

- `src/features/share/render.ts`

**Database changes**

- None.

**Tests run and outcomes**

- Rendered the share canvas via headless Chromium for the two King's League 2026 semi-finals (TridentCF 1–0 Stoberi FC 2; BFC 0–0 Fire Fire, pens 4–3) in Feed and Story, and inspected the PNGs: no overlap, pens line clear, dark badges outlined.
- `npx tsc --noEmit`, `npx eslint`, `npm test` (89 passed): clean.

**Incomplete / known limitations / bugs**

- Double-digit scores not rendered; the shrink-to-fit is untested on real data.

## 2026-12-19: Crop and zoom editor for profile photos and team logos

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- Picking a profile photo or team logo now opens an "Adjust photo" / "Adjust logo" dialog instead of auto-cropping. You can drag to position it, zoom with the slider, +/- buttons, mouse wheel or pinch, or use arrow keys and +/- when the stage has focus. The frame is a circle for photos and the badge's rounded square for logos, and the area outside it shows dimmed. Live previews use the real `Avatar` / `TeamBadge` components at lg/md/sm.
- Photos (`cover`) always fill the frame (zoom 1–4×, panning stops at the edges). Logos (`contain`) start fully visible on a transparent square, as before. They can be shrunk to 0.3× for more padding or zoomed in until a wide crest fills the badge.
- A new **Adjust** button re-opens the editor on the saved image. It is fetched back from storage, so it re-crops the 512px version, not the original.
- Output is unchanged: a 512px square WebP made on the device, uploaded to `v2-avatars`.

**Key files / modules**

- `src/features/identity/crop.ts` (+ `crop.test.ts`): pure crop geometry (layout, clamping, zoom about a point).
- `src/features/identity/image-cropper.tsx`: the dialog and `renderCrop`.
- `src/features/identity/photo-upload.tsx`: opens the editor and adds Adjust; the old `toAvatarBlob` was removed.
- `tests/e2e/profile-photo.spec.ts`, `tests/e2e/team-logo.spec.ts`: go through the editor. The logo spec checks that an untouched wide logo keeps a transparent corner and that Adjust + zoom-in fills it.

**Database changes**

- None.

**Tests run and outcomes**

- `npx playwright test profile-photo team-logo`: 2 passed (local Supabase).
- Temporary screenshot spec (not committed), desktop 1280 and Pixel 7: drag and zoom in the dialog work, no horizontal overflow (scrollWidth = viewport).
- `npx tsc --noEmit`, `npx eslint .`, `npx prettier --check src tests`, `npm test` (95 passed): clean.

**Incomplete / known limitations / bugs**

- Pinch zoom was not tested on a real touch device; only mouse drag, buttons and keyboard ran in automated tests.
- Adjust works from the stored 512px image, so zooming far into an already-cropped photo loses sharpness. Keeping originals would need a second stored file.
- `TeamBadge` still adds 8% inner padding around logos, so a logo zoomed to fill the frame still sits slightly inside the badge. The previews show this accurately.

## 2026-12-19: Name the player on "Unknown player" events from the timeline

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- In a match's **Match events** list, scorekeepers now see "Unknown player" as a button: dashed underline, plus a pencil icon from `sm` up; phones show just "Unknown". Tapping it opens a dialog ("Who scored?", "Who was booked?", …) to pick the player from that team's active roster, plus an assist for goals. Save fills in that exact event. Score, minute and place in the list stay the same.
- Works on any unknown-player event except player of the match, while the match is live or finished. Not offered on locked results. A concluded tournament refuses on save with the usual message.
- Timeline rows use `minmax(0,1fr)` columns, so a long name can't push the minute pill off-centre. This was already slightly off on phones before.

**Key files / modules**

- `supabase/migrations/20261219120000_set_event_player.sql`: `v2.set_event_player` (see DATABASE_CHANGELOG).
- `src/features/matches/actions.ts`: `setEventPlayer`.
- `src/features/matches/components.tsx`: `UnknownPlayerPicker`.
- `src/app/(site)/matches/[id]/page.tsx`: timeline uses it and gets the rosters.
- `src/lib/supabase/database.types.ts`: regenerated.
- `supabase/tests/database/10_set_event_player.test.sql`, `tests/e2e/event-player.spec.ts`.

**Database changes**

- New function `v2.set_event_player`. Applied to local only, **not yet to the shared demo project**.

**Tests run and outcomes**

- `supabase test db`: `10_set_event_player` 14/14 ok; 00, 05–09 ok. 01–04 failed on this local DB because it holds leftover e2e data (e.g. "anon can read public actors" expects 3, got 1002). The failures are unrelated to this change; a `db reset` was not run to keep the local data.
- `npx playwright test event-player feedback.spec dark-mode`: all passed. Plus a temporary dark-mode Pixel 7 run of the new flow, with screenshots checked: names truncate and minute pills are centred.
- `npx tsc --noEmit`, `npx eslint .`, `npx prettier --check`, `npm test` (95 passed): clean.

**Incomplete / known limitations / bugs**

- Only fills in an unknown player. Changing an already-named player still means removing the event and logging it again.
- An own goal is named from the conceding team's roster (the team the event belongs to). You can't turn an unknown goal into an opponent's own goal here.
- Unknown goals created together (e.g. from a friendly's score) share a `created_at`, so their order among themselves isn't fixed, before and after this change.
- KI-155 (axe target-size on the status buttons, mobile) found while testing.

## 2026-12-19: KI-155 checked: not a bug

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- No code change. Investigated the axe `target-size` failure on the scorekeeper status buttons (mobile).

**Tests run and outcomes**

- Temporary Pixel 7 probe (deleted afterwards) on a fresh friendly. axe with `wcag22aa` passed with the page at the top, with the status buttons centred, with them scrolled under the header, and at the bottom.
- Sweep of `target-size` every 24px of scroll from 0 to 1200: one hit, at scrollY 840. There the 4th button ("Postponed") was at top ≈ 20px, almost all behind the 64px sticky header. Visible buttons are 36px tall with 8px gaps.

**Incomplete / known limitations / bugs**

- KI-155 closed as not a bug. Future mobile axe runs (KI-107) should avoid content under the sticky header and bottom tab bar.

## 2026-12-19: Friendly reminders; profile stats = verified + confirmed only

**Phase:** pilot readiness · **Branch:** `v2`

**Implemented / changed**

- **How confirmations reach the other team (unchanged, documented):** logging or resubmitting a friendly against a team on The Scout sends a `friendly_confirm` notification to that team's admins. They see it on the bell, in the inbox, and in the inbox's "to confirm" list, then confirm or dispute on the match page. In-app only (KI-157).
- **Reminder button:** on a pending friendly, the logging team's admins see "Waiting for X to confirm. Their admins got a notification." with **Send reminder** once 24h have passed since the last ask, or "Next reminder possible <time>" before that. The reminder shows in the other team's inbox as "Reminder from …: please confirm or dispute the friendly result." The limits are enforced in the DB (see DATABASE_CHANGELOG 0017).
- **Profile stats:** the Verified / Confirmed / Pending tabs are gone. Goals, assists and cards on the profile header, the "Match record" box and the player share card now count only verified tournament results plus friendlies confirmed by the other team. The `?stats=` URL parameter was removed. The "Involved" match list still shows every match, with trust chips.

**Key files / modules**

- `supabase/migrations/20261219130000_friendly_reminders.sql`, `supabase/tests/database/11_friendly_reminders.test.sql`
- `src/features/notifications/actions.ts` (`remindFriendly`), `src/app/(site)/notifications/page.tsx` (reminder text), `src/app/(site)/matches/[id]/page.tsx` (button)
- `src/features/identity/queries.ts` (`getPersonCareerTotals` → one total; `StatBucket` / `defaultBucket` removed), `src/app/(site)/u/[handle]/page.tsx`, `src/app/(site)/share/player/[handle]/page.tsx`, `src/features/identity/person-matches.tsx`
- `tests/e2e/friendly-reminder.spec.ts` (new), `tests/e2e/profile-matches.spec.ts` (updated)

**Database changes**

- Migration 0017 (new functions + one notification kind). Local only; not on the demo yet.

**Tests run and outcomes**

- `supabase test db`: `11_friendly_reminders` 11/11 ok. 01–04 still fail on leftover local e2e data, as before.
- `npx playwright test`: 57 passed, 2 skipped (existing `fixme`s). This includes the new reminder spec, which fakes the 24h by backdating `audit.match_log` through `docker exec` psql, and the profile spec, where a pending goal shows 0 and the same player's goal shows 1 after the opponent confirms.
- `npx tsc --noEmit`, `npx eslint .`, `npx prettier --check`, `npm test` (95 passed): clean.

**Incomplete / known limitations / bugs**

- KI-156: unlocked tournament results and friendlies against teams not on The Scout don't count towards profile stats.
- KI-157: reminders are in-app only.
- After sending, the only feedback is the button changing to "Next reminder possible …" (no toast).
- The reminder e2e needs Docker access to the local Supabase DB container (fine locally and in CI's `supabase start`).

## 2026-12-19: Why HYD FC got no reminder; team page "Awaiting confirmation"

**Phase:** pilot readiness · **Branch:** `v2`

**Investigation (demo, read-only public queries)**

- Migrations 0016/0017 are on the demo (anon calls get "permission denied", not "function not found").
- The only pending friendly with HYD FC is ASS FC vs HYD FC (logged 2026-12-10, locked 2026-12-19, still `pending`). It was logged by @omgunjalmtt, who is also the **only** member (owner) of HYD FC's organisation. So both the original `friendly_confirm` and the reminder went to the logger, and `notify()` skips whoever acts. Nobody else could confirm either: the logger can't confirm their own result. The reminder still "succeeded", because the admin check counted the caller. That part was a bug.

**Implemented / changed**

- Migration 0018 (see DATABASE_CHANGELOG): reminders count and notify only people who can actually confirm.
- Match page: when nobody else can confirm, the logger sees "Nobody else runs ‹team› on The Scout, and a result can't be confirmed by whoever logged it, so it stays Pending. Give someone else admin access…". There's no reminder button in that case.
- Match page fix: an admin of both teams who did **not** log the result now gets Confirm / Dispute. The DB already allowed it, but the page hid it.
- Team page: an **Awaiting confirmation** box, shown only to the team's admins. It lists friendlies this team should confirm (with "Confirm or dispute this result", or "You logged this for the other team, so another ‹team› admin has to confirm it") and ones this team logged that are still waiting.

**Key files / modules**

- `supabase/migrations/20261219140000_friendly_confirmers.sql`, `supabase/tests/database/12_friendly_confirmers.test.sql`, `11_friendly_reminders.test.sql`
- `src/app/(site)/matches/[id]/page.tsx`, `src/app/(site)/teams/[slug]/page.tsx`, `src/features/teams/queries.ts` (`getTeamPendingFriendlies`)
- `tests/e2e/friendly-reminder.spec.ts`: a second test covers one person running both teams, including axe in light and dark mode.

**Tests run and outcomes**

- `supabase test db`: 05–12 ok (01–04 fail on leftover local data, as before).
- `npx playwright test`: 58 passed, 2 skipped. `profile-matches` failed once in an earlier partial run: the empty-state text briefly appeared twice during navigation. It passed 3/3 on `--repeat-each 3` and in the full run, so it's flaky.
- The first dark-mode axe run of the new box failed on colour contrast (volt/40 background). Fixed by using the card background with a volt ring; axe now passes in light and dark.
- `npx tsc --noEmit`, `npx eslint .`, `npm test` (95 passed): clean.

**Incomplete / known limitations / bugs**

- To get ASS FC vs HYD FC confirmed on the demo, someone other than @omgunjalmtt must be given admin access to HYD FC (or the result can be left pending / deleted).
- Notifications remain in-app only (KI-157).

## 2026-12-19: Fix crash when using the crop editor's zoom slider

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- The zoom slider in the photo/logo crop editor crashed the app on first use. Its `onChange` read `e.currentTarget.value` inside the `setCrop` updater. React runs that updater later, and by then `currentTarget` is `null`, so it threw. The value is now read before calling `setCrop`. The wheel, drag, pinch and key handlers already read the event first, so they were unaffected.

**Key files / modules**

- `src/features/identity/image-cropper.tsx`
- `tests/e2e/profile-photo.spec.ts`: now drives the slider (fill + arrow key).

**Tests run and outcomes**

- `npx playwright test tests/e2e/profile-photo.spec.ts tests/e2e/team-logo.spec.ts`: 2 passed.
- Same profile-photo test against the old component: failed (timed out on the slider), confirming the test catches the bug.
- `npx tsc --noEmit`, `npx eslint` on the changed files: clean.

## 2026-12-19: "No connection" page shown while online

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Cause**

- In production the service worker answered every full page load with `fetch(request).catch(() => offline page)`. Any single failed fetch (connection reset, Wi-Fi ↔ mobile handover, a dropped HTTP/2 connection) showed "No connection", even with working internet. The page never recovered on its own: it needed a manual reload. In-app link clicks don't go through this path; only full loads and refreshes do.

**Implemented / changed**

- `public/sw.js`: a failed page load is retried once after 400 ms before falling back to the offline page. Cache renamed `scout-static-v3` so the new offline page is cached on update.
- `src/app/offline/page.tsx`: a **Try again** button, and an automatic reload when the browser reports it's back online. Both reload the original URL. They use a plain inline script because the cached HTML may outlive its build's JS chunks.

**Tests run and outcomes**

- New `tests/e2e/service-worker.spec.ts` (production build, real service worker): one aborted page load → page loads normally; every load aborted → offline page at the original URL, and Try again recovers. 2 passed. The PWA basics test also passes.
- The retry test against the old `sw.js`: failed (offline page shown after one aborted request), which reproduces the reported bug.
- `npx tsc --noEmit`, eslint on changed files: clean.

**Incomplete / known limitations / bugs**

- Users who already have the old service worker get the fix the next time the browser checks for an update (on a page load), not instantly.
- If the network fails twice in a row within 400 ms, the offline page still shows, but now it recovers by itself when the browser reports it's back online, or with Try again.

## 2026-12-19: Match photos

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- A **Photos** section on the match page: a grid of thumbnails that open in a full-size viewer (previous/next buttons and arrow keys, caption, who posted it and when).
- **Adding (decided 2026-12-19):** active squad members of either team, the match's scorers and organisers, and admins of either team, at any time. You can pick several at once and give each an optional caption (≤ 140 chars). A match holds at most 30.
- **Removing:** the uploader, or a moderator (organisers/scorers of the match, admins of either team).
- Photos are resized on the device: ≤ 1600px for the viewer plus a ≤ 480px thumbnail for the grid, WebP, or JPEG where the browser can't encode WebP (older Safari). The files go straight to storage; a server action then saves the rows, and removes the uploaded files again if that fails.
- The section is hidden for people who can't add photos when there are none.

**Key files / modules**

- `supabase/migrations/20261219150000_match_photos.sql` (see DATABASE_CHANGELOG), `supabase/tests/database/13_match_photos.test.sql`
- `src/features/matches/match-photos.tsx` (grid, picker + captions, viewer), `actions.ts` (`addMatchPhotos`, `deleteMatchPhoto`), `queries.ts` (`getMatchPhotos`, `getMatchPhotoRights`), `src/lib/match-photos.ts`
- `src/app/(site)/matches/[id]/page.tsx`, `src/lib/supabase/database.types.ts` (regenerated)
- `tests/e2e/match-photos.spec.ts`

**Decisions (and why)**

- A separate thumbnail file per photo: image transformations are off locally and a paid feature on hosted Supabase, and 30 full-size photos would be several MB on a phone.
- Storage paths are `<match>/<uploader>/<timestamp>`, so storage policies can check both the match and the uploader from the name alone.

**Database changes**

- Migration `20261219150000_match_photos.sql` (applied to: v2-local).

**Tests run and outcomes**

- `supabase test db`: 05–13 ok, including the new 13 (17 checks: rights, adding, folder rule, path under the match, storage upload rules, malformed path, public read, delete rules, 30 limit). 01–04 fail on leftover local data, as before.
- `npx playwright test`: 61 passed, 2 skipped. The new test adds two photos with a caption, views them, removes one, and checks that a signed-in fan sees the album with no add or remove. It runs axe on the page with photos.
- After the e2e run, the local bucket held exactly the files of the remaining photo (2 objects, 0 orphans), so removing a photo deletes its files.
- `npx tsc --noEmit`, `npx eslint .`, `npm test` (95 passed): clean.

**Incomplete / known limitations / bugs**

- Not on the demo yet (KI-159). Deleting a match leaves its photo files in storage (KI-158).
- No reporting/flagging of photos beyond moderators removing them, and no notifications when photos are added.
- The JPEG fallback path for browsers without WebP encoding wasn't exercised (tests run in Chrome).

## 2026-12-19: Roster claims on the team page; @handle suggestions everywhere

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- **Why a claimed player didn't link from the team page:** a "This is me" claim only links the roster name to the profile once a team admin approves it, and approving was only possible from a box at the top of the Manage page. The `claim_request` notification didn't link there. On the demo data, one claim ("Jasjot") was still pending; every approved claim already linked correctly (checked with a REST query on `team_memberships` + embedded profile).
- Team page: admins now see "@claimant says this is them" with **Approve** / **Reject** on the squad or staff card itself. Other viewers are unchanged (the claimant still sees "Claim pending").
- `claim_request` notification now links to the team's Manage page.
- New `SuggestField` (`src/ui/form.tsx`): a combobox that suggests real accounts (or teams) as you type, with avatar, name and @handle, keyboard navigation (↑/↓, Enter picks without submitting, Esc) and a "nobody matches" message. It replaces the native `<datalist>`, which hid every suggestion once you typed "@" (browsers filter options by the typed text, and no handle starts with "@") and looked different per browser.
- Used for every @handle field: team invite, team admin access, organisation members, tournament staff; and the two team pickers (invite team to tournament, friendly opponent).
- `searchPeople` / `searchTeams` return avatar/badge info, search from the first character (was 2), and list handle-prefix matches first.

**Key files / modules**

- `src/ui/form.tsx` (`SuggestField`), `src/features/notifications/actions.ts` (`Suggestion`, `searchPeople`, `searchTeams`)
- `src/features/notifications/components.tsx`, `src/features/teams/components.tsx`, `src/features/orgs/components.tsx`, `src/features/competitions/components.tsx`
- `src/app/(site)/teams/[slug]/page.tsx` (`ClaimControl`), `src/app/(site)/notifications/page.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, `npm run lint`, `npm test` (95 passed), `npm run build`: clean.
- The people search filter (`handle ilike 's%' or display_name ilike '%s%'`, ordered, limit 8) returned real accounts from the demo project via REST.
- Not exercised in a browser yet: the dropdown and the inline Approve/Reject have no e2e test.

**Incomplete / known limitations / bugs**

- Suggestions don't hide people who are already on the roster / already admins; the server still rejects those with its usual error.
- Approving from the team page still needs the claimant to be who they say; there's no proof step beyond the admin's judgement (as before).

## 2026-12-19: Team logos on share cards

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- Share cards never drew uploaded team logos: every badge was a coloured monogram. Now the match card (both teams), the tournament award cards (team awards and single-player awards) and the player card (current team, new badge above the name) draw the logo on a white tile, kept whole like the on-site `TeamBadge`. Teams without a logo, or whose logo fails to load, keep the monogram.
- Logos are fetched as blobs and turned into bitmaps (`loadLogos`), and the studio waits for them before the first render, so the PNG that Share sends includes them. Storage serves public files with `Access-Control-Allow-Origin: *` (checked with curl), so the canvas isn't tainted and export still works.

**Key files / modules**

- `src/features/share/render.ts` (`CardBadge`, `cardLogos`, `loadLogos`, `drawBadge`), `studio.tsx`, `awards.ts`
- `src/app/(site)/share/match/[id]/page.tsx`, `src/app/(site)/share/player/[handle]/page.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, `npm run lint`, `npm test` (95 passed), `npm run build`: clean.
- Production build (`next start`) + Chrome via Playwright on demo data: the match card for TridentCF v BFC and the player card for @saigunjal2727 rendered with TridentCF's logo and BFC's monogram, and `canvas.toDataURL()` exported both (so no tainted canvas).
- The award cards weren't opened in a browser (same drawing code, data checked to include `logo_path`).
- Side note: under `next dev`, headless Chrome reloads every page in a loop here (also `/teams`), so the check used a production build.

**Incomplete / known limitations / bugs**

- No automated test for the card images.

## 2026-12-19: Tournament Stats boards: label the numbers

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User feedback: on a tournament's Stats tab the leader's big number (e.g. Sai Gunjal's 5 in King's League) sat unlabelled on the left, and the other rows showed bare numbers, so it wasn't clear they were goals.
- The leader block now reads "Leader · name · team" with the number on the right and its unit ("Goals") under it. Each board gets a "Player … Goals / Assists / Cards" column header, so every number says what it counts.

**Key files / modules**

- `src/app/(site)/tournaments/[slug]/stats/page.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, `npm run lint`, `npm run build`: clean.
- Production build + Chrome (Playwright) screenshot of `/tournaments/king-s-league-2026/stats` at 400px wide: leader "5 GOALS", header "PLAYER … GOALS", rows 1/1/1.
- Follow-up (same day): the Assists board got the same leader block. Screenshot: "Leader #52 Uttiyo · TridentCF · 2 ASSISTS", header "PLAYER … ASSISTS". `npx tsc --noEmit`, eslint and `npm run build` clean.

**Incomplete / known limitations / bugs**

- None known.

## 2026-12-19: Home: "Latest results" feed with photos

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- The home page (social flag off) is now a feed of finished results, newest first, like a social app's feed. It uses patterns social apps rely on to keep a feed from flooding:
  - **Relevance sets the size.** A full post (big scoreline, named goalscorers, photos) goes to matches that have photos or involve the viewer's teams or tournaments. Everything else is a compact row in a **round-up**: one post per tournament session (matches finished within 12 h of each other), and one for other people's friendlies. This is the same idea as Strava grouping activities or "X and 4 others".
  - **Photos as a swipeable carousel** (scroll-snap, counter "1/3", dots, arrows on desktop hover). Every slide uses the first photo's shape, clamped between 4:5 and 1.91:1 so one tall photo can't take over. Up to 10 photos are shown. If the album has more, a final "+N more" slide links to the album on the match page. Images load lazily, with a thumbnail/full `srcset`.
  - **Collapsing:** scorers show 3 per side, then "+N more". Round-ups show 3 rows, then a native "Show N more results" toggle. Goals logged without a scorer are left out, since the score already covers them.
  - **"You're all caught up" divider** before the first post older than 7 days. Paging uses "Show older results" (24 matches per page, cursor on `finalized_at`). Void results are hidden.
  - **Everyone / My teams** filter (`?results=mine`). It appears only for someone who has teams (squad or org) or staffs a tournament.
- "Your teams" is now a story-style strip of badges above the feed, with a "New" tile. "Your tournaments" moved to the sidebar. The social-on home page is unchanged.

**Key files / modules**

- `src/features/matches/results-feed.ts` (+ `.test.ts`): pure grouping and divider logic
- `src/features/matches/queries.ts`: `getLatestResults`, `getMyFeedScope`
- `src/features/matches/result-post.tsx`, `src/features/matches/photo-carousel.tsx`
- `src/app/(site)/page.tsx`

**Database changes**

- None (reads `matches.finalized_at`, `match_photos`, `match_events`).

**Tests run and outcomes**

- `npx tsc --noEmit`, `npm run lint`: clean. `npm test`: 101 passed (6 new in `results-feed.test.ts`).
- Throwaway Playwright script (not committed) against `next dev` with the social flag off and the local Supabase stack, in Chrome. It signed up, created two teams, logged a 3–2 friendly, added 3 photos (one with a caption), then checked the home page. The match showed as a full post with carousel "1/3", and Next moved it to "2/3". 15 other friendlies folded into one round-up, and "Show 12 more results" expanded it. "My teams" showed exactly 1 post. "Show older results" loaded a second page. Desktop and 412px mobile screenshots looked right.
- `npm run test:e2e` (production build, social flag on, local Supabase): 60 passed, 2 skipped, 1 failed. The failure was `friendly-reminder.spec.ts:75`: the "Waiting for confirmation" list was still showing on the team page right after the opponent confirmed. That code isn't touched by this change. Rerunning the spec alone (`--repeat-each=3`) gave 6/6 passed, so it looks like a timing flake (KI-161).

**Incomplete / known limitations / bugs**

- See KI-160 (no committed e2e test, no `finalized_at` index, page breaks can split a round-up).

## 2026-12-19: Fix flaky friendly-reminder e2e test (KI-161)

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- **Cause:** after clicking "Confirm result", the test waited for that button to be gone. While a server action runs, `ActionButton` replaces its label with a spinner, and this button has no `pendingLabel`, so no button is named "Confirm result" during the request. The wait therefore passed before the confirm was saved, and the logging side could reload too early and still see "Waiting for confirmation".
- **Fix:** wait for the whole "Confirm result" section to disappear. That only happens after the server re-renders the page with the confirm saved. `profile-matches.spec.ts` had the same race (it opened the profile straight after the click) and got the same fix.
- The reminder test now has a 60s timeout (it took 29.4s in a full run, close to the 30s default; under `--repeat-each=5` it hit the limit).

**Key files / modules**

- `tests/e2e/friendly-reminder.spec.ts`, `tests/e2e/profile-matches.spec.ts`

**Database changes**

- None.

**Tests run and outcomes**

- `npx playwright test friendly-reminder.spec.ts profile-matches.spec.ts --repeat-each=5`: 15 passed. An earlier run with only the race fix had 4 failures, all "Test timeout of 30000ms exceeded", which led to the 60s budget.
- `npm run test:e2e`: 61 passed, 2 skipped.
- `eslint tests/e2e`, `prettier --check tests/e2e`: clean.

**Incomplete / known limitations / bugs**

- `ActionButton` with no `pendingLabel` has no accessible name while pending (spinner only). This is the product-side root of the test race; not changed here.

## 2026-12-19: Results feed: scorers under the team they scored for

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User feedback (phone screenshot): in a 0–1 result the away team's scorer showed on the left, under the home team, which read as if they'd scored for the home side. The two scorer lists sat in a two-column grid. With no home scorers, the home list rendered nothing, so the away list moved into the first (left) column.
- Each team's scorers are now listed inside that team's own column, under its badge and name, with a ⚽ marker on each line. An empty side can no longer shift the other side across. The scoreboard is top-aligned, and the score block matches the badge height, so it stays level whatever sits below.
- The match link's accessible name now includes the scorers ("Goals for Bolton Boys: Om G."). Before, its `aria-label` hid them from screen readers.

**Key files / modules**

- `src/features/matches/result-post.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, eslint on `src/features/matches`: clean. `npm test`: all passed.
- Throwaway Playwright script against a social-off `next dev` and the local stack, in Chrome. It logged a 0–1 friendly as the away team and had "Om G" (#9) score for the away side. The feed post put "Om G" in the away column, not the home column. Screenshot checked at 390px in dark mode.

**Incomplete / known limitations / bugs**

- Still no committed e2e test for the social-off home feed (KI-160).

## 2026-12-19: Match events stay hidden until kick-off

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User feedback (screenshot, demo site): a visitor could see goals and "Pens 0–0" on a match that was still scheduled. The match page showed every non-voided event whatever the match status.
- New `isPlayed(status)` helper (`live` or `finished`) in `src/lib/sports/types.ts`.
- Match page: when the match isn't live or finished, events are only loaded for the match's scorers or organisers (`getMatchPermission`). Visitors see "Kick-off hasn't happened yet. Goals and cards show here once the match is live." Postponed and cancelled matches get their own message. If staff can see events on an unplayed match, a note says they're hidden from everyone else, so the events can be cleaned up. The shoot-out line now only shows when the score does.
- Share card (`/share/match/[id]`) redirects to the match page unless the match is live or finished.
- Photos are unchanged: they can be posted before kick-off by design.
- Stats (team, tournament, player) already counted live/finished matches only, so they needed no change.

**Key files / modules**

- `src/app/(site)/matches/[id]/page.tsx`, `src/app/(site)/share/match/[id]/page.tsx`, `src/lib/sports/types.ts`

**Database changes**

- None. The `match_events` public read policy is unchanged (KI-162).

**Tests run and outcomes**

- `npm run typecheck`, eslint on the changed folders, `prettier --check` on the changed files: clean. `npm test`: 101 passed.
- Manual check against the local stack (`next dev` on the local Supabase). One finished match with 3 events was set to `scheduled` with triggers off, to copy the demo data. As a signed-out visitor, its page showed the kick-off message and no event list, and `/share/match/<id>` returned 307 to the match page. A finished match still showed its event list. The match was then set back to `finished`.

**Incomplete / known limitations / bugs**

- The scorer's view of an unplayed match with events (the note above the list) was not checked in a browser. That needs a signed-in scorer.
- No committed e2e test for this.
- KI-162: the DB still returns those events to direct API reads, and the demo data still has the stale rows.

## 2026-12-19: Home page: greeting, team strip and results line up

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User feedback (desktop screenshot, social off): the home page looked disorganised.
  - "Latest results" was capped at `max-w-xl` and centred, while the greeting and team strip above it started at the column's left edge, so the feed sat indented on desktop. On phones the column is narrower than the cap, so they lined up there.
  - Team strip: each slot was 64px but a badge with its padding and ring is 72px. On desktop the strip has no side padding, so the first badge's ring was cut off at the left edge.
- The whole left column (greeting, team strip, feed) is now one centred `max-w-xl` column. Strip slots are `w-[4.5rem]`, and the strip has 4px of vertical padding so rings aren't clipped by its scroll container.

**Key files / modules**

- `src/app/(site)/page.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- `npm run typecheck`, eslint and `prettier --check` on the file: clean.
- Throwaway Playwright script against a social-off `next dev` on the local stack, in Chrome, dark mode. It signed up a user and created 3 teams. At 1420×900 and 390×844, the greeting, first team slot and "Latest results" heading had the same left x (246px and 16px), with no horizontal page overflow. Screenshots at both sizes checked: rings complete, feed aligned.

**Incomplete / known limitations / bugs**

- No committed e2e test for this layout.

## 2026-12-19: Team logos as flat tiles, with a background choice

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User feedback: uploaded team logos looked poor. Reproduced locally with five sample logos, in light and dark mode. Logos were shrunk by 8% onto a tile that took its colour from the theme (white in light mode, dark grey in dark mode). As a result:
  - white logos vanished in light mode, and dark crests nearly vanished in dark mode;
  - logos with their own black or white background showed as a box inside a differently coloured tile;
  - empty margins in the file plus our padding made some crests tiny;
  - team photos were shrunk and framed.
- New uploads are saved as a flat 512px PNG tile, and the app shows them edge to edge:
  - The crop editor trims a logo's empty transparent margins on load. A transparent logo starts at 76% of the tile, so every crest starts the same size; a logo with an opaque edge (its own background, or a photo) starts at full size.
  - New "Background" choice in the editor: Auto / White / Black / Team colour, with a live preview. The stage and the preview badges show the chosen colour. Auto uses the logo's own edge colour when it has one; otherwise white, or near-black for a light logo.
  - The image is flattened onto that colour and saved as PNG (lossless, so crest edges stay crisp).
- How a stored logo is drawn depends on its extension (`isTileLogo` in `src/lib/avatar.ts`): `.png` is a new flat tile, shown edge to edge by `TeamBadge` and the share-card renderer. Older `.webp` logos keep the old padded look until an admin re-saves them ("Adjust" → Save). No schema change: `teams_logo_path_check` already allows `.png`. `setTeamLogo` now accepts `.webp` or `.png`.
- Profile photos are unchanged (WebP; the file name is still chosen by upload kind).

**Key files / modules**

- `src/features/identity/logo.ts` (+ `logo.test.ts`), `src/features/identity/image-cropper.tsx`, `src/features/identity/photo-upload.tsx`, `src/ui/team-badge.tsx`, `src/lib/avatar.ts`, `src/features/share/render.ts`, `src/features/teams/actions.ts`

**Database changes**

- None.

**Tests run and outcomes**

- `npm run typecheck`, eslint on `src/features src/ui src/lib`: clean. `npm test`: 106 passed (5 new in `logo.test.ts`: trim and background for a dark transparent crest, a white wordmark, a logo with its own background, explicit choices, an empty image).
- Throwaway Playwright script against a social-off `next dev` on the local stack, in Chrome. It uploaded three sample logos through the team manage page with "Auto": a transparent navy crest, a transparent white wordmark, and a logo on a solid black square. Each save showed "Logo updated." Home page screenshots in dark and light mode: the navy crest on white, the wordmark on near-black and the black-square logo filled its tile; all were the same size and readable in both themes. Editor screenshot checked: background chips, stage colour and previews.
- `tests/e2e/team-logo.spec.ts` updated for the new behaviour: the letterbox takes the picked background (White → opaque white corner, was transparent), zooming in still fills with the logo, and the saved path ends `.png`. `npx playwright test team-logo.spec.ts a11y.spec.ts`: 8 passed (fresh production build).

**Incomplete / known limitations / bugs**

- Share card with a PNG tile logo not checked visually.
- Logos uploaded before this change keep the old look until re-saved.
- A photo used as a logo at a non-square aspect gets its edge colour (averaged) in the side bars until zoomed in to fill.

## 2026-12-19: Feed photos: scrolling, captions, size

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User feedback (phone):
  - Swiping the home page over a feed photo dragged the photo instead of scrolling the page.
  - Photo captions looked bad.
  - Feed photos were too big and lost quality.
- Scrolling (`src/features/matches/photo-carousel.tsx`):
  - The photo strip only scrolls sideways (`overflow-y: hidden`; before, `overflow-x: auto` made it `overflow-y: auto` too).
  - A single photo is no longer a scroll container at all.
  - Images have native drag and the long-press callout turned off (`draggable={false}`, `-webkit-user-drag: none`, `-webkit-touch-callout: none`, no selection). A long-press-then-move could otherwise pick the photo up.
- Captions: the overlay used `from-ink/70` and `text-white`, which swap in dark mode. The result was a white fade with dark text over the photo. The caption of the current photo now sits under the photo in the page's own colours. The "2/3" counter and the arrows use `.theme-fixed`, so they stay dark and white in both themes. The current-photo dot used `bg-ink`, which the dark-mode rule pins to the light palette (dark on the dark card); it's now `bg-ink/90`.
- Size:
  - Feed photos are at most square (portrait photos were up to 4:5).
  - The home column is `max-w-[32rem]` (was `max-w-xl`), so a desktop feed photo is about 490px wide, close to Instagram's 470px.
  - The `srcset` gives the thumbnail's and full image's real widths, not "480w" and "1600w"; the stored sizes are long edges, so portrait widths were overstated.
  - `sizes` follows the 32rem column and allows for object-cover enlarging a wide photo, so the browser picks the full image when the thumbnail would be upscaled.

**Key files / modules**

- `src/features/matches/photo-carousel.tsx`, `src/app/(site)/page.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- `npm run typecheck`, eslint on `src/features/matches` and the home page: clean.
- Throwaway Playwright script, Pixel 7 emulation in Chrome, social-off `next dev` on the local stack, with a 3-photo post set up for the test.
  - CDP touch swipes starting on the photo, straight up and diagonally (40px sideways over 240px up), scrolled the page by about 500px with the strip unmoved.
  - That was also true before the change in this Chrome emulation, so the original drag wasn't reproduced. WebKit (iOS Safari) isn't installed here.
  - Strip computed `overflow-y` is now `hidden` (was `auto`).
- Screenshots, mobile dark and light and desktop dark: the caption is readable under the photo, the counter is dark with white text, the photo is 486×365 on desktop, and the active dot shows in dark mode.
- `npx playwright test match-photos.spec.ts a11y.spec.ts`: 8 passed.

**Incomplete / known limitations / bugs**

- The original touch drag wasn't reproduced. The fixes cover its likely causes but are unconfirmed on a real phone, especially iOS Safari.
- No committed e2e test for the home feed carousel.

## 2026-12-19: Match photos: feed-crop preview and Adjust before posting

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User request: show the feed crop while uploading, and let each photo be adjusted, not just uploaded.
- The "Add photos" dialog shows each picked photo in the feed frame. The frame comes from the album's first photo, or the first picked photo if the album is empty, between square and 1.91:1, as `PhotoCarousel` does. `feedFrameRatio()` in `src/lib/match-photos.ts` is the one rule.
- Each photo has an **Adjust** button. It opens the existing crop editor (`ImageCropper`, new kind `post`) with a frame of the feed's shape: drag, pinch, wheel, slider or keys. On Save, the dialog shows the adjusted crop and says "Adjusted". Without adjusting, a photo shows centred, with "Top and bottom / Sides trimmed in the feed" when less than 90% fits.
- **Photos are now posted as framed** (Instagram-style), not whole: the crop is drawn on the device and stored at ≤1600px on the long edge, never upscaled, with its ≤480px thumbnail as before. Feed, album and viewer all show the posted crop. Photos posted before this keep their full image.
- Crop geometry (`src/features/identity/crop.ts`) now takes an optional frame `aspect` (default 1, so profile photos and logos are unchanged). `image-cropper.tsx` exports `drawCrop`/`frameSize`, takes `aspect` and `initialCrop` (re-adjusting starts where you left it), and `onConfirm` also returns the crop.
- Picked photos' sizes are read from the preview image when it loads (EXIF orientation applied). Updates to the picked list work from the latest state, so previews that load together don't overwrite each other. "Post" waits until the frame is known. If the frame changes (the first picked photo is removed from an empty album), earlier adjustments are dropped, and those photos go back to centred.

**Key files / modules**

- `src/features/matches/match-photos.tsx`, `src/features/matches/photo-carousel.tsx`, `src/lib/match-photos.ts`, `src/features/identity/crop.ts` (+ tests), `src/features/identity/image-cropper.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- `npm run typecheck`, eslint on `src/features src/lib`: clean. `npm test`: 108 passed (2 new crop tests for a wide frame: cover fit and panning limits, zoom about a point).
- Throwaway Playwright script against a social-off `next dev` on the local stack, in Chrome, on a match whose album starts with a 1200×900 photo. It picked a 900×1600 portrait, a 2000×800 panorama and a 1600×1200 photo.
  - All previews were 4:3 with the right trim notes.
  - It adjusted the portrait: dragged up 400px, zoomed once. The dialog showed "Adjusted" with the new crop.
  - It posted all three: "3 photos added." The stored sizes were 818×614, 1067×800 and 1600×1200 (all 4:3, none upscaled). The stored portrait showed the lower part, zoomed, as framed in the editor.
  - Editor and dialog screenshots checked in light mode; the dialog also in dark mode.
- `npx playwright test match-photos.spec.ts team-logo.spec.ts profile-photo.spec.ts`: 3 passed.

**Incomplete / known limitations / bugs**

- The whole photo isn't kept: what's posted is the framed crop.
- No committed e2e test for Adjust.

## 2026-12-19: Home page: even team tiles, feed and sidebar as one centred pair

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User feedback (desktop screenshot): the home page looked cluttered and uneven, and the team with an uploaded logo (SFC) had a taller ring than the monogram teams.
- Team strip: the yellow ring was an inline `<span>`. A monogram badge sits on the line by its text, but an image badge sits on the baseline, so the line, and the ring with it, gained descender space below image logos (ring 72×78 against about 68×68, label lower). The ring is now a block (`flex`) box: every tile is 68×68 and the labels line up. `TeamBadge` tile images are `block` too.
- Layout: the feed column (32rem) was centred in a 1152px-wide area, while the sidebar hugged the right edge, so the feed floated in the middle. The page is now a `max-w-[57rem]` grid of `32rem + 320px`, centred: the feed and sidebar sit together 32px apart. Below `lg`, the sidebar is as wide as the feed. The social-on "Feed" column uses the same width.
- Section headings: "Latest results" is now `text-xl`, like "Your tournaments" and "Live now".

**Key files / modules**

- `src/app/(site)/page.tsx`, `src/ui/team-badge.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- `npm run typecheck`, eslint on the home page and `src/ui`: clean.
- Throwaway Playwright script against a social-off `next dev` on the local stack, in Chrome, dark mode, with a user whose teams have logos, legacy and new. Before: all image-logo rings measured 68×75 by the ring span, and the screenshot showed them taller than wide. After: every ring, logos and "New" alike, is 68×68 with labels at the same height, at 1420px and on Pixel 7. Desktop: the feed starts at x=278 and the sidebar at x=822 (a centred 864px pair). Screenshots checked at both sizes.
- `npx playwright test feedback.spec.ts mobile.spec.ts a11y.spec.ts team-logo.spec.ts`: 14 passed.

**Incomplete / known limitations / bugs**

- The header still spans the full 72rem; the content below is narrower by design (as on Instagram).

## 2026-12-19: Discover: suggestions while typing, Clubs tab removed

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User request: show suggestions as you type in the Discover search box, and remove Clubs from Discover if a club isn't different from a team.
- Suggestions: the search box is now a combobox. After a 180ms pause it shows up to eight matches for the current tab: people (name, @handle, role or position, city), teams (badge, age group, city; pickup sides left out) or tournaments (name, season, location). Click or arrow keys + Enter opens the match. Enter with nothing highlighted still runs the full search, as before. Works signed out, like the page.
- Clubs tab removed. In the data model every team belongs to an organisation (`teams.org_id`). A team made without one gets a hidden "community" organisation of its own, and the Clubs tab already filtered those out. Real clubs (an organisation holding several teams, e.g. first team and U18s) can only be made at `/orgs/new`, which nothing in the app links to. So the tab showed almost nothing useful. Club pages (`/org/<handle>`) stay and are still linked from team and tournament pages.

**Key files / modules**

- `src/features/discover/actions.ts` (new, `discoverSuggestions`), `src/features/discover/search.tsx` (new), `src/app/(site)/discover/page.tsx`, `tests/e2e/identity-social.spec.ts`

**Decisions (and why)**

- A separate public action, not the invite pickers' `searchPeople`/`searchTeams`: those require sign-in and return slugs for form fields, not links.
- Underscores are kept in the search term (the full Discover search already did this): handles use them, and in ILIKE `_` still matches itself. The first version stripped them and the new e2e test caught it (KI-163 notes the same bug in the invite pickers).

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, eslint on the Discover page and `src/features/discover`: clean.
- `npx playwright test identity-social.spec.ts -g discover`: 2 passed, including the new "discover search suggests matches while typing" (no Clubs tab; typing part of a handle shows the person; clicking opens their profile).

**Incomplete / known limitations / bugs**

- Team and tournament suggestions have no e2e test; they were only type-checked.
- Not checked by eye in a browser (no screenshots taken).

## 2026-12-19: Invite pickers: handles with underscores (KI-163)

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- The handle and team pickers (team invites, staff, org admins, access, friendlies) stripped `_` from what was typed, so typing `sid_v4ry` searched for `sidv4ry` and found nobody by handle. `searchTerm` now keeps underscores, like the Discover search.

**Key files / modules**

- `src/features/notifications/actions.ts`, `tests/e2e/phase2.spec.ts`

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, eslint: clean.
- New e2e "invite picker suggests a handle typed with its underscore": failed with the old `searchTerm` (checked by stashing the fix), passes with the fix.
- `npx playwright test phase2.spec.ts football.spec.ts`: 8 passed.

**Incomplete / known limitations / bugs**

- `_` in ILIKE also matches any single character, so a search for `a_b` also suggests `axb`. Harmless for suggestions.

## 2026-12-19: Search suggestions on the Teams and Tournaments pages; suggestion list no longer clipped

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User feedback: the Teams page (top menu) showed no suggestions while typing, and the Tournaments page had no search box.
- Teams page: its search box is now the same `DiscoverSearch` combobox as Discover (scope `teams`). Enter with nothing highlighted still filters the page as before. The full search no longer strips `_` from the term.
- Tournaments page: new search box under the intro, with suggestions. Enter loads `/tournaments?q=…`, which shows one "Results for “…”" section (and hides "Live now"), or "No tournaments found".
- Bug: the dark page headers on Discover, Teams and Tournaments had `overflow-hidden` for their decoration, which also cut the suggestion list off at the header's bottom edge (about 1.5 rows showed on Discover). Only the decoration layer clips now.
- `DiscoverSearch` takes optional `id` and `placeholder`.

**Key files / modules**

- `src/app/(site)/teams/(list)/page.tsx`, `src/app/(site)/tournaments/(list)/page.tsx`, `src/app/(site)/discover/page.tsx`, `src/features/discover/search.tsx`, `tests/e2e/helpers.ts` (`expectListNotClipped`), `tests/e2e/phase2.spec.ts`, `tests/e2e/identity-social.spec.ts`

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, eslint on the changed pages, features and tests: clean.
- New e2e "teams page search suggests teams while typing" and "tournaments page search: suggestions while typing, Enter filters the list": pass. With `overflow-hidden` put back on the Teams header, the Teams test fails on `expectListNotClipped`. The Discover test doesn't catch clipping: its one-result list fits inside the header.
- Screenshots (local stack, 1280px, light mode) of Discover → Teams, the Teams page and the Tournaments page with the list open: the full list hangs below the header.
- `npx playwright test a11y mobile dark-mode football identity-social phase2`: 31 passed.

**Incomplete / known limitations / bugs**

- Not checked on a phone-sized screen by eye (mobile.spec passed).

## 2026-12-19: Search suggestions follow dark mode

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User request: the search suggestion lists (Discover, Teams, Tournaments) should be dark in dark mode. They sit inside the dark page headers, which keep the light palette by design (`.bg-ink` scope reset in `globals.css`), so the list stayed white.
- New `.theme-follow` class in `globals.css`: inside such a scope it puts the dark palette back (dark mode only). The suggestion list uses it, with `text-ink` instead of a fixed near-black.
- Follow-up (same day): the search input is dark too (`theme-follow`, `text-ink`), with a faint `ring-ink/15` edge so it shows on the dark header, and the lime ring on focus. Checked by dark and light screenshots of the Teams header, idle and open; light mode unchanged.

**Key files / modules**

- `src/app/globals.css`, `src/features/discover/search.tsx`

**Database changes**

- None.

**Tests run and outcomes**

- Dark-mode screenshots (throwaway Playwright script, local stack, 1280px) of Discover, Teams and Tournaments with the list open: dark surface `#17191f`, light text, readable sub-lines.
- `npx playwright test dark-mode a11y phase2 identity-social`: 27 passed.

**Incomplete / known limitations / bugs**

- No committed test asserts the list's dark colours.

## 2026-12-19: iOS install popup: step-by-step Add to Home Screen

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User report: on iPhone the "install" popup "does nothing". iOS has no install API for websites (no `beforeinstallprompt`); the only way is Share → Add to Home Screen, done by the person. The popup showed one line of text and no button, so it looked broken.
- iPhone/iPad in a browser (Safari, and Chrome/Edge/Firefox on iOS 16.4+): the popup has a "Show me how" button that opens three steps with the Share and Add-to-Home-Screen icons.
- In-app browsers (Instagram, Facebook, LinkedIn, Snapchat, TikTok, X, WeChat, LINE), which can't add to the Home Screen: the popup says to open the page in Safari first, and how.
- iPadOS (reports itself as a Mac) now counts as iOS when the device has a touch screen.
- Android/desktop Install button unchanged. Manifest, Apple touch icon and `appleWebApp` metadata were already in place.

**Key files / modules**

- `src/features/shell/pwa.tsx`, `tests/e2e/pwa-install.spec.ts` (new)

**Database changes**

- None.

**Tests run and outcomes**

- `npx tsc --noEmit`, eslint: clean.
- New `pwa-install.spec.ts` (Chromium with an iPhone Safari or Instagram user agent, 390×844): steps open, axe passes, dismissal persists across reload; Instagram shows the Safari message and no steps. 2 passed. Screenshot of the open steps checked.
- `npx playwright test mobile a11y service-worker pwa-install`: all passed.

**Incomplete / known limitations / bugs**

- Not tried on a real iPhone or iPad: the tests fake the user agent in Chromium. Safari's Share button position differs by iOS version and settings (bottom bar, top bar, or behind •••); the wording covers both.
- In-app browser detection is by user agent, so apps not on the list get the Safari steps.

## 2026-12-19: CI fix: allow-list the match-photo helpers in the private-function guard

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- The CI job "Database tests and end-to-end tests" had failed on every push to `v2` since `60c9ac8` (match photos). Cause: pgTAP test 9 in `00_foundations.test.sql` fails if any `private` function is executable by `anon`/`authenticated` without being on its allow-list. Migration `20261219150000_match_photos.sql` grants `authenticated` execute on `private.can_add_match_photo(uuid)`, `private.can_moderate_match_photos(uuid)` and `private.match_photo_path_match(text)`, which weren't listed.
- The grants are intended (the `match_photos` and storage policies call these helpers as the signed-in user; anon has no execute), so the three were added to the allow-list. No migration change.

**Key files / modules**

- `supabase/tests/database/00_foundations.test.sql`

**Database changes**

- None.

**Tests run and outcomes**

- `npm run test:db` before the fix: test 9 failed, listing exactly those three functions (same step that fails in CI; found via the GitHub API run/job listing).
- `npx supabase test db` after the fix: PASS (14 files).
- `npm run db:types` then `git diff -- src/lib/supabase/database.types.ts`: no diff, so the CI types step should pass.

**Incomplete / known limitations / bugs**

- E2E tests not run locally for this change. CI skipped them on every run since `60c9ac8`, so any e2e failure from those commits would first show on the next run.

## 2026-12-19: Installed iPhone app: tab bar above the home indicator

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- User screenshot (iPhone, app added to the Home Screen): the Home/Cups/Teams/Discover labels sat under the home indicator. The tab bar already had `pb-[env(safe-area-inset-bottom)]`, but iOS reports the insets as 0 unless the viewport has `viewport-fit=cover`, which it didn't.
- Root viewport now sets `viewportFit: 'cover'`. With it, the page also draws under the status bar (the app uses `black-translucent`), so:
  - Sticky header: `pt-[env(safe-area-inset-top)]` with `box-content`, so its 64px row stays below the clock.
  - Site `<main>` bottom padding, the install popup's position and the profile `#matches` scroll offset add the inset.
  - Focus layout (scoring pad) pads the top; the scoring pad's full-screen player sheet pads top and bottom.
- No change where the insets are 0 (desktop, Android, iPhone Safari tab without notch areas).

**Key files / modules**

- `src/app/layout.tsx`, `src/features/shell/header.tsx`, `src/app/(site)/layout.tsx`, `src/app/(focus)/layout.tsx`, `src/features/shell/pwa.tsx`, `src/features/matches/tap-pad.tsx`, `src/features/identity/person-matches.tsx`, `tests/e2e/mobile.spec.ts`

**Database changes**

- None.

**Tests run and outcomes**

- `npm run typecheck`, `npm run lint`, `npm run format:check`: clean.
- New `mobile.spec.ts` test: checks the viewport meta has `viewport-fit=cover`, then fakes iPhone insets (top 47px, bottom 34px) with `Emulation.setSafeAreaInsetsOverride`; the tab bar still reaches the bottom edge, its links end at least 34px above it, and the header logo sits below 47px. Passed.
- Screenshot of `/teams` at 390×844, dark, same emulated insets: header below the status-bar area, tab labels clear of the bottom 34px.
- `npx playwright test mobile pwa-install a11y dark-mode service-worker match-photos`: 22 passed.

**Incomplete / known limitations / bugs**

- Not checked on a real iPhone; the insets were emulated in Chrome. An already-installed Home Screen app may need to be closed and reopened to load the new page.
- Light-mode status bar readability: KI-166.

## 2026-12-22: Shirt redesign (look only)

**Phase:** V2 · **Branch:** v2 · **Author(s):** omgunjal2727

**Implemented / changed**

- New look on every screen, light and dark. White pages, near-black type, hairlines and square corners; Inter Tight replaces Geist and Barlow Condensed; the lime accent, italic capitals, rounded cards and pills are gone.
- **Shirt fabric** (`Fabric`): results, match page, team page, tournament header, team/tournament cards, champions panel and scoring pad print names and scores on a close-up of the teams' shirts.
- **Shirt back** (`Shirt`): squad grid, and the main picture on the profile. The profile photo is a small card over the shirt's lower-left corner; without a photo the card is absent.
- Share cards redrawn to match. Backgrounds are now Shirt / Black / White (were ink / volt / paper). On a player card the photo is a small card on the shirt; on match and award cards it fills the upper part. Drag, zoom, formats, share and download work as before.
- Match timeline is one list with the running score. The running score shows only when every goal is logged with a minute and the total matches the result (`runningScores`).
- Match link preview image, app icon and install screenshots updated. The install screenshots use made-up teams from the local database.

**Decisions (and why)**

- No schema change: trim is a shade of the team's one colour (`trimOf`), and a clashing away side is drawn in white or black (`matchKits`).
- Photos stay in the home feed's match posts: removing the carousel would have removed a feature.
- The black saved for teams, people and logo tiles stays `#0c0d10` (the database default and a colour-picker swatch); only the interface's own black changed.
- No photos on squad or match lists; the squad shows shirts instead of avatars.

**Key files / modules**

- New: `src/ui/kit.ts`, `src/ui/fabric.tsx`, `src/ui/shirt.tsx`, `src/features/matches/score-fabric.tsx`, `src/features/matches/running-score.ts`
- `src/app/globals.css`, `src/app/layout.tsx`, `src/features/share/render.ts`, `src/features/share/studio.tsx`; class changes across `src`

**Database changes**

- None.

**Tests run and outcomes**

- Before any change: `npx playwright test` 68 passed, 2 skipped.
- After: 68 passed, 2 skipped, no test files changed. An earlier run found green-on-tint text at 4.38:1 (fixed: darker `success`). Another run, with 10 workers and lint/typecheck/unit tests at the same time, had 5 failures (4 timeouts, 1 empty Champion select in `feedback.spec.ts`); all passed in the final run with default settings.
- `npm run typecheck`, `npm run lint`, `npm run format:check`: clean. `npm test`: 134 passed (26 new).
- Screenshots reviewed at 390px and 1280px, light and dark, with throwaway local data (since deleted).
- Drawing cost of the fabric effects, headless Chrome without a GPU: about 25 ms more raster time on the landing page, no clear difference on a team page.

**Incomplete / known limitations / bugs**

- KI-167. Not checked in Safari or on a real phone.

**Commits**

- `feat(ui): shirt redesign across the app` and the docs commit after it.

## 2026-12-22: Feed posts with photos, and finding the team colour

**Phase:** V2 UI · **Branch:** v2 · **Author(s):** Om Gunjal

**Implemented / changed**

- Feed posts with photos no longer stack the giant score panel on a large photo. The score is now the slim two-shirt strip, joined to the top of the photo; scorers sit below the photo. Posts without photos keep the giant score.
- "Full time" is left out of a photo post when there are no scorers or penalties to show beside it.
- Team Manage has a "Change team colour or name" button near the top, which jumps to the existing form. That section is now called "Team colour & details" and sits above "Who runs this team". The form and its save action are unchanged.
- The colour picker marks a custom colour as selected and shows it. Before, nothing was marked unless the colour was one of the ten swatches.

**Key files / modules**

- `src/features/matches/result-post.tsx`, `src/features/matches/photo-carousel.tsx`, `src/ui/form.tsx`, `src/app/(site)/teams/[slug]/manage/page.tsx`

**Database changes**

- None

**Tests run and outcomes**

- Manual, local Supabase, Chrome: feed checked at phone width (light) and desktop width (dark) with one and two photos, penalties and scorers; the Manage button jumps to the form, and a new colour saved to the database.
- `npm run lint`, `npx tsc --noEmit`, `npm run format:check`: clean. `npx vitest run`: 134 passed. `npx playwright test`: 68 passed, 2 skipped.

**Incomplete / known limitations / bugs**

- Not checked on a real phone or in Safari.

## 2026-12-22: Team colours and patterns

**Phase:** V2 UI · **Branch:** v2 · **Author(s):** Om Gunjal

**Implemented / changed**

- Teams can pick a second colour and one of ten patterns (plain, stripes, pinstripes, hoops, halves, quarters, sash, chest band, centre stripe, checks), when creating a team or under Manage, with a live preview of the shirt and badge.
- The design is drawn on shirts, score banners, team pages and cards, the Tap-Pad, the badge used when there is no logo, share cards and link previews. An uploaded logo still replaces the badge.
- Lettering is black or white, whichever reads on both colours. When neither does, names get a solid plate and big scores an outline in the main colour.
- When two kits would look alike, the away side now tries its own colours reversed before falling back to plain white or black.

**Key files / modules**

- `src/ui/kit.ts` (patterns, lettering, away kits), `src/ui/fabric.tsx`, `src/ui/shirt.tsx`, `src/ui/team-badge.tsx`, `src/features/teams/kit-picker.tsx`, `src/features/share/render.ts`

**Decisions (and why)**

- `create_team` keeps its signature; the design is saved by a second update straight after. If that update fails, the team is created plain and the error is reported.

**Database changes**

- Migration `20261222120000_team_kit_design.sql` (applied to: v2-local; its columns are also present on v2-demo, seen by a read-only API check).

**Tests run and outcomes**

- `npm run lint`, `npx tsc --noEmit`, `npm run format:check`: clean. `npx vitest run`: 142 passed.
- `npx playwright test`: 69 passed, 2 skipped (new: `team-kit.spec.ts`).
- Database tests: all 382 pass in a temporary empty copy of the local database. Run directly on the used local database, files 01–04 fail because they expect it to be empty.
- Manual, Chrome, phone and desktop widths: feed, match, team, profile, table, Tap-Pad, Manage, create team, share cards and the link preview.

**Incomplete / known limitations / bugs**

- Not checked on a real phone or in Safari.

## 2026-12-22: Tournament colours and patterns

**Phase:** V2 UI · **Branch:** v2 · **Author(s):** Om Gunjal

**Implemented / changed**

- Tournaments get the same second colour and ten patterns as teams, when creating one or in its settings, with a live preview of the banner. Drawn on the tournament's page header and card.
- If saving the extra details fails while creating a tournament, the error is now reported (it was ignored before).

**Key files / modules**

- `src/features/teams/kit-picker.tsx` (`banner`), `src/features/competitions/` (`actions.ts`, `components.tsx`, `edition-card.tsx`), `src/app/(site)/tournaments/[slug]/layout.tsx`

**Database changes**

- Migration `20261222130000_tournament_design.sql` (applied to: v2-local, v2-demo).

**Tests run and outcomes**

- Lint, typecheck, format: clean. `npx vitest run`: 142 passed. `npx playwright test`: 70 passed, 2 skipped. Database tests: all 386 pass in a temporary empty copy of the local database.

**Incomplete / known limitations / bugs**

- The tournament invite page still shows only the main colour. Not checked on a real phone or in Safari.
- CI failed on `2f5d7d3` at "Generated DB types are up to date": that commit's `database.types.ts` already had the tournament columns, whose migration came in the next commit (`e28073b`). The end-to-end tests were skipped in that run.

## 2026-12-22: Match posters

**Phase:** V2 UI · **Branch:** v2 · **Author(s):** Om Gunjal

**Implemented / changed**

- A scheduled match has a "Create match poster" button on its page. It opens the share studio with a MATCH DAY poster: both team shirts (with the logo, or the short name), competition and round, date, kick-off time, venue and a QR code to the match. Story and feed sizes; Stadium, Shirts or Black background, or the user's own photo.
- `/friendlies/poster` makes the same poster for a friendly that hasn't been played: pick your team, pick or type the opponent, and add the date, time and venue. Linked from the home "Get started" list, team Manage and the Log a friendly page. Its QR code opens the team page.
- Once a match is live or finished, the same share link gives the result card as before.

**Key files / modules**

- `src/features/share/render.ts` (`drawPoster`, `drawShirt`), `src/features/share/stadium.ts`, `src/features/share/studio.tsx`, `src/app/(site)/share/match/[id]/page.tsx`, `src/app/(site)/friendlies/poster/page.tsx`

**Decisions (and why)**

- The stadium is drawn in code, so there is no stock photo to license.
- A friendly poster saves nothing (its details are in the URL), because friendlies can only be logged once played (`log_friendly` refuses future dates).

**Database changes**

- None

**Tests run and outcomes**

- `npm run lint`, `npx tsc --noEmit`, Prettier: clean. `npx vitest run`: 142 passed.
- New `tests/e2e/match-poster.spec.ts` (2 tests) passes. Full end-to-end run: 71 passed, 2 skipped, 1 failed: `phase2.spec.ts:48` (KI-168).
- `phase2.spec.ts:160` failed on a used local database (more than 8 leftover "Searchable Cup" tournaments); it now types all but the last letter of the name.
- Manual, desktop Chrome, local Supabase: friendly posters in both sizes with a logo, without one, with a long name and with a photo.

**Incomplete / known limitations / bugs**

- Friendlies still can't be scheduled in the app. Not checked on a real phone or in Safari.

## 2026-12-23: Tournament match day cards

**Phase:** V2 UI · **Branch:** feat/tournament-matchday-card (from v2-shirts-and-posters) · **Author(s):** Om Gunjal

**Implemented / changed**

- A tournament with matches left to play has a "Create match day card" button on its Matches tab and under Manage. It opens the share studio with one day's fixtures: tournament name, MATCH DAY, date, ground, and a row per match with both badges, names, kick-off and round, plus a QR code to the tournament.
- One card per day, chosen with buttons; it opens on the next day that has a match to play. Matches without a kick-off get their own "No date yet" card.
- Story and feed sizes; Stadium, Colours (the tournament's own pattern) or Black background, or the user's own photo.
- A story card holds 8 matches and a feed card 6. A longer day is split evenly over several cards, shared one at a time.
- Single matches already have the match poster (2026-12-22); it is unchanged.

**Key files / modules**

- `src/features/share/schedule.ts` (days, splitting), `src/features/share/render.ts` (`drawSchedule`), `src/features/share/studio.tsx`, `src/app/(site)/share/tournament/[slug]/schedule/page.tsx`

**Decisions (and why)**

- Days follow the tournament's timezone, not UTC, so a late kick-off stays on the right day.
- Matches already played stay on that day's card, with their kick-off and no score. Postponed and cancelled ones are left out.

**Database changes**

- None

**Tests run and outcomes**

- `npm run typecheck`, `npm run lint`, `npm run format:check`: clean. `npx vitest run`: 147 passed (new: `schedule.test.ts`).
- Full end-to-end run, 5 workers: 71 passed, 2 skipped, 2 failed (`phase2.spec.ts:48` and `:134`, see KI-168). Both passed when `phase2.spec.ts` and `match-poster.spec.ts` were rerun with one worker (10 passed).
- Manual, desktop Chrome, local Supabase: 1, 2, 8 and 10 match days in both sizes, long names, one and two grounds, all backgrounds and a photo; the single-match poster still draws correctly.

**Incomplete / known limitations / bugs**

- Uploaded team logos weren't checked on this card (monogram badges were). Not checked on a real phone or in Safari.
