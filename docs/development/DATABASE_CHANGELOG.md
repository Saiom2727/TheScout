# Database Changelog

Every schema or data change to any environment, **newest first within each section**.
A migration appears here in the same PR that adds it, and its status is updated whenever it reaches another environment.

**Environments**

| Name        | Supabase project                                               | Status                                                                                                                        |
| ----------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `prototype` | Existing project, `public` schema                              | No further changes to the prototype's tables (D-21)                                                                           |
| `v2-local`  | Supabase CLI 3.4 + Docker (Postgres 17)                        | **Running** since 2026-11-27 (`npm run db:start`)                                                                             |
| `v2-demo`   | **Same existing project**, `v2` schema + `v2-*` buckets (D-21) | **Live** since 2026-11-27; all migrations through `20261215120000` applied (checked 2026-12-16); `v2` exposed in the Data API |
| `final`     | New project for the final version                              | Later                                                                                                                         |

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

### `20261222130000_tournament_design.sql`

- **Date written:** 2026-12-22 · **Phase:** V2 UI
- **Summary:** feature. A tournament can have a second colour and a pattern, like teams.
- **Objects:** `v2.competition_editions.secondary_color` and `.kit_pattern` (new, not null, same defaults and checks as on `v2.teams`), with a column update grant to `authenticated`. The existing "editions: organisers update" policy decides who.
- **Tests:** 4 more in `supabase/tests/database/14_team_kit_design.test.sql` (12 in total).
- **Destructive?** No. Additive only; existing tournaments stay plain.
- **Order:** apply **before** deploying the app code that goes with it. Tournament lists select both columns.
- **Applied:** v2-local ✓ 2026-12-22 · v2-demo ✓ 2026-12-22 (both columns seen by a read-only API check; constraints and grant not checked) · final ☐
- **Rollback:** deploy the previous app code, then drop the two columns.

### `20261222120000_team_kit_design.sql`

- **Date written:** 2026-12-22 · **Phase:** V2 UI
- **Summary:** feature. A team can have a second colour and a pattern.
- **Objects:**
  - `v2.teams.secondary_color` (new, not null, default `#ffffff`, hex check) and `v2.teams.kit_pattern` (new, not null, default `plain`, checked against the ten names in `src/ui/kit.ts`).
  - Column update grant to `authenticated`; the existing "teams: managers update" policy decides who.
- **Tests:** `supabase/tests/database/14_team_kit_design.test.sql` (8).
- **Destructive?** No. Additive only; existing teams stay plain and look the same.
- **Order:** apply **before** deploying the app code that goes with it. That code selects both columns in most team and match queries, which fail without them.
- **Applied:** v2-local ✓ 2026-12-22 · v2-demo ✓ (both columns seen 2026-12-22 by a read-only API check; constraints and grant not checked) · final ☐
- **Rollback:** deploy the previous app code, then drop the two columns (loses the chosen designs).

### `20261219150000_match_photos.sql`

- **Date written:** 2026-12-19 · **Phase:** pilot readiness
- **Summary:** feature. A photo album on each match.
- **Objects:**
  - `v2.match_photos` (new): `match_id` (cascade), `uploaded_by` (default `auth.uid()`, set null if the profile goes), `path` (unique, `<match>/<uploader>/<timestamp>.(webp|jpg)`, must sit under its own match), `caption` (≤ 140), `width`, `height`, `created_at`. RLS: public read; insert by squad and staff; delete by the uploader or a moderator.
  - `private.match_photos_before_insert` trigger: the path's folder must be the uploader's; at most **30 per match** (serialised with an advisory lock per match).
  - `private.can_add_match_photo(match)` (new): scorers, organisers, admins of either team, and active squad members of either team.
  - `private.can_moderate_match_photos(match)` (new): scorers, organisers, and admins of either team.
  - `private.match_photo_path_match(name)` (new): parses the match id from a storage path; returns null for a malformed one instead of raising a cast error.
  - `v2.match_photo_rights(match)` (new, anon + authenticated): `(can_add, can_moderate)` for the UI.
  - Bucket `v2-match-photos` (new): public read, 2 MB, WebP/JPEG. Storage policies: upload into your own folder of a match you can add to; read/delete your own files or as a moderator.
