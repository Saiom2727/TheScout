## What & why

<!-- What does this change, and which roadmap phase / requirement IDs does it serve? -->

## How it was tested

<!-- Commands run and their results. Only list what you actually ran. -->

- [ ] `npm run check` (lint, types, format, unit tests, build)
- [ ] `npm run test:db` (if the database changed)
- [ ] `npm run test:e2e` (if user-facing behaviour changed)

## Checklist

- [ ] `docs/development/DEVELOPER_LOG.md` updated
- [ ] `docs/development/DATABASE_CHANGELOG.md` updated (migrations only)
- [ ] `docs/development/KNOWN_ISSUES.md` updated (if issues found or fixed)
- [ ] New tables have RLS enabled **and** pgTAP tests
- [ ] No secrets, personal data or `.env*` files committed
