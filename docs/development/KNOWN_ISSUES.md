# Known Issues

Open problems, risks and gaps. Update this file when an issue is found, changes status, or is resolved; link the fixing commit or PR.

**Severity:** Critical (data loss / security breach likely) · High · Medium · Low
**Status:** Open · Mitigated · Resolved · Won't fix (prototype)

> **Prototype issues** are listed so they're not forgotten. Most are **Won't fix (prototype)**: the prototype's code and tables aren't being changed, and each issue is designed out in V2 (see "V2 handling").

## Active: project-level (need action now)

| ID | Issue | Severity | Status | Owner | Notes |
|---|---|---|---|---|---|
| KI-001 | Prototype code existed only as uncommitted changes | Critical | **Mitigated** 2026-11-27 | — | Committed `921b59e`, tag `prototype-v1`, verified bundle. Fully resolved once pushed to GitHub (KI-002). |
| KI-002 | Prototype branch and tag **not pushed**; the only copies are on one machine | High | Open | You | `git push origin feature/tournaments --follow-tags` (SSH key needed) |
| KI-003 | **No full database backup.** The anon export misses `auth.users`, RLS-hidden rows, policies, functions and storage files. | High | Open | You | Run the `pg_dump` in [LIVE_DATABASE_ASSESSMENT.md](../v2/LIVE_DATABASE_ASSESSMENT.md) §4 |
| KI-004 | Auth has **email confirmation off** (`mailer_autoconfirm: true`). Now shared by the prototype and the V2 demo (D-21). | Low (demo with known people) | Accepted for demo | You | Fine while only teammates and friends sign up; turn on for the final version |
| KI-005 | Ownership and purpose of the registry tables unknown | Medium | Open | You + your brother | D-03 |

## Prototype: security and data

| ID | Issue | Severity | Status | V2 handling |
|---|---|---|---|---|
| KI-010 | RLS policies of dashboard-created tables unknown, while 9 components write from the browser | High | Won't fix (prototype) | All writes through server actions/RPCs; RLS in migrations with pgTAP tests |
| KI-011 | `profiles` fully readable by anon, incl. `contact_email`, `age`, `location` | Medium | Won't fix (prototype) | `profile_private` with owner-only RLS |
| KI-012 | Registry tables (incl. `player_claims`) readable by anon | Low–Medium | Won't fix (prototype) | Registry schema with explicit policies (D-03) |
| KI-013 | Endorsement/shortlist "coach only" rule enforced only in the UI (DB enforcement unknown) | Medium | Won't fix (prototype) | Feature deferred (D-27) |
| KI-014 | Tournament host can add any team without consent | Low–Medium | Won't fix (prototype) | Entry invitations (D-08) |
| KI-015 | Roster claims have no rate limit | Low | Won't fix (prototype) | Rate limits in RPCs |
| KI-016 | User emails logged in `app/login/actions.ts` | Low | Won't fix (prototype) | No PII in logs (PLAT-8) |
| KI-017 | No moderation, reporting, blocking or age handling | High (for launch) | Won't fix (prototype) | P10 + D-11 |

## Prototype: functional bugs and gaps

| ID | Issue | Severity | Status | V2 handling |
|---|---|---|---|---|
| KI-020 | Messaging not real-time (README claims it is) | Medium | Won't fix (prototype) | P9 Realtime messaging |
| KI-021 | `markChatAsRead` never called; `is_read` never set | Low | Won't fix (prototype) | `last_read_at` per member |
| KI-022 | Dynamic Tailwind class `md:grid-cols-${…}` in `app/profile/[id]/page.tsx:157` never generated | Low | Won't fix (prototype) | Static classes; lint rule |
| KI-023 | `adjustScore` read-then-write race | Low | Won't fix (prototype) | Atomic RPC |
| KI-024 | Kick-off times converted with the browser's current UTC offset (wrong across DST) | Low | Won't fix (prototype) | Store the venue's IANA timezone |
| KI-025 | Feed, profile posts and inbox load all rows with no pagination | Medium (at scale) | Won't fix (prototype) | Keyset pagination everywhere |
| KI-026 | Every sports action invalidates the whole app (`revalidatePath('/', 'layout')`) | Low | Won't fix (prototype) | Targeted revalidation |
| KI-027 | Unused profile columns: `twitter_url`, `age`, `achievements` | Low | Won't fix (prototype) | Not in V2 schema |

## Prototype: engineering

| ID | Issue | Severity | Status | V2 handling |
|---|---|---|---|---|
| KI-030 | No automated tests or CI | High | Won't fix (prototype) | P1 foundations |
| KI-031 | 32 ESLint problems (26 `no-explicit-any`) in pre-existing files | Low | Won't fix (prototype) | Generated types; lint must pass in CI |
| KI-032 | Core schema created in the dashboard; not reproducible | High | Won't fix (prototype) | Migrations only (PLAT-6) |

## V2

_No V2 code yet. Issues found during V2 development are added here as KI-100 onwards._