- **Tests:** `supabase/tests/database/13_match_photos.test.sql` (17).
  - Follow-up (2026-12-19, no schema change): `can_add_match_photo`, `can_moderate_match_photos` and `match_photo_path_match` are executable by `authenticated` (the RLS and storage policies call them), so they were added to the private-function allow-list in `00_foundations.test.sql`. Without that, `npm run test:db` failed test 9 on every CI run from `60c9ac8` (KI-164).
- **Destructive?** No. Additive only.
- **Applied:** v2-local ✓ 2026-12-19 · v2-demo ☐ · final ☐
- **Rollback:** drop the table, its trigger function, the four functions, the three `v2 match photos` storage policies and the bucket (after emptying it).

### `20261219140000_friendly_confirmers.sql`

- **Date written:** 2026-12-19 · **Phase:** pilot readiness
- **Summary:** fix. A reminder could "succeed" without notifying anyone. On the demo, one account logged ASS FC vs HYD FC and is the only admin of HYD FC. The account counted as the person to remind, but `notify()` skips whoever acts, and the logger can never confirm their own result.
- **Objects:**
  - `private.friendly_confirmers(match)` (new): admins of the other team, minus whoever logged the result (the `respond_friendly` rule).
  - `v2.friendly_can_be_confirmed(match)` (new, anon + authenticated): is there anyone who can confirm.
  - `v2.friendly_next_reminder` (replaced): also null when nobody but the caller could receive it.
  - `v2.remind_friendly` (replaced): notifies only the confirmers. If nobody but the caller could receive it, it's refused with "Nobody else runs ‹team› on The Scout, so there's nobody to remind".
- **Tests:** `supabase/tests/database/12_friendly_confirmers.test.sql` (8); `11_friendly_reminders` updated to the new message.
- **Destructive?** No.
- **Applied:** v2-local ✓ 2026-12-19 · v2-demo ☐ (0016 and 0017 confirmed present on the demo 2026-12-19: their functions answer anon calls with "permission denied", not "not found") · final ☐
- **Rollback:** restore the 0017 versions of the two replaced functions; drop the two new ones.

### `20261219130000_friendly_reminders.sql`

- **Date written:** 2026-12-19 · **Phase:** pilot readiness
- **Summary:** the team that logged a friendly can remind the other team's admins to confirm it, at most once a day.
- **Objects:**
  - `v2.notifications.kind` check: adds `friendly_reminder` (constraint recreated with all existing kinds).
  - `private.friendly_next_ask(match)` (new): last ask + 24h. Logging, resubmitting and reminding all count as an ask, read from `audit.match_log`. Null unless it's a pending, logged friendly.
  - `v2.friendly_next_reminder(match)` (new, `authenticated`): the same time, but only for admins of the logging team (null for anyone else). The match page uses it to show the button.
  - `v2.remind_friendly(match)` (new, `authenticated`). Refused unless the caller manages the logging team, the result is still `pending`, the other team has admins on The Scout, and 24h have passed since the last ask. On success it notifies the other team's admins (`friendly_reminder`), logs `friendly_reminded` in `audit.match_log`, and returns the next allowed time. A per-match advisory lock stops two admins sending together.
- **Tests:** `supabase/tests/database/11_friendly_reminders.test.sql` (11).
- **Destructive?** No. New functions; the check constraint only gains a value.
- **Applied:** v2-local ✓ 2026-12-19 · v2-demo ☐ (needed, together with `20261219120000_set_event_player.sql`) · final ☐
- **Rollback:** drop the three functions; recreate the 0014 constraint without `friendly_reminder` (delete any `friendly_reminder` notifications first).

### `20261219120000_set_event_player.sql`

- **Date written:** 2026-12-19 · **Phase:** pilot readiness
- **Summary:** scorekeepers can name the player on an "Unknown player" event straight from the match timeline.
- **Objects:**
  - `v2.set_event_player(p_event, p_membership, p_assist default null)` (new, security definer, `authenticated` only). It is refused unless the caller can score the match (`private.can_score_match`), the event isn't voided, and it has no player yet. In one statement it inserts a copy with the player (and an assist, goals only), the same team, type, minute and `created_at`, and `replaces_event` set to the original. The same statement voids the original. The score doesn't change, and `v2.void_event` on the copy brings the unknown event back (existing behaviour). All `validate_match_event` checks apply to the copy: roster, locked match, concluded tournament, sent-off players.
