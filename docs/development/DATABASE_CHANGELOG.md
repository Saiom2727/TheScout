# Database Changelog

Every schema or data change to any environment, **newest first within each section**.
A migration appears here in the same PR that adds it, and its status is updated whenever it reaches another environment.

**Environments**

| Name | Supabase project | Status |
|---|---|---|
| `prototype` | Prototype project (URL in prototype `.env.local`) | **Frozen** (proposed, D-21): no further schema changes |
| `v2-local` | Supabase CLI + Docker | Not created yet |
| `v2-staging` | `scout-v2-staging` (proposed) | Not created yet |
| `v2-prod` | `scout-v2-prod` (proposed) | Not created yet |

**Entry format**

```markdown
### <migration file or change title>
- **Date written:** · **Author:** · **PR/commit:**
- **Summary:** what and why
- **Objects:** tables / functions / policies / buckets added, changed or removed
- **Destructive?** no | yes (backup taken: <where>)
- **Applied:** v2-local ✓ <date> · v2-staging ☐ · v2-prod ☐
- **Rollback:** how to undo, or "forward-fix only"
```

---

## V2

_No V2 migrations yet. V2 starts in empty projects; its first migration is planned in roadmap P1._

---

## Prototype (historical record)

### 2026-11-27: Read-only assessment (no change)
- **Author:** Claude (AI assistant)
- **Summary:** anon REST reads of 21 tables and `/auth/v1/settings`; JSON export of anon-readable rows to `~/TheScout-backups/2026-11-27-db-anon-export/`. **No writes.**
- **Observed:**
  - row counts in [LIVE_DATABASE_ASSESSMENT.md](../v2/LIVE_DATABASE_ASSESSMENT.md);
  - `mailer_autoconfirm: true`;
  - `logos` bucket present.

### `20261126000000_teams_tournaments.sql`
- **Date written:** 2026-11-26 · **Author:** Claude (AI assistant) · **Commit:** `921b59e`
- **Summary:** sports layer.
- **Objects:**
  - **Tables:** `teams`, `team_members`, `tournaments`, `tournament_teams`, `matches`, `match_events`.
  - **Functions:** `is_tournament_host`, `can_manage_team`, `can_manage_match`, `validate_match_event` (trigger), `apply_goal_event` (trigger), `request_roster_claim`, `resolve_roster_claim`.
  - **RLS:** public read; owner/host writes.
  - **Grants:** to `anon` and `authenticated`.
  - **Storage:** `logos` bucket (public, 2 MB, PNG/JPG/WebP) + 4 storage policies.
  - **Realtime:** `matches` and `match_events` added to `supabase_realtime`.
- **Destructive?** No. Idempotent: `if not exists` / `drop policy if exists`.
- **Applied:**
  - throwaway Docker Postgres ✓ 2026-11-26 (twice);
  - **prototype ✓**: applied by the user; confirmed present on 2026-11-27, exact date and time unknown.
- **Rollback:** drop the six tables, the functions and the `logos` policies/bucket. Not planned; the prototype is frozen.

### Registry tables (origin unknown; likely the co-developer's)
- `clubs`, `competitions`, `seasons`, `player_claims`, `verification_records` exist in the prototype project with **no migration or code in this repository**.
- First observed 2026-11-27. Earliest `created_at` seen in the data: 2026-10-08.
- Ownership pending (D-03).

### Pre-2026-11-26: Core tables (dashboard-created, undocumented)
- `profiles`, `posts`, `likes`, `comments`, `messages`, `achievements`, `highlights`, `endorsements`, `player_stats`, `saved_prospects`.
- Created by hand in the Supabase dashboard. **No migration files; policies unknown.**
- Capture them with the full dump described in the assessment §4 before the project is retired.
