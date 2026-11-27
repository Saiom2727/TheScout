# The Scout

Football's social network: teams, matches, verified stats and the people who play.
Think Instagram's social experience combined with Strava's sporting identity and performance tracking.

> **Status:** V2 in development (branch `v2`). The original prototype is preserved at tag
> `prototype-v1`; see [docs/prototype](docs/prototype/).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Supabase (Postgres, Auth,
Storage, Realtime) · zod · Vitest · pgTAP · Playwright

## Getting started

> **New machine with nothing installed?** Follow [docs/SETUP.md](docs/SETUP.md) step by step.

**Requirements:** Node 20.9+, Docker (for the local Supabase stack), Google Chrome (for e2e tests locally).

```bash
npm ci
npm run db:start          # local Supabase in Docker; applies migrations + seed
npx supabase status       # shows the local API URL and publishable key
cp .env.example .env.local  # then fill in (see below)
npm run dev               # http://localhost:3000
```

### Environment

| Variable                               | Local stack                                    | Shared demo project                     |
| -------------------------------------- | ---------------------------------------------- | --------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `http://127.0.0.1:54321`                       | Project URL (Supabase → Settings → API) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | "Publishable" key from `npx supabase status`   | Project publishable key                 |
| `NEXT_PUBLIC_SITE_URL`                 | optional (defaults to `http://localhost:3000`) | the deployed URL                        |

V2 keeps all its tables in a Postgres schema named **`v2`** (it shares the prototype's Supabase project
during the demo phase; see [OPEN_DECISIONS D-21](docs/v2/OPEN_DECISIONS.md)). Against a hosted
project, `v2` must be listed under **Data API → Exposed schemas**, and the migrations in
`supabase/migrations/` must have been applied. `GET /api/health` reports whether the app can reach it.

## Scripts

| Command            | What it does                                                          |
| ------------------ | --------------------------------------------------------------------- |
| `npm run dev`      | Development server                                                    |
| `npm run check`    | Lint, typecheck, format check, unit tests, production build           |
| `npm test`         | Unit tests (Vitest)                                                   |
| `npm run test:db`  | Database tests (pgTAP) against the local stack                        |
| `npm run test:e2e` | End-to-end + accessibility tests (Playwright) against the local stack |
| `npm run db:start` | Start local Supabase · `db:stop` stops it                             |
| `npm run db:reset` | Rebuild the local database from migrations + seed                     |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` after a migration     |
| `npm run format`   | Format everything with Prettier                                       |

## Project layout

```text
src/
  app/          routes only (thin pages and layouts)
  features/     one folder per domain (auth, shell, … teams, matches later)
  ui/           design system: tokens live in app/globals.css; primitives here
  lib/          env, Supabase clients, auth helpers, shared utilities
supabase/
  migrations/   forward-only schema changes (the only way the schema changes)
  tests/        pgTAP database and security tests
tests/e2e/      Playwright end-to-end and accessibility tests
docs/           product, architecture, roadmap, decisions, developer log
```

## Documentation

- **Plan:** [requirements](docs/v2/PRODUCT_REQUIREMENTS.md) · [architecture](docs/v2/TECHNICAL_ARCHITECTURE.md) · [roadmap](docs/v2/IMPLEMENTATION_ROADMAP.md) · [open decisions](docs/v2/OPEN_DECISIONS.md)
- **Development:** [developer log](docs/development/DEVELOPER_LOG.md) · [database changelog](docs/development/DATABASE_CHANGELOG.md) · [known issues](docs/development/KNOWN_ISSUES.md)
- **How we work:** [CONTRIBUTING.md](CONTRIBUTING.md)