- **Tests:** `supabase/tests/database/10_set_event_player.test.sql` (14).
- **Destructive?** No. New function only.
- **Applied:** v2-local ✓ 2026-12-19 (`supabase migration up --local`) · v2-demo ☐ (**needed before the feature works on the demo**: until then Save shows an error) · final ☐
- **Rollback:** `drop function v2.set_event_player(uuid, uuid, uuid);`

### `20261215120000_bug_round_1.sql`

- **Date written:** 2026-12-15 · **Phase:** bug round 1
- **Summary:** six permission/logic fixes from the 2026-12-15 bug sweep (DB-1 … DB-6).
- **Objects:**
  - `v2.set_org_member`, `v2.grant_team_access` (replaced): only an owner can change an owner's role (DB-1).
  - `private.validate_match_event` (replaced): after full time, a red card blocks a later event only when both minutes are known and the card came first. Live matches are unchanged (DB-2).
  - Cancelling a team invite sets `declined`, not `removed`. Existing cancelled invites are moved over (data fix) (DB-3).
  - Team managers can't set a profile-linked roster row to `active` directly (DB-4).
  - Accepting a tournament invite is refused once the tournament is concluded; declining still works (DB-5).
  - `v2.resubmit_friendly` (replaced): the logging team's owners/admins/managers can resubmit, not only the person who logged it (DB-6).
- **Destructive?** Data fix only: cancelled-invite rows change status from `removed` to `declined`.
- **Applied:** v2-local ✓ 2026-12-15 · v2-demo ✓ (confirmed 2026-12-16: trigger `team_memberships_guard_activation` present; date applied unknown) · final ☐
- **Rollback:** restore the 0014 versions of the replaced functions/triggers; the invite status change is not reverted automatically.

### `20261214130000_tournament_details_team_logos.sql`

- **Date written:** 2026-12-14 · **Phase:** feedback round 3
- **Summary:** details for tournament cards (team size, registration open/closed, start time) and team pictures.
- **Objects:**
  - `competition_editions`: new columns `team_size` (3–11, null = not set), `registration_open` (default true), `start_time` (time); organisers can update them.
  - `teams.logo_path` (path in `v2-avatars`, `<uid>/team-<timestamp>.webp|jpg|png`); team managers can update it. Trigger `teams_check_logo_path` (`private.check_team_logo_path()`): the path must be in the caller's own folder.
  - Trigger `entry_requests_registration_open` (`private.registration_must_be_open()`): no join requests while registration is closed.
  - `v2.join_edition_by_invite` (replaced): refused while registration is closed.
- **Destructive?** No. Additive only.
- **Applied:** v2-local ✓ 2026-12-14 · v2-demo ✓ (confirmed 2026-12-16: new columns present; date applied unknown) · final ☐
- **Rollback:** drop the triggers, functions and columns; restore the 0011 `join_edition_by_invite`.

### `20261214120000_match_integrity.sql`

- **Date written:** 2026-12-14 · **Phase:** QA fixes (KI-133 … KI-143)
- **Summary:** the database refuses match results that can't happen (discipline, lifecycle, knockouts, shoot-outs, rosters, tournament set-up) and handles two scorekeepers acting at once.
- **Objects:**
  - `private.match_winner(matches)` (new helper).
  - `private.validate_match` (replaced): concluded tournaments frozen; no live/finished more than a day before kick-off; no back to `scheduled` with events; shoot-outs only for level knockout matches (a score change that breaks the tie clears them); next round exists → no re-open, no change of winner; group results frozen once the knockout stage exists; group matches inside one group; one tournament match per team per kick-off.
  - Trigger `matches_void_when_called_off` (`private.void_events_when_called_off()`): cancelled/postponed voids the match's events.
  - `private.validate_match_event` (replaced): locks the match row; events only on live/finished matches and not in concluded tournaments; only active players; one person per side; minute cap (match length + 15, + a third for knockouts); sent-off players can't take part afterwards; a sending-off can't come before that player's later events; second yellow needs a yellow; no two plain yellows; one MOTM.
  - `v2.log_event`, `v2.void_event` (replaced): a placeholder goal and its detailed replacement change in one statement. `v2.adjust_score` (replaced): waits for other scorers (row lock), `skip locked` target.
  - Unique index `match_events_one_motm` (one non-voided MOTM per match).
  - `private.can_score_match` (replaced): a logged friendly can only be changed by the team that logged it.
  - `private.advance_bracket` (replaced): locks the edition row first.
  - `matches.client_request_id` + unique index on `(created_by, client_request_id)`. `v2.log_friendly` gets a 10th parameter `p_client_request_id` (old 9-parameter signature dropped; the app is updated in the same change).
  - `v2.set_edition_concluded` (replaced): refused while a match is live.
  - Trigger `entries_guard` (`private.guard_entry_change()`): a team that has played can't be removed (its unplayed fixtures are deleted with it); no group change after playing in the group. Trigger `competition_editions_guard` (`private.guard_edition_change()`): no format change once fixtures exist. Check `competition_editions_points_order` (win ≥ draw ≥ loss), `NOT VALID` (new writes only).
