# The Scout V2: Open Decisions

**Date:** 27 Nov 2026

These decisions are needed before or during implementation. Each has a **recommendation**, but they're product calls for you and your brother to make. **"Needed by"** names the roadmap phase that is blocked until the decision is made.

| ID | Decision | Needed by | Recommendation |
|---|---|---|---|
| D-01 | Organisation vs team model | Phase 1 | Organisation **has many** teams |
| D-02 | One handle table for people and orgs (`actors`) | Phase 1 | Yes |
| D-03 | What happens to the verification tables (clubs, competitions, seasons, player_claims, verification_records) | Phase 0 | Keep as an external registry; link to it |
| D-04 | Migrating existing academy/sponsor *personal* accounts | Phase 1 | Convert to organisations |
| D-05 | Pickup result confirmation rule | Phase 4 | ≥ 2 confirmations per side, no disputes |
| D-06 | Unconfirmed friendly timeout | Phase 4 | 7 days → "unverified" |
| D-07 | Who can create tournaments | Phase 3 | Anyone; verified organisers get a badge |
| D-08 | Entering a team into a tournament without consent | Phase 2/3 | Require team acceptance for teams you don't administer |
| D-09 | Video hosting and processing | Phase 6 / 9 | Supabase Storage for short clips at launch; a streaming provider when reels ship |
| D-10 | Player rating methodology | Phase 11 | Defer; publish the formula before building |
| D-11 | Minors and safeguarding | Phase 1 (policy), Phase 8 (build) | Collect date of birth; restricted defaults under 18 |
| D-12 | Private accounts / follower-only posts | Phase 6 | Public-only at launch |
| D-13 | Feed ordering | Phase 6 | Chronological at launch |
| D-14 | Criteria for verified badges | Phase 8 | Manual review with documented criteria |
| D-15 | Supabase / hosting plan | Before launch | Paid tier before real users |
| D-16 | Handle rules | Phase 1 | 3–30 chars, `a-z0-9_.`, reserved list, one change per 30 days |
| D-17 | Fate of free-form `player_stats` | Phase 5 | Keep as "self-reported", read-only after V2 |
| D-18 | Stat definitions (appearance, minutes, clean sheet) | Phase 5 | See below |
| D-19 | Git workflow between you and your brother | Phase 0 | PRs into `main`, no direct pushes |
| D-20 | What a "season" means for leaderboards | Phase 10 | Tournament-level `season_label`, plus calendar year |

---

## Details

### D-01: Organisation vs team model
- **Option A:** a team *is* an organisation account (one table). This is simpler, but a club or college with several teams needs several accounts, with followers and admins duplicated.
- **Option B (recommended):** an organisation (club, college, academy) **has many** teams. A community team auto-creates a hidden one-team organisation, so simple users never see the extra layer.
- **Why B:** colleges and clubs almost always run several squads (age groups, men's/women's). Retrofitting B later would mean migrating every post, follow and permission.

### D-02: Unified `actors` table
- **Recommended:** yes. Follows, posts, mentions, notifications and verification all point at one `actor_id`, instead of pairs of nullable `profile_id`/`org_id` columns.
- **Cost:** one join when showing names. **Alternative:** polymorphic columns everywhere, which are simpler at first but leak into every query and policy.

### D-03: The verification tables (**needs your brother**)
The live database has `clubs`, `competitions`, `seasons`, `player_claims` and `verification_records`, but no code in this repository uses them (see [CURRENT_STATE_AUDIT.md](CURRENT_STATE_AUDIT.md) §4.3). Questions:
1. Is this your brother's work? Where is its code, and is there an official-records table that `verification_records.record_id` points to?
2. **Recommendation:** treat them as an **external registry** of real-world clubs, competitions and seasons:
   - `organizations.registry_club_id` links an org to a registry club.
   - `tournaments.competition_id` / `season_id` optionally link a hosted tournament to a real competition.
   - `player_claims` + `verification_records` become the `external_verified` / `self_reported` provenance tiers in the stats architecture.
3. **Agree a schema owner and naming boundary** so you don't both create competing tables (e.g. the registry keeps `clubs`; operations keeps `teams`/`organizations`).

### D-04: Existing academy and sponsor accounts
Today, "Academy" and "Sponsor" are roles on a **personal** profile (7 profiles in total). **Recommendation:** for each one, create an organisation of that kind with the same name, make the person its owner, and convert their profile back to a personal profile (prompting them for their real name on next login). With so few users this is cheap now and expensive later.

### D-05: Pickup game confirmation
Options:
- organiser only;
- any one participant from each side;
- **≥ 2 participants per side, with no disputes (recommended)**;
- a majority of participants.

