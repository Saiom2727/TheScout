# Prototype Live Database Assessment

**Date:** 27 Nov 2026 · **Project:** the prototype's Supabase project (URL in `.env.local`)
**Access used:** publishable (anon) key only. Read-only; **nothing was written or changed.**

Labels: **[Verified]** observed directly · **[Unknown]** needs the database password or dashboard access to check.

---

## 1. Verdict

- **The prototype database is small, partly undocumented, and not a suitable base for V2.**
- **Decision (D-21, 27 Nov):** keep using this project while V2 is a demo. V2 lives in its own `v2` schema built only from migrations; the prototype's `public` tables are left as they are. A new project is created for the final version.
- **There's very little data to carry over:** 7 profiles, 4 posts, 2 teams, 1 tournament, plus 41 registry rows (D-22).

## 2. What's in it

**[Verified]** Rows visible to an anonymous visitor on 27 Nov 2026:

| Group                            | Table                                            | Rows                      | Origin                                  |
| -------------------------------- | ------------------------------------------------ | ------------------------- | --------------------------------------- |
| Social core                      | `profiles`                                       | 7                         | Dashboard-created; no migration in repo |
|                                  | `posts` / `likes` / `comments`                   | 4 / 1 / 2                 | Dashboard                               |
|                                  | `messages`                                       | 0 visible                 | Dashboard; RLS may hide rows [Unknown]  |
|                                  | `highlights` / `saved_prospects`                 | 0 visible                 | Dashboard; RLS may hide rows [Unknown]  |
|                                  | `achievements` / `endorsements` / `player_stats` | 1 / 1 / 4                 | Dashboard                               |
| Sports layer                     | `teams` / `team_members`                         | 2 / 1                     | `20261126000000_teams_tournaments.sql`  |
|                                  | `tournaments` / `tournament_teams`               | 1 / 1                     | same                                    |
|                                  | `matches` / `match_events`                       | 0 / 0                     | same                                    |
| Registry (likely your brother's) | `clubs` / `competitions` / `seasons`             | 21 / 10 / 10              | Unknown; no code in repo                |
|                                  | `player_claims` / `verification_records`         | 2 / 1                     | Unknown; no code in repo                |
| Auth                             | `auth.users`                                     | [Unknown], presumably ≈ 7 | Supabase Auth                           |

**Storage:**

- **[Verified]** The `logos` bucket exists.
- Other buckets and their contents: **[Unknown]**.

**Realtime:**

- **[Verified by migration]** `matches` and `match_events` are in the `supabase_realtime` publication.
- Other tables: **[Unknown]**.

## 3. Security observations

| #    | Finding                                                                                                                                                                       | Status                                   |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| DB-1 | **Email confirmation is off** (`mailer_autoconfirm: true` in `/auth/v1/settings`). Anyone can sign up with any email address, including someone else's, without verifying it. | [Verified]                               |
| DB-2 | `profiles` is fully readable by anonymous visitors, including `contact_email`, `location`, `age`. (`contact_email` is empty for all users today.)                             | [Verified]                               |
| DB-3 | The registry tables, including `player_claims` (player id + claimed stats), are readable by anonymous visitors.                                                               | [Verified]                               |
| DB-4 | RLS policies for every dashboard-created table are not in source control and can't be read with the anon key.                                                                 | [Unknown]                                |
| DB-5 | Sign-up is open (`disable_signup: false`) and only the email provider is enabled. No CAPTCHA was observed.                                                                    | [Verified] (settings); CAPTCHA [Unknown] |
| DB-6 | No record of backups. On Supabase's free tier, downloadable backups may not be available; check the dashboard → Database → Backups.                                           | [Unknown]                                |

These are prototype issues. The prototype's tables aren't being changed (see D-21), so they aren't fixed there. V2 addresses each one by design; [KNOWN_ISSUES.md](../development/KNOWN_ISSUES.md) tracks them.

> **Low-effort protection while the prototype stays online:** turn on "Confirm email" in Supabase → Authentication → Providers → Email. This is a dashboard setting change, so you need to do it; I haven't.

## 4. Backups taken

| Backup           | Location                                                                                        | Contents                                                             | Complete?                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Git commit + tag | `feature/tournaments` @ `921b59e`, tag `prototype-v1`                                           | All prototype code, including the previously uncommitted sports work | ✓ Code                                                                                    |
| Git bundle       | `/home/omg/TheScout-backups/2026-11-27-prototype-v1.bundle` (verified with `git bundle verify`) | Full repository history, restorable with `git clone <bundle>`        | ✓ Code                                                                                    |
| Anon JSON export | `/home/omg/TheScout-backups/2026-11-27-db-anon-export/` (21 files, `_counts.txt`)               | Every row an anonymous visitor can read                              | ✗ **Partial.** Excludes `auth.users`, RLS-hidden rows, storage files, functions, policies |

The backup folder is outside the repository, so it can't be committed by accident. It contains personal data (names, profile fields); don't share it.

### Still needed: a full database dump (you need to run this)

A complete backup needs the database connection string, found in Supabase → Project Settings → Database → Connection string (URI), which includes the password. Docker is installed, so no local Postgres install is needed. Use a `pg_dump` at least as new as the server (17 is safe):

```bash
mkdir -p ~/TheScout-backups/2026-11-27-db-full && cd ~/TheScout-backups/2026-11-27-db-full
export DB_URL='postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres'

# Everything (schema + data, all schemas including auth and storage metadata), custom format
docker run --rm -v "$PWD":/out postgres:17-alpine \
  pg_dump "$DB_URL" --no-owner --no-privileges -Fc -f /out/prototype-full.dump

# Human-readable schema + policies, for review
docker run --rm -v "$PWD":/out postgres:17-alpine \
  pg_dump "$DB_URL" --schema-only --schema=public --schema=storage -f /out/prototype-schema.sql
```

Then run this in the SQL Editor and save the result as `policies.csv` alongside the dump:

```sql
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname in ('public','storage') order by 1,2,3;
```

Storage files (logos) need downloading separately from the dashboard. The bucket is tiny or empty today.

## 5. What happens to this database

| Step                                                                      | When                                                                                  |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Take the full dump (§4)                                                   | Now                                                                                   |
| Turn on email confirmation                                                | Now (optional, recommended)                                                           |
| **No changes to the prototype's `public` tables**                         | From now on                                                                           |
| Expose the `v2` schema (Data API → Exposed schemas)                       | Before V2 P1                                                                          |
| V2 migrations create and change only the `v2` schema and `v2-*` buckets   | During V2 development                                                                 |
| Create a new project for the final version; apply the V2 migrations there | Final version                                                                         |
| Pause or delete this project                                              | After the final version launches + 30 days, once the full dump is verified restorable |
