# Known Issues

Open problems, risks and gaps. Update this file when an issue is found, changes status, or is resolved; link the fixing commit or PR.

**Severity:** Critical (data loss / security breach likely) · High · Medium · Low
**Status:** Open · Mitigated · Resolved · Won't fix (prototype)

> **Prototype issues** are listed so they're not forgotten. Most are **Won't fix (prototype)**: the prototype's code and tables aren't being changed, and each issue is designed out in V2 (see "V2 handling").

## Active: project-level (need action now)

| ID     | Issue                                                                                                                     | Severity                     | Status                   | Owner              | Notes                                                                                                    |
| ------ | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------ | ------------------ | -------------------------------------------------------------------------------------------------------- |
| KI-001 | Prototype code existed only as uncommitted changes                                                                        | Critical                     | **Mitigated** 2026-11-27 | —                  | Committed `921b59e`, tag `prototype-v1`, verified bundle. Fully resolved once pushed to GitHub (KI-002). |
| KI-002 | Prototype branch, tag **and now the `v2` branch** are not pushed; the only copies are on one machine                      | High                         | Open                     | You                | `git push origin feature/tournaments v2 --follow-tags` (SSH key needed)                                  |
| KI-003 | **No full database backup.** The anon export misses `auth.users`, RLS-hidden rows, policies, functions and storage files. | High                         | Open                     | You                | Run the `pg_dump` in [LIVE_DATABASE_ASSESSMENT.md](../v2/LIVE_DATABASE_ASSESSMENT.md) §4                 |
| KI-004 | Auth has **email confirmation off** (`mailer_autoconfirm: true`). Now shared by the prototype and the V2 demo (D-21).     | Low (demo with known people) | Accepted for demo        | You                | Fine while only teammates and friends sign up; turn on for the final version                             |
| KI-005 | Ownership and purpose of the registry tables unknown                                                                      | Medium                       | Open                     | You + your brother | D-03                                                                                                     |

## Prototype: security and data

| ID     | Issue                                                                                       | Severity          | Status                | V2 handling                                                                |
| ------ | ------------------------------------------------------------------------------------------- | ----------------- | --------------------- | -------------------------------------------------------------------------- |
| KI-010 | RLS policies of dashboard-created tables unknown, while 9 components write from the browser | High              | Won't fix (prototype) | All writes through server actions/RPCs; RLS in migrations with pgTAP tests |
| KI-011 | `profiles` fully readable by anon, incl. `contact_email`, `age`, `location`                 | Medium            | Won't fix (prototype) | `profile_private` with owner-only RLS                                      |
| KI-012 | Registry tables (incl. `player_claims`) readable by anon                                    | Low–Medium        | Won't fix (prototype) | Registry schema with explicit policies (D-03)                              |
| KI-013 | Endorsement/shortlist "coach only" rule enforced only in the UI (DB enforcement unknown)    | Medium            | Won't fix (prototype) | Feature deferred (D-27)                                                    |
| KI-014 | Tournament host can add any team without consent                                            | Low–Medium        | Won't fix (prototype) | Entry invitations (D-08)                                                   |
| KI-015 | Roster claims have no rate limit                                                            | Low               | Won't fix (prototype) | Rate limits in RPCs                                                        |
| KI-016 | User emails logged in `app/login/actions.ts`                                                | Low               | Won't fix (prototype) | No PII in logs (PLAT-8)                                                    |
| KI-017 | No moderation, reporting, blocking or age handling                                          | High (for launch) | Won't fix (prototype) | P10 + D-11                                                                 |

## Prototype: functional bugs and gaps

| ID     | Issue                                                                                         | Severity          | Status                | V2 handling                     |
| ------ | --------------------------------------------------------------------------------------------- | ----------------- | --------------------- | ------------------------------- |
| KI-020 | Messaging not real-time (README claims it is)                                                 | Medium            | Won't fix (prototype) | P9 Realtime messaging           |
| KI-021 | `markChatAsRead` never called; `is_read` never set                                            | Low               | Won't fix (prototype) | `last_read_at` per member       |
| KI-022 | Dynamic Tailwind class `md:grid-cols-${…}` in `app/profile/[id]/page.tsx:157` never generated | Low               | Won't fix (prototype) | Static classes; lint rule       |
| KI-023 | `adjustScore` read-then-write race                                                            | Low               | Won't fix (prototype) | Atomic RPC                      |
| KI-024 | Kick-off times converted with the browser's current UTC offset (wrong across DST)             | Low               | Won't fix (prototype) | Store the venue's IANA timezone |
| KI-025 | Feed, profile posts and inbox load all rows with no pagination                                | Medium (at scale) | Won't fix (prototype) | Keyset pagination everywhere    |
| KI-026 | Every sports action invalidates the whole app (`revalidatePath('/', 'layout')`)               | Low               | Won't fix (prototype) | Targeted revalidation           |
| KI-027 | Unused profile columns: `twitter_url`, `age`, `achievements`                                  | Low               | Won't fix (prototype) | Not in V2 schema                |