Pickup stats should stay visibly separate from organised football in leaderboards regardless (they're easy to inflate).

### D-06: Friendly confirmation timeout
- If the opponent never responds, the result becomes **unverified after 7 days (recommended)**. It stays visible, labelled, and excluded from verified stats.
- **Alternatives:** auto-verify after N days, which is easy to abuse; or stay pending forever, which clutters the UI.

### D-07: Who can create tournaments
- **Anyone (recommended for growth)**, with a "Verified organiser" badge for organisations that pass review.
- **Alternative:** restrict creation to verified organisations. That's safer, but it blocks the community tournaments you're targeting first.

### D-08: Entering teams without consent
Today a host can add any team to a tournament (audit S4). **Recommendation:** adding a team you don't administer sends an entry invitation; the team appears only once accepted. Teams the host created on the spot (unclaimed teams) can still be added directly.

### D-09: Video
- **Supabase Storage** can store and serve MP4s but doesn't transcode or create adaptive streams.
- **Launch with:** short clips (≤ 60 s, size-capped, compressed in the browser).
- **Before reels:** pick a provider (e.g. Mux, Cloudflare Stream, Bunny Stream). Decide on budget, and on whether uploads are moderated before or after publishing.

### D-10: Player ratings
- **Recommendation:** don't build until leaderboards are live and there is real data.
- Before building: publish the formula (position-specific per-90 metrics), the minimum minutes, and the comparison pool.
- Decide whether ratings appear on profiles at all, or only in leaderboards.

### D-11: Minors and safeguarding (**high priority**)
Academies and colleges imply users under 18. Decide:
- Collecting date of birth (recommended, kept private), and a minimum age to sign up.
- Defaults for under-18s:
  - DMs only from people they follow and from their own team staff;
  - no public contact details;
  - location hidden;
  - ratings hidden.
- Parent/guardian consent where the law requires it. **Get legal advice for your launch country** (e.g. India's Digital Personal Data Protection Act, if launching there, has specific rules for children's data).
- Moderation response times for reports involving minors.

### D-12: Private accounts
- **Launch public-only (recommended)**, with per-post "followers only" as a P1 option.
- Private accounts (approve each follower) affect feed queries, RLS and media URLs (private buckets + signed URLs), so they're best added deliberately later.

### D-13: Feed ordering
- **Chronological + cursor pagination at launch.** Ranking needs engagement data you don't have yet.
- Revisit when feeds get crowded.

### D-14: Verified badges
- Who can be verified: professional or semi-pro players, registered clubs, colleges, academies, organisers.
- What evidence is required: an official roster link, federation registration, or an organisation email domain.
- Who reviews: a platform admin.
- **Recommendation:** start manual, with written criteria, and link it to your brother's registry where possible (e.g. an org linked to an `OFFICIAL_AIFF` club).

### D-15: Supabase plan and hosting
- Free-tier projects pause when inactive and have tighter storage, Realtime and backup limits.
- **Recommendation:** move to a paid tier before inviting real tournament hosts, mainly for backups and no pausing. Check current limits on Supabase's pricing page.
- Hosting: Vercel for Next.js.

### D-16: Handles
Rules:
- Unique, case-insensitive, 3–30 chars, `a-z 0-9 _ .`
- Reserved list: `admin`, `support`, `scout`, route names, etc.
- One change per 30 days. The old handle stays reserved for 30 days.

Existing users get generated handles and are asked to confirm them on next login.

### D-17: Free-form `player_stats`
**Keep** the 4 existing rows, display them as "Self-reported", and stop accepting new free-form entries once match-derived stats exist. Your brother's claim flow is the structured replacement for historical stats.

### D-18: Stat definitions (needs sign-off)
| Stat | Proposed definition |
|---|---|
| Appearance | In the matchday lineup **and** played > 0 minutes (or, with no lineup recorded, appears in any event) |
| Start | Listed as a starter |
| Sub appearance | Came on via a `sub_on` event |
| Minutes | From kick-off or the `sub_on` minute to the `sub_off` minute, red card, or the match length; stoppage time ignored |
| Clean sheet | Goalkeeper (and, optionally, defenders) on the pitch ≥ 60 minutes with zero goals conceded while on the pitch |
| Goals conceded (GK) | Opponent goals (including own goals by the GK's team) while the keeper is on the pitch |
| Assist | Recorded by the scorekeeper on a goal; no assist on own goals or penalties won |
| Player of the Match | Chosen by the tournament organiser or scorekeeper; one per match |

### D-19: Git workflow
- Right now all the sports work is **uncommitted on one machine** (audit §2).
- **Recommendation:** commit and push it immediately, then use short-lived feature branches with pull requests into `main`, and CI must pass before merging.
- No schema changes in the dashboard; migrations only.

### D-20: Seasons
- **Hosted tournaments:** a `season_label` (e.g. "2026", "2026-27") set by the organiser.
- **Friendlies and pickup games:** fall into a calendar-year season.
- **Registry competitions:** use your brother's `seasons` table.

Leaderboards filter by these labels.
