# Database Changelog

Every schema or data change to any environment, **newest first within each section**.
A migration appears here in the same PR that adds it, and its status is updated whenever it reaches another environment.

**Environments**

| Name        | Supabase project                                               | Status                                                                       |
| ----------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `prototype` | Existing project, `public` schema                              | No further changes to the prototype's tables (D-21)                          |
| `v2-local`  | Supabase CLI 3.4 + Docker (Postgres 17)                        | **Running** since 2026-11-27 (`npm run db:start`)                            |
| `v2-demo`   | **Same existing project**, `v2` schema + `v2-*` buckets (D-21) | **Live** since 2026-11-27: foundations applied; `v2` exposed in the Data API |
| `final`     | New project for the final version                              | Later                                                                        |

**Entry format**

```markdown
### <migration file or change title>

- **Date written:** · **Author:** · **PR/commit:**
- **Summary:** what and why
- **Objects:** tables / functions / policies / buckets added, changed or removed
- **Destructive?** no | yes (backup taken: <where>)
- **Applied:** v2-local ✓ <date> · v2-demo ☐ · final ☐
- **Rollback:** how to undo, or "forward-fix only"
```

---

## V2

### `20261210120000_feedback_round_2.sql`

- **Date written:** 2026-12-10 · **Author:** Claude (AI assistant) · **Phase:** feedback round 2
- **Summary:** unique team names, "is this team on The Scout?", delete a friendly, delete a team, requests to join a tournament.
- **Objects:**
  - **Data:** teams whose names clash (ignoring case/spaces) are renamed: the oldest keeps its name, later ones get " 2", " 3"…
  - Unique index `teams_name_unique` on `lower(btrim(name))`; trigger `teams_name_free` (`private.team_name_free()`) trims the name and raises a readable 23505 message.
  - `v2.log_friendly` (replaced): a typed opponent name that matches an existing team uses that team.
  - `v2.team_on_scout(team)` (anon + authenticated): true when the team's organisation has any member.
  - `private.drop_orphan_unclaimed_team(team)`: removes an unclaimed team (no members, matches, entries or roster) and its own organisation/actor.
  - `v2.delete_friendly(match)`: the logger or the logging team's admins; refused once both teams confirmed.
  - `v2.delete_team(team)`: org owners only; refused if the team has entries, competition matches, or friendlies logged by another team or confirmed. Deletes its friendlies, roster, team, and its community organisation when nothing else uses it.
  - Table `v2.entry_requests` (team or new team name, contact name, phone, note, status). RLS: requester and the edition's organisers read; no direct writes. One pending request per person per tournament.
  - `v2.request_entry(edition, contact, phone, team?, team_name?, note?)`, `v2.resolve_entry_request(request, accept, group?)`.
  - `notifications.kind` check: adds `entry_request`, `entry_request_accepted`, `entry_request_declined`.
- **Destructive?** Data: duplicate team names are renamed (no rows deleted). No backup is taken by the migration. On v2-local there were no duplicates.
- **Applied:** v2-local ✓ 2026-12-10 (pgTAP 222/222, new `07_feedback_round_2`: 33 tests) · **v2-demo ☐** (paste the migration file once, after 0011; KI-129) · final ☐
- **Rollback:** forward-fix only. By hand: drop the new functions, trigger, index and table; restore the 0009 `log_friendly` and the 0011 notifications check. Renamed teams are not renamed back.

### `20261209120000_feedback_round.sql`

- **Date written:** 2026-12-09 · **Author:** Claude (AI assistant) · **Phase:** feedback round
- **Summary:** fixes and features from the user's feedback list: goal details replace unknown goals, friendly locking, one captain, invite position/captain, team access hand-over, tournament invite links, knockouts after groups, concluding a tournament.
- **Objects:**
  - `match_events.replaces_event` (uuid, FK to `match_events`): the unknown goal that a detailed goal filled in.
  - `v2.log_event` (replaced): after full time, a goal/penalty goal/own goal fills in the oldest unknown goal (no scorer, no assist) of the side it counts for, instead of adding one.
  - `v2.void_event` (replaced): voiding such a goal brings its unknown goal back.
  - `v2.lock_match` (replaced): competition results as before (organisers, ⇒ Verified). Friendlies: the creator or the logging team's admins can lock/unlock. Trust is unchanged. A disputed friendly can't be locked; a confirmed one can't be unlocked.
  - Trigger `team_memberships_one_captain` + `private.one_captain()`: when someone becomes an active captain, the team's other captains are cleared.
  - `v2.invite_to_team`: the old 4-argument version is **dropped** and replaced by one with `p_position`, `p_captain`.
  - `notifications.kind` check: adds `team_access_granted` and `entry_joined`.
  - `v2.grant_team_access(team, handle, role, step_down)`: owners/admins add an admin/manager; owners add an owner and can step down to admin.
  - Table `v2.edition_invite_links` (edition_id PK, code 32-hex unique). RLS: organisers read only; no direct writes.
  - `v2.set_edition_invite_link`, `v2.edition_for_invite` (anon + authenticated), `v2.join_edition_by_invite`.
  - `competition_editions.concluded_at`, `champion_team_id`; `v2.set_edition_concluded`.
  - `v2.generate_bracket` (replaced): also works for `groups` editions once every group match is finished or cancelled (one knockout stage); rejects duplicate teams.
  - `private.validate_match` (replaced): any bracket match (`bracket_round` set) can't end level, not just knockout-format ones.