## Prototype: engineering

| ID     | Issue                                                           | Severity | Status                | V2 handling                           |
| ------ | --------------------------------------------------------------- | -------- | --------------------- | ------------------------------------- |
| KI-030 | No automated tests or CI                                        | High     | Won't fix (prototype) | P1 foundations                        |
| KI-031 | 32 ESLint problems (26 `no-explicit-any`) in pre-existing files | Low      | Won't fix (prototype) | Generated types; lint must pass in CI |
| KI-032 | Core schema created in the dashboard; not reproducible          | High     | Won't fix (prototype) | Migrations only (PLAT-6)              |

## V2

| ID     | Issue                                                                                                                                                                                        | Severity   | Status                  | Notes                                                                                                                          |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| KI-100 | Content-Security-Policy covers only `frame-ancestors`, `base-uri` and `form-action`. No `script-src`/`style-src` policy yet; that needs per-request nonces with Next.js.                     | Medium     | Open                    | Do before the final version (P11). Other security headers are set and checked in e2e.                                          |
| KI-101 | No error monitoring; `reportError()` logs to the server console only (D-24 deferred).                                                                                                        | Low (demo) | Open                    | Hook point exists in `src/lib/errors.ts`.                                                                                      |
| KI-102 | The CI workflow (`.github/workflows/ci.yml`) has **never run on GitHub**; nothing has been pushed. Each of its commands was run locally and passed.                                          | Medium     | Open                    | Push `v2` to see it run.                                                                                                       |
| KI-103 | ~~V2 schema not on the shared demo project~~                                                                                                                                                 | Medium     | **Resolved** 2026-11-27 | Applied via SQL Editor; `v2` exposed; the app's `/api/health` returns `db: ok` against the shared project.                     |
| KI-104 | Password-reset links use the PKCE `code` flow, so they only work in the **same browser** that requested the reset; another device lands on "link invalid or expired".                        | Low        | Open                    | Fix: custom email templates using `token_hash` (already supported by `/auth/confirm`). Needs the dashboard on hosted projects. |
| KI-105 | On the shared project, Auth "Site URL" and redirect allow-list must include the app's URL, or email links go to the wrong place. Not yet configured for any deployment.                      | Medium     | Open                    | Supabase → Authentication → URL Configuration.                                                                                 |
| KI-106 | Passwords only need 8+ characters; no breached-password check.                                                                                                                               | Low        | Open                    | Supabase leaked-password protection is a paid-plan feature; revisit with D-15.                                                 |
| KI-107 | Accessibility tests (axe) run on the desktop viewport only.                                                                                                                                  | Low        | Open                    | Add mobile-viewport runs when pages get richer.                                                                                |
| KI-108 | `tsconfig.json` was auto-extended by Next.js with `.next-e2e` type paths (because of `NEXT_DIST_DIR`). Harmless, but it looks odd.                                                           | Low        | Won't fix               | Expected Next behaviour.                                                                                                       |
| KI-109 | The dev machine's network blocks outbound Postgres ports (5432 and 6543 time out to Supabase and to a neutral test host; 443 works), so `supabase db push` / `db dump` can't run from there. | Medium     | Open                    | Workarounds: SQL Editor (as on 27 Nov), another network (e.g. phone hotspot), or CI.                                           |
| KI-110 | The shared project's database password was pasted into the AI chat and shell history on 2026-11-27.                                                                                          | High       | Open (you)              | Reset it: Project Settings → Database → Reset database password. API keys and the apps are unaffected.                         |
| KI-111 | **The 4 new migrations are not on the shared demo project**, so the deployed demo only has auth. | High | Open | Apply via SQL Editor (DATABASE_CHANGELOG). |
| KI-112 | Live direct messages: the fix (`realtime.setAuth`) is untested; e2e test marked `fixme`. Messages still appear after a page refresh. | Medium | Open | Re-enable the test in `identity-social.spec.ts`. |
| KI-113 | Friendlies and pickup games: schema only, no UI. Opponent acceptance and result verification (P6) not built. | Medium | Open | Roadmap P5/P6. |
| KI-114 | No lineups, substitutions or minutes; "Apps" counts matches with an event. Stats are not provenance-labelled beyond "unverified". | Medium | Open | P5/P7. |
| KI-115 | Knockout format: no bracket view or auto-draw; fixtures are added manually. | Low | Open | |
| KI-116 | Team invites and join requests, notifications, reports/blocks, verified badges, platform admin: not built. | Medium | Open | P3/P10. |
| KI-117 | Organisers can only enter teams they manage (no cross-club entry invites yet). | Low | Open | D-08. |
| KI-118 | No photos/video (by request), no hashtags/mentions/bookmarks/shares. Handles can't be changed after onboarding. | Low | Open | P8/P12. |