- **Destructive?** Data: duplicate non-voided MOTM events are voided (earliest kept). On v2-local there were none. Behaviour: cancelling/postponing a match now voids its events.
- **Applied:** v2-local ✓ 2026-12-14 (pgTAP 284/284, new `08_match_integrity`: 62 tests) · v2-demo ✓ (confirmed 2026-12-16: `matches.client_request_id` present; date applied unknown) · final ☐
- **Rollback:** forward-fix only. By hand: restore the 0007–0012 versions of the replaced functions, restore the 9-parameter `log_friendly`, drop the new triggers, helpers, index, constraint and column.

### `20261210120000_feedback_round_2.sql`

- **Date written:** 2026-12-10 · **Phase:** feedback round 2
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
- **Applied:** v2-local ✓ 2026-12-10 (pgTAP 222/222, new `07_feedback_round_2`: 33 tests) · v2-demo ✓ (confirmed 2026-12-11 by a read-only presence check in the SQL Editor) · final ☐
- **Rollback:** forward-fix only. By hand: drop the new functions, trigger, index and table; restore the 0009 `log_friendly` and the 0011 notifications check. Renamed teams are not renamed back.

### `20261209120000_feedback_round.sql`

- **Date written:** 2026-12-09 · **Phase:** feedback round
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
- **Applied:** v2-local ✓ 2026-12-09 (pgTAP 189/189, new `06_feedback_round`: 47 tests) · v2-demo ✓ (confirmed 2026-12-11 by a read-only presence check in the SQL Editor) · final ☐
- **Rollback:** forward-fix only. To undo by hand: restore the 0007/0008/0009 versions of the replaced functions, then drop the new functions, trigger, table and columns.

### `20261205120000_avatars.sql`