- **Destructive?** No data changed. The old `invite_to_team(uuid, text, membership_role, int)` signature is dropped; the app is updated in the same change.
- **Applied:** v2-local ✓ 2026-12-09 (pgTAP 189/189, new `06_feedback_round`: 47 tests) · **v2-demo ☐** (paste the migration file once, after 0010; KI-128) · final ☐
- **Rollback:** forward-fix only. To undo by hand: restore the 0007/0008/0009 versions of the replaced functions, then drop the new functions, trigger, table and columns.

### `20261205120000_avatars.sql`

- **Date written:** 2026-12-05 · **Author:** Claude (AI assistant) · **Phase:** polish
- **Summary:** profile photos.
- **Objects:**
  - `actors.avatar_path`, format-checked: `<uid>/avatar-<ms>.webp|jpg|png`. Column update granted.
  - Trigger `actors_check_avatar_path`: a person can only point at a file in their own folder.
  - Storage bucket `v2-avatars`: public read, 1 MB, WebP/JPEG/PNG.
  - 4 `storage.objects` policies (select/insert/update/delete only inside the user's own folder), named `v2 avatars: …` so they don't clash with the prototype's `logos` policies.
- **Destructive?** No.
- **Applied:** v2-local ✓ (pgTAP 142/142, new `05_avatars` 4 tests) · **v2-demo ☐** (paste `apply-0010-avatars.sql`) · final ☐
- **Rollback:** drop the trigger, function, policies and column; empty and delete the bucket.

### `20261204120000_phase2_invites_friendlies_notifications.sql`

- **Date written:** 2026-12-04 · **Author:** Claude (AI assistant) · **Phase:** 2
- **Summary:** notifications inbox, team invites by @handle, competition entry invites, friendly log/confirm/dispute, claim conflict check.
- **Objects:**
  - **Tables:** `v2.notifications`: recipient-only read and mark-read; rows written only by functions; added to `supabase_realtime`. `v2.entry_invites`: readable by organisers and the invited team's admins; writes only through RPCs.
  - **Columns:** `matches.logged_by_team`, `matches.dispute_reason`.
  - **Private helpers (not executable by API roles):** `team_admin_ids`, `notify`, `notify_team_admins`.
  - **RPCs:**
    - `invite_to_team`, `respond_team_invite`, `cancel_team_invite`;
    - `invite_team_to_edition`, `respond_entry_invite`, `cancel_entry_invite`;
    - `log_friendly`, `respond_friendly`, `resubmit_friendly`;
    - `mark_notifications_read`;
    - replaced `request_roster_claim` (F2 conflict check + notify) and `resolve_roster_claim` (notify).
- **Rules:**
  - The logger can't confirm their own friendly.
  - A name-only opponent becomes an unclaimed team with no admins, so it stays Pending.
  - Confirm sets confirmed + locked.
  - Dispute needs a reason.
  - Only the logger can resubmit.
- **Destructive?** No. Additive only. The two replaced functions keep their signatures.
- **Applied:** v2-local ✓ (pgTAP 138/138, new `04_phase2` 31 tests) · **v2-demo ☐** (paste `apply-0009-phase2.sql` once, after 0008) · final ☐
- **Rollback:** drop the new functions, both tables and the 2 columns, and restore the previous claim functions from 0003.

### `20261203140000_knockout_bracket.sql`

- **Date written:** 2026-12-03 · **Author:** Claude (AI assistant) · **Phase:** 1A
- **Summary:** knockout bracket draw and automatic advancement.
- **Objects:**
  - **Columns:** `competition_editions.bracket_size`; `matches.bracket_round`, `matches.bracket_slot` (unique per edition).
  - **Table:** `v2.bracket_seeds` (edition, seed, team), RLS: public read, writes only through the RPC.
  - **Functions:** `private.bracket_round_label`, `private.bracket_winner` (score, then shoot-out), `private.advance_bracket` (creates a tie only when both teams are known; byes for top seeds); `v2.generate_bracket(p_edition, p_teams uuid[])` (organiser only, knockout only, refuses if fixtures exist).
  - **Trigger:** `matches_bracket_advance` after update of status/pens.
- **Destructive?** No. Additive only.
- **Applied:** v2-local ✓ (pgTAP 107/107, incl. `03_bracket` 11 tests) · **v2-demo ☐** (paste `apply-0008-bracket.sql` once, after 0007) · final ☐
- **Rollback:** drop the trigger, functions, `bracket_seeds` and the three columns.

### `20261203130000_match_engine_v2.sql`

- **Date:** 2026-12-03 · **Author:** Claude (AI assistant)
- **Summary:**
  - enum values `second_yellow`, `motm`; new enum `trust_level`;
  - `matches.trust/locked_at/locked_by`;
  - `match_events.client_event_id` (unique per match), `voided_at/voided_by`, `seq`;
  - `audit.match_log`;
  - score recomputed from non-voided events;
  - RPCs `log_event` (idempotent), `void_event`, `undo_last_event`, `lock_match`; `adjust_score` now logs/voids unattributed goals;
  - knockout matches can't finish level without a shoot-out;
  - **direct writes to `match_events` revoked (RPC-only).**
- **Backfill:** goals added with the old manual ± are turned into unattributed goal events, so no score changes.
- **Destructive?** No data removed. **Not re-runnable** (creates a type): run once.
- **Applied:** v2-local ✓ (pgTAP 96/96) · **v2-demo ☐** (paste `apply-0007-match-engine.sql` once) · final ☐

### `20261203120000_min_signup_age.sql`

- **Date:** 2026-12-03 · **Author:** Claude (AI assistant)
- **Summary:** `private.app_settings` (`min_signup_age` = 18); `v2.min_signup_age()` (public, read-only); `complete_onboarding` now uses the setting (FP-1, India 18+).
- **Destructive?** No (`create or replace`, `if not exists`). Re-runnable.
- **Applied:** v2-local ✓ (pgTAP pass) · **v2-demo ☐** (paste `apply-0006-min-age.sql`) · final ☐
- **Rollback:** `update private.app_settings set value='13' where key='min_signup_age'`.

### `20261127130000_identity_orgs` · `130100_teams` · `130200_competitions_matches` · `130300_social_messaging`

- **Date:** 2026-11-27 · **Author:** Claude (AI assistant)
- **Summary:** all V2 parity tables, RLS, RPCs and triggers (see the developer log entry of the same date).
- **Destructive?** No.
- **Applied:** v2-local ✓ (pgTAP 89/89) · v2-demo ✓ (applied by the user via SQL Editor; `v2.teams` readable on 3 Dec) · final ☐
- **To apply to the demo project:** paste each file into the SQL Editor in order, then insert its version into `supabase_migrations.schema_migrations` (as was done for 0001).

### `20261127120000_v2_foundations.sql`

- **Date written:** 2026-11-27 · **Author:** Claude (AI assistant) · **Commit:** "db(v2): foundations migration…" on branch `v2`
- **Summary:** creates the V2 schemas and shared conventions. No app tables yet.
- **Objects:**
  - **Extension:** `citext` (in `extensions`).
  - **Schemas:** `v2` (exposed via the API), `private` (internal helpers; API roles have USAGE only), `audit` (service role only).
  - **Default privileges in `v2`:** tables are selectable by `anon`; selectable/insertable/updatable/deletable by `authenticated`; all for `service_role`. RLS still decides row access.
  - **Functions:** `private.set_updated_at()` (trigger; EXECUTE revoked from API roles); `v2.health()` (anon-callable health check).
- **Lesson recorded in the file:** a per-schema `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE` cannot remove Postgres's global EXECUTE-to-PUBLIC default. Each `private` function revokes it explicitly, and a pgTAP guard test fails if one doesn't.
- **Destructive?** No.
- **Applied:**
  - v2-local ✓ 2026-11-27 (`supabase db reset`; pgTAP 13/13).
  - **v2-demo ✓ 2026-11-27, via the dashboard SQL Editor.** `supabase db push` was impossible because the dev network blocks outbound ports 5432/6543 (KI-109).
    - The SQL Editor script wrapped the migration file in `begin … commit` and inserted `(20261127120000, v2_foundations)` into `supabase_migrations.schema_migrations`, so a future `db push` treats it as applied.
    - The script was first tested twice on a throwaway Postgres 15 container (applies, and re-applies harmlessly).
    - The user then added `v2` to Data API → Exposed schemas.
    - **Verified over HTTPS:** `POST /rest/v1/rpc/health` with `Content-Profile: v2` → `{"ok": true, "schema": "v2", "migration": "20261127120000"}`; `Content-Profile: private` → PGRST106 (not exposed, as intended); prototype `GET /rest/v1/profiles` → 200.
  - final ☐
- **Rollback:** `drop schema v2, private, audit cascade;` (nothing depends on them yet).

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
- **Rollback:** drop the six tables, the functions and the `logos` policies/bucket. Not planned; the prototype's tables are left as they are.

### Registry tables (origin unknown; likely the co-developer's)

- `clubs`, `competitions`, `seasons`, `player_claims`, `verification_records` exist in the prototype project with **no migration or code in this repository**.
- First observed 2026-11-27. Earliest `created_at` seen in the data: 2026-10-08.
- Ownership pending (D-03).

### Pre-2026-11-26: Core tables (dashboard-created, undocumented)

- `profiles`, `posts`, `likes`, `comments`, `messages`, `achievements`, `highlights`, `endorsements`, `player_stats`, `saved_prospects`.
- Created by hand in the Supabase dashboard. **No migration files; policies unknown.**
- Capture them with the full dump described in the assessment §4 before the project is retired.
