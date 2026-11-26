# The Scout V2: Open Decisions

**Revision 2 (clean rebuild) · 27 Nov 2026**

Each decision has a recommendation, but they're product and ownership calls for you and your brother. **"Blocks"** is the earliest roadmap phase ([IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md)) that can't start without it. Record the answer in the **Decision** column and in the [developer log](../development/DEVELOPER_LOG.md).

## Needed before P1 (Foundations)

| ID | Question | Recommendation | Decision |
|---|---|---|---|
| D-03 | What are the registry tables (clubs, competitions, seasons, player_claims, verification_records) and who owns them? | Move into a `registry` schema in V2; import the 41 reference rows (+ claims) | _open_ |
| D-21 | New Supabase projects for V2, or reuse the prototype project? | **New** staging + production projects; prototype frozen | _open_ |
| D-23 | Hosting and environments | Vercel (previews → staging, production from `main` after launch) | _open_ |
| D-24 | Error monitoring | Sentry (free tier) or Vercel's built-in observability; pick one | _open_ |
| D-25 | Repository layout | Single Next.js app, `src/features/<domain>` (architecture §2) | _open_ |
| D-26 | UI component foundation | In-house kit on accessible headless primitives (Radix UI, shadcn-style copy-in components) | _open_ |
| D-28 | Bot protection on sign-up | Supabase Auth CAPTCHA (Cloudflare Turnstile or hCaptcha) from day one | _open_ |
| D-19 | Git workflow and review | `v2` branch; feature branches + PRs; the other brother reviews; CI required | _open_ |

## Needed before P2 (Identity & organisations)

| ID | Question | Recommendation | Decision |
|---|---|---|---|
| D-01 | Organisation vs team model | An organisation **has many** teams; community teams get a hidden org | _open_ |
| D-02 | One handle space (`actors`) for people and orgs | Yes | _open_ |
| D-11 | Minors and safeguarding | Collect a private date of birth; minimum sign-up age; restricted defaults under 18; legal advice for the launch country | _open_ |
| D-16 | Handle rules | 3–30 chars, `a-z 0-9 _ .`, reserved list, one change per 30 days | _open_ |

## Needed during the football track (P3–P7)

| ID | Question | Recommendation | Decision |
|---|---|---|---|
| D-07 | Who can create competitions | Anyone; verified organisers get a badge | _open_ |
| D-08 | Entering a team without its consent | Entry invitation; the team must accept (unless the organiser administers it) | _open_ |
| D-20 | Seasons for filtering | Edition `season_label`; friendlies and pickups by calendar year; registry seasons for external records | _open_ |
| D-05 | Pickup confirmation rule | ≥ 2 confirmations per side, no disputes | _open_ |
| D-06 | Unanswered friendly result | Becomes `expired` (shown as unverified) after 7 days | _open_ |
| D-18 | Stat definitions | See below; needs sign-off | _open_ |
| D-17 | Historical stats entry | Structured `career_entries` (self-reported) + registry-verified claims; no free-form stats | _open_ |

## Needed during the social track (P8–P10)

| ID | Question | Recommendation | Decision |
|---|---|---|---|
| D-09 | Video hosting | Short clips in Supabase Storage at launch; a streaming provider (Mux / Cloudflare Stream / Bunny) for reels | _open_ |
| D-12 | Private accounts | Public-only at launch; "followers only" posts later | _open_ |
| D-13 | Feed ordering | Chronological at launch | _open_ |
| D-14 | Verified-badge criteria | Manual review with written criteria; registry link as evidence | _open_ |
| D-27 | Endorsements and coach shortlists (prototype features not in the V2 brief) | Defer to post-launch; revisit with scouting features | _open_ |

## Needed before launch (P11)

| ID | Question | Recommendation | Decision |
|---|---|---|---|
| D-15 | Supabase plan | Paid tier for production (backups, no pausing) | _open_ |
| D-22 | What to import from the prototype | Invite the ~7 prototype users to re-register (no account migration); import registry data; re-create the 2 teams / 1 tournament by hand if wanted; drop the rest | _open_ |
| D-10 | Player rating methodology | Post-launch; publish the formula before building | _open_ |

## Superseded by the clean rebuild

| ID | Was | Now |
|---|---|---|
| D-04 | Convert prototype academy/sponsor *profiles* into orgs in place | Folded into **D-22**. No in-place migration; users recreate orgs in V2. |
| D-17 (rev 1) | Keep free-form `player_stats` as self-reported | Replaced by the new D-17 (structured career entries) |

---

## Details for the most consequential decisions

### D-03: Registry tables (**needs your brother**)
The prototype database contains `clubs` (21), `competitions` (10), `seasons` (10), `player_claims` (2) and `verification_records` (1), with no code in this repository ([LIVE_DATABASE_ASSESSMENT.md](LIVE_DATABASE_ASSESSMENT.md)). Proposal:
- In V2 they live in a separate **`registry` schema**: external, real-world reference data (federation clubs, leagues, seasons) and claim verification.
- That avoids the name clash with V2's own `competitions` (platform-hosted).
- Links:
  - `organizations.registry_club_id`
  - `competitions.registry_competition_id`
  - `career_entries.evidence` → `registry.verification_records`

Questions for your brother:
1. Where's the code that fills these tables (scraper, manual entry)?
2. What does `verification_records.record_id` point at?
3. Does he want to own the registry module in V2?

### D-21: New Supabase projects
- **Why new:** the prototype schema was partly created in the dashboard, its policies aren't in source control, and it carries prototype tables V2 doesn't want. A fresh project built only from migrations is reproducible and reviewable.
- **Cost:** one more project; users re-register (only ~7 exist).
- **Alternative:** a new schema inside the old project. That's cheaper, but it mixes old and new policies, auth settings and storage.

### D-22: Prototype data
Very little to import (see the assessment).
- **Recommended:**
  1. Email the prototype users an invite.
  2. Import registry rows with a one-off script.
  3. Don't migrate `auth.users`: password hashes can be migrated, but it's not worth the risk for 7 accounts.
  4. Re-create test teams by hand.

### D-11: Minors (high priority)
Academies and colleges mean users under 18. Before P2, decide:
- the minimum age;
- date-of-birth collection (private);
- under-18 defaults: DMs from followed accounts and own-team staff only, no public contact details, hidden location and ratings;
- guardian consent where the law requires it (e.g. India's Digital Personal Data Protection Act, if launching in India).

**Get legal advice before launch.**

### D-18: Stat definitions (proposed)
| Stat | Definition |
|---|---|
| Appearance | In the lineup and played > 0 min; with no lineup recorded, appears in any event |
| Start | Listed as a starter |
| Sub appearance | Entered via `sub_on` |
| Minutes | Kick-off or `sub_on` → `sub_off`, red card or full time; stoppage time ignored |
| Clean sheet | GK on the pitch ≥ 60 min with 0 goals conceded while on the pitch |
| Goals conceded (GK) | Opponent goals (incl. own goals) while the keeper is on the pitch |
| Assist | Recorded on a goal; none on own goals |
| Player of the Match | One per match, chosen by an organiser or scorekeeper |

### D-01 / D-02
Detailed in [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md) §5.1–5.2:
- **D-01:** an organisation has many teams, because clubs and colleges run several squads.
- **D-02:** a unified `actors` handle table, so follows, posts, mentions and verification point at one id for people and orgs alike.