- **Date written:** 2026-12-05 · **Phase:** polish
- **Summary:** profile photos.
- **Objects:**
  - `actors.avatar_path`, format-checked: `<uid>/avatar-<ms>.webp|jpg|png`. Column update granted.
  - Trigger `actors_check_avatar_path`: a person can only point at a file in their own folder.
  - Storage bucket `v2-avatars`: public read, 1 MB, WebP/JPEG/PNG.
  - 4 `storage.objects` policies (select/insert/update/delete only inside the user's own folder), named `v2 avatars: …` so they don't clash with the prototype's `logos` policies.
- **Destructive?** No.
- **Applied:** v2-local ✓ (pgTAP 142/142, new `05_avatars` 4 tests) · v2-demo ✓ (confirmed 2026-12-11 by a read-only presence check in the SQL Editor) · final ☐
- **Rollback:** drop the trigger, function, policies and column; empty and delete the bucket.

### `20261204120000_phase2_invites_friendlies_notifications.sql`

- **Date written:** 2026-12-04 · **Phase:** 2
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
- **Applied:** v2-local ✓ (pgTAP 138/138, new `04_phase2` 31 tests) · v2-demo ✓ (confirmed 2026-12-11 by a read-only presence check in the SQL Editor) · final ☐
- **Rollback:** drop the new functions, both tables and the 2 columns, and restore the previous claim functions from 0003.

### `20261203140000_knockout_bracket.sql`

- **Date written:** 2026-12-03 · **Phase:** 1A
- **Summary:** knockout bracket draw and automatic advancement.
- **Objects:**
  - **Columns:** `competition_editions.bracket_size`; `matches.bracket_round`, `matches.bracket_slot` (unique per edition).
  - **Table:** `v2.bracket_seeds` (edition, seed, team), RLS: public read, writes only through the RPC.
  - **Functions:** `private.bracket_round_label`, `private.bracket_winner` (score, then shoot-out), `private.advance_bracket` (creates a tie only when both teams are known; byes for top seeds); `v2.generate_bracket(p_edition, p_teams uuid[])` (organiser only, knockout only, refuses if fixtures exist).
  - **Trigger:** `matches_bracket_advance` after update of status/pens.
- **Destructive?** No. Additive only.
- **Applied:** v2-local ✓ (pgTAP 107/107, incl. `03_bracket` 11 tests) · v2-demo ✓ (confirmed 2026-12-11 by a read-only presence check in the SQL Editor) · final ☐
- **Rollback:** drop the trigger, functions, `bracket_seeds` and the three columns.

### `20261203130000_match_engine_v2.sql`

- **Date:** 2026-12-03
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
- **Applied:** v2-local ✓ (pgTAP 96/96) · v2-demo ✓ (confirmed 2026-12-11 by a read-only presence check in the SQL Editor) · final ☐

### `20261203120000_min_signup_age.sql`

- **Date:** 2026-12-03
- **Summary:** `private.app_settings` (`min_signup_age` = 18); `v2.min_signup_age()` (public, read-only); `complete_onboarding` now uses the setting (FP-1, India 18+).
- **Destructive?** No (`create or replace`, `if not exists`). Re-runnable.
- **Applied:** v2-local ✓ (pgTAP pass) · v2-demo ✓ (confirmed 2026-12-11 by a read-only presence check in the SQL Editor) · final ☐
- **Rollback:** `update private.app_settings set value='13' where key='min_signup_age'`.

### `20261127130000_identity_orgs` · `130100_teams` · `130200_competitions_matches` · `130300_social_messaging`

- **Date:** 2026-11-27
- **Summary:** all V2 parity tables, RLS, RPCs and triggers (see the developer log entry of the same date).
- **Destructive?** No.
- **Applied:** v2-local ✓ (pgTAP 89/89) · v2-demo ✓ (applied by the user via SQL Editor; `v2.teams` readable on 3 Dec) · final ☐
- **To apply to the demo project:** paste each file into the SQL Editor in order, then insert its version into `supabase_migrations.schema_migrations` (as was done for 0001).

### `20261127120000_v2_foundations.sql`

- **Date written:** 2026-11-27 · **Commit:** "db(v2): foundations migration…" on branch `v2`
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

- **Summary:** anon REST reads of 21 tables and `/auth/v1/settings`; JSON export of anon-readable rows to `~/TheScout-backups/2026-11-27-db-anon-export/`. **No writes.**
- **Observed:**
  - row counts in [LIVE_DATABASE_ASSESSMENT.md](../v2/LIVE_DATABASE_ASSESSMENT.md);
  - `mailer_autoconfirm: true`;
  - `logos` bucket present.

### `20261126000000_teams_tournaments.sql`

- **Date written:** 2026-11-26 · **Commit:** `921b59e`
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

### RLS state of the `public` tables (observed 2026-12-16)

- Supabase emailed an `rls_disabled_in_public` warning (issues as of 2026-12-12; it didn't name the table).
- On 2026-12-16 a `pg_class` / `pg_policies` query run by the user showed RLS **on** for every `public` table.
- `player_stats` is the likely cause of the warning: anonymous visitors could read its 4 rows on 2026-11-27 and see none now. It has RLS on, no policies, and still holds 4 rows. Who turned RLS on, and when, is unknown; there's no migration for it.
- Open problems: KI-152 (registry tables writable by any signed-in user), KI-153.

### Registry tables (origin unknown; likely the co-developer's)

- `clubs`, `competitions`, `seasons`, `player_claims`, `verification_records` exist in the prototype project with **no migration or code in this repository**.
- A sixth table, `competition_player_records`, was first seen on 2026-12-16.
- First observed 2026-11-27. Earliest `created_at` seen in the data: 2026-10-08.
- Ownership pending (D-03).

### Pre-2026-11-26: Core tables (dashboard-created, undocumented)

- `profiles`, `posts`, `likes`, `comments`, `messages`, `achievements`, `highlights`, `endorsements`, `player_stats`, `saved_prospects`.
- Created by hand in the Supabase dashboard. **No migration files; policies unknown.**
- Capture them with the full dump described in the assessment §4 before the project is retired.
