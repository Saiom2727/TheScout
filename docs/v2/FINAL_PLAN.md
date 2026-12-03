# The Scout: Final Build Plan (agreed baseline)

**Date:** 3 Dec 2026 · **Status:** working plan. Change it only in this file, and log changes in the developer log.

**Sources**

- `The-Scout-Build-Blueprint.pdf` (v1.0) is the product spec of record. It **supersedes** `The Scout — Product & Technical Build Blueprint.pdf`.
- This file records how the spec maps onto the code that already exists on branch `v2`, what we build first, and what waits.

**Rule:** if something already works, keep it, unless the spec's version fixes a real problem. New behaviour goes in new migrations; nothing shipped is rewritten for naming alone.

---

## 1. Verdict on blueprint v1.0

**Strengths: adopt as written**

- **Section 0 fixes:**
  - F3 trust separate from status
  - F4 score derived from events, including unattributed goals
  - F5 clear event types
  - F6 shoot-outs
  - F8 assists linked to goals
  - F9 idempotent taps
  - I4 void, never delete
  - W1 OTP for the iPhone app
  - W2–W5 share-card pitfalls
  - W6 static-only service worker
  - W8 retry chip, no offline queue
- **Stage 1 = tournaments + friendlies + share cards.** Social (Stage 2) stays behind flags, with go/no-go gates.
- **Pilot playbook and metrics.** Share cards per match is the north star.

**Too heavy for launch: postponed (§4)**

- the entry + squad-confirmation workflow (M8);
- the full organiser checklist dashboard (M11);
- walkovers and abandon policies (F15, F16);
- the head-to-head and fair-play tie-breakers editor (F17);
- dynamic OG images;
- 30-day handle-change redirects.

**Equivalent to what we built: keep ours**

| Spec                                               | Existing V2 code                                                                                                                  | Decision                                                                                                               |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `players` identity table referenced by events (F1) | `team_memberships` rows act as player identities; events reference them; claims set `profile_id`; stats aggregate by `profile_id` | **Keep.** Same guarantee (no event rewrites on claim). Add the F2 same-match conflict check to `resolve_roster_claim`. |
| actor kinds person / club / team                   | person / organization (a standalone team gets a community org)                                                                    | **Keep.**                                                                                                              |
| no table write grants at all, RPC-only (I7)        | Server actions + RLS + column grants; RPCs for multi-step                                                                         | **Keep** for existing tables. **New** match-engine writes go RPC-only.                                                 |
| `tournaments` table                                | `competitions` + `competition_editions`                                                                                           | **Keep** (seasons are a bonus).                                                                                        |
| social built in Stage 2                            | Posts, likes, comments, follows, DMs already built                                                                                | **Keep; hide behind a flag** until the Stage 2 gates.                                                                  |

---

## 2. Decisions taken in this plan

| #    | Decision                                                                                                                                                                          | Why                                                                                                                                                                                   |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FP-1 | **Launch 18+ only in India (P1 in blueprint §0.3)**; under-18 sign-ups blocked with friendly copy until a guardian-consent flow exists. Other countries: 13+ with minor defaults. | DPDP Act 2023: a "child" is under 18, and processing their data needs verifiable parental consent. Lowest-risk legal position for a pilot. **Get legal review before public launch.** |
| FP-2 | Feature flag `social` (env/server-side). Off = Feed, Messages, Follow buttons hidden; tables stay.                                                                                | Spec I9 + Stage 2 gates; no throwaway work.                                                                                                                                           |
| FP-3 | Pilot runs on the shared Supabase project (D-21) until the go-live hardening phase; then a new production project.                                                                | Already decided; avoids blocking the pilot.                                                                                                                                           |
| FP-4 | Transactional email via Resend (or Brevo) before OTP goes live.                                                                                                                   | Supabase's built-in SMTP is rate-limited and not for real users.                                                                                                                      |
| FP-5 | The scorekeeper flow is the top UX priority: < 3 s per event, a tap-pad that works on a ₹10k Android phone.                                                                       | Blueprint §10.1; the pilot fails if scoring is slow.                                                                                                                                  |

---

## 3. Build order (from the current code)

Sizes assume two people, part-time. **Track A** (match engine) and **Track B** (cards and app shell) can run in parallel after Phase 0.

### Phase 0: pilot-ready on what exists · ~3 days

- [x] Apply migrations 0002–0005 to the shared project (done by the user; `v2.teams` confirmed on 3 Dec).
- [ ] Apply migration 0006 (min age) via SQL Editor; set the Auth URLs; deploy to Vercel.
- [x] Flag `social` off (FP-2): feed, messages, follows and posts hidden; Home is a football dashboard.
- [x] Minimum age 18 (FP-1): migration 0006 (setting `min_signup_age`), onboarding uses it, pgTAP updated.
- [ ] Seed a demo tournament; run **one real tournament** with one organiser (you score it).
- **Done when:** a real tournament has been scored end to end on phones.

