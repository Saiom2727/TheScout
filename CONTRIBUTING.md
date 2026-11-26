# Contributing

How we work on The Scout V2 (decision D-19).

## Branches and pull requests

- `v2` is the integration branch for V2. Don't push to it directly.
- Branch from `v2` as `v2/<area>-<topic>` (e.g. `v2/teams-invites`), open a PR into `v2`, and ask the
  other developer to review. Merge only when CI is green.
- Keep PRs small (ideally under ~400 changed lines, excluding tests and generated files).
- Commit messages: `feat:`, `fix:`, `db:`, `test:`, `docs:`, `chore:`, `refactor:` + a short summary.

## Definition of done

1. `npm run check` passes; `npm run test:db` and `npm run test:e2e` pass when relevant.
2. New tables enable RLS **in the same migration** and have pgTAP tests for each role (anon,
   stranger, member, admin/owner).
3. `docs/development/DEVELOPER_LOG.md` has an entry (what changed, why, what was tested and how).
   Migrations also go in `DATABASE_CHANGELOG.md`; problems found or fixed go in `KNOWN_ISSUES.md`.
4. Only claim what you ran. "Tested" means a command or manual check whose result is written down.

## Code rules

- **Writes go through server actions** (validated with zod) or Postgres RPCs, never from the browser.
- **Database access is typed** with the generated types; no `any` (lint error).
- **Features don't import each other's internals.** Use a feature's top-level files.
- **Muted text uses `text-ink/65` or darker.** Accessibility tests fail on low contrast.
- **No personal data in logs.** Use `reportError()` with non-personal context only.

## Database changes

1. `npx supabase migration new <name>`, write SQL, `npm run db:reset`, `npm run test:db`.
2. `npm run db:types` and commit the regenerated types.
3. Never edit a migration that has been applied anywhere shared; write a new one.
4. Applying to the shared demo project (a maintainer): once, `npx supabase link --project-ref <ref>`;
   then `npx supabase db push` (asks for the DB password). Record it in `DATABASE_CHANGELOG.md`.
   Only V2 migrations live in `supabase/migrations/`; the prototype's SQL is in `docs/prototype/`
   and is never pushed.