### Phase 1 · Track A: match engine v2 · ~2 weeks

- [x] `matches.trust` (pending / confirmed / verified / disputed / void) separate from status (F3). Tournament full-time → organiser **Lock** (auto-lock after 15 min grace) → verified.
- [x] Events: void instead of delete (I4); `client_event_id` unique (F9); `parent_event_id` for assists (F8); `second_yellow`, MOTM.
- [x] Score = f(events) only (I3): the manual ± becomes an "unattributed goal" event; `attribute_goal()` later (F4).
- [x] Tap-Pad screen `/matches/[id]/score`: full-screen, big buttons, undo, retry chip (W8), wake lock.
- [x] Knockout: bracket builder + auto-advance + shoot-out required on a level score (F6). Migration 0008. _Auto-lock and a live clock are not built yet._
- [x] Trust badge component on every score and stat.
- _Built 3 Dec, with deviations:_ auto-lock after 15 min is not built (manual Lock only); assists stay a column on the goal row instead of a `parent_event_id` child event (equivalent: voiding the goal voids the assist); the minute is typed by hand (no live clock); MOTM and second yellow added. **Knockout bracket still to do.**
- **Done when:** the spec's E2E #4/#5 equivalents pass; double-tap creates one goal; a second browser sees updates within 2 s.

### Phase 1 · Track B: share cards + installable app · ~2 weeks

- [x] **Share Card Studio** (full-time + player built; table/top-scorer layout not yet): 3 layouts (full-time, player, table/top scorers) × 2 formats (9:16, 4:5), 3 templates, own photo processed in the browser only, QR + watermark, Web Share/Download (W2–W5).
- [x] PWA: `manifest.ts`, icons, static-only `sw.js`, offline page, install prompt (Android + iOS guide).
- [x] OTP sign-in (6 digits; custom SMTP still to set up) + `/auth/confirm?token_hash` (W1), on custom SMTP (FP-4).
- [x] Basic OG metadata (match image only; tournament/profile use the default title) (static image is fine) for match, tournament and profile links.
- **Done when:** a card is shared to Instagram Stories and WhatsApp from both an iPhone and an Android phone; the app installs on both.

### Phase 2: friendlies, invites, notifications · ~2 weeks

- [x] Friendly **log** (5-step, one page with 5 numbered parts) with a registered or name-only opponent (U3) → Pending → opponent Confirm/Dispute (U2). No propose/accept flow yet.
- [x] Invite by @handle (players to teams; teams to competitions) (search-as-you-type, U6) → invited → accept/decline; re-invite = new row.
- [x] `notifications` table + bell (Realtime) for invites, claims, confirm requests, disputes.
- [x] Claim conflict check (F2); profile stats filters by trust bucket (Verified / Confirmed / Pending, never blended).

### Phase 3: hardening → local-market launch · ~1–2 weeks

- [ ] Rate limits (S6), stable error codes (S7), CSP with nonces, leaked-password protection if the plan allows.
- [ ] Report button + admin list (moderation queue P1), terms, privacy, takedown contact.
- [ ] New production Supabase project + backups; privacy-friendly analytics.
- [ ] Spec checklists §8.4 (devices) and §8.5 (security) ticked.

### P1: after pilot feedback (pick by what organisers ask for)

- Entry + squad confirmation flow and readiness (spec M8)
- Organiser "Needs your action" dashboard (M11)
- Walkover / abandon policies (F15/F16)
- Head-to-head and fair-play tie-breakers (F17)
- Web Push (installed apps)
- Handle change with redirect
- CSV export / printable fixtures
- Sponsor slot on cards
- Guardian-consent flow (would allow under-18s in India)
- Dynamic OG images

### Stage 2: social on (only when the spec §10 gates are met)

- Flip `social` per city.
- Backfill the feed from activity posts.
- Then add photo posts, hashtags and mentions, team chats, moderation queue.

---

## 4. Existing work this plan keeps

- **Database:** foundations, identity/orgs, teams + claims, competitions/matches/audit, social/messaging (89 pgTAP tests).
- **App:** auth, onboarding, profiles, orgs, teams, tournaments (round-robin, table, stats, staff), match centre + live refresh, feed/messages (to be hidden by FP-2).
- **Known gaps:** see [KNOWN_ISSUES.md](../development/KNOWN_ISSUES.md) (KI-111…118). This plan schedules each of them.

## 5. How we work

- One PR per checklist item where possible. CI green. Developer log updated (see CONTRIBUTING.md).
- **Split between the two of you:** one person owns Track A (database + match engine), the other owns Track B (cards, PWA, auth UI). Review each other's PRs.
- Every phase ends with a phone test at a real pitch, not just in the browser.
