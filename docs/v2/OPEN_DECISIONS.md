# The Scout V2: Open Decisions

**Revision 2 (clean rebuild) · 27 Nov 2026**

Each decision has a recommendation, but they're product and ownership calls for you and your brother. **"Blocks"** is the earliest roadmap phase ([IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md)) that can't start without it. Record the answer in the **Decision** column and in the [developer log](../development/DEVELOPER_LOG.md).

## Needed before P1 (Foundations)

| ID   | Question                                                                                                            | Recommendation                                                                             | Decision                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-03 | What are the registry tables (clubs, competitions, seasons, player_claims, verification_records) and who owns them? | Move into a `registry` schema in V2; import the 41 reference rows (+ claims)               | _open_                                                                                                                                            |
| D-21 | New Supabase projects for V2, or reuse the prototype project?                                                       | Reuse during development via a separate `v2` schema                                        | **Decided 2026-11-27:** keep the existing project for now; V2 tables live in their own `v2` schema; a new project is made for the final version   |
| D-23 | Hosting and environments                                                                                            | Vercel (previews → staging, production from `main` after launch)                           | **Accepted 2026-11-27:** Vercel when you're ready to deploy (needs your Vercel account; not set up yet)                                           |
| D-24 | Error monitoring                                                                                                    | Sentry (free tier) or Vercel's built-in observability; pick one                            | **Deferred 2026-11-27:** demo phase logs via `reportError()` (no personal data); plug in a monitoring service before the final version            |
| D-25 | Repository layout                                                                                                   | Single Next.js app, `src/features/<domain>` (architecture §2)                              | **Accepted 2026-11-27:** implemented in P1                                                                                                        |
| D-26 | UI component foundation                                                                                             | In-house kit on accessible headless primitives (Radix UI, shadcn-style copy-in components) | **Accepted 2026-11-27:** Tailwind + small in-house kit (`src/ui`) with `tailwind-merge`; Radix primitives get added with the first dialog or menu |
| D-28 | Bot protection on sign-up                                                                                           | Not needed while V2 is a demo for teammates and friends                                    | **Decided 2026-11-27:** no bot protection for now; revisit before any public launch                                                               |
| D-19 | Git workflow and review                                                                                             | `v2` branch; feature branches + PRs; the other brother reviews; CI required                | **Accepted 2026-11-27** (recommendation, on approval to start V2): see CONTRIBUTING.md                                                            |

## Needed before P2 (Identity & organisations)

| ID   | Question                                        | Recommendation                                                                                                          | Decision |
| ---- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------- |
| D-01 | Organisation vs team model                      | An organisation **has many** teams; community teams get a hidden org                                                    | _open_   |
| D-02 | One handle space (`actors`) for people and orgs | Yes                                                                                                                     | _open_   |
| D-11 | Minors and safeguarding                         | Collect a private date of birth; minimum sign-up age; restricted defaults under 18; legal advice for the launch country | _open_   |
| D-16 | Handle rules                                    | 3–30 chars, `a-z 0-9 _ .`, reserved list, one change per 30 days                                                        | _open_   |

## Needed during the football track (P3–P7)

| ID   | Question                            | Recommendation                                                                                         | Decision |
| ---- | ----------------------------------- | ------------------------------------------------------------------------------------------------------ | -------- |
| D-07 | Who can create competitions         | Anyone; verified organisers get a badge                                                                | _open_   |
| D-08 | Entering a team without its consent | Entry invitation; the team must accept (unless the organiser administers it)                           | _open_   |
| D-20 | Seasons for filtering               | Edition `season_label`; friendlies and pickups by calendar year; registry seasons for external records | _open_   |
| D-05 | Pickup confirmation rule            | ≥ 2 confirmations per side, no disputes                                                                | _open_   |
| D-06 | Unanswered friendly result          | Becomes `expired` (shown as unverified) after 7 days                                                   | _open_   |
| D-18 | Stat definitions                    | See below; needs sign-off                                                                              | _open_   |
| D-17 | Historical stats entry              | Structured `career_entries` (self-reported) + registry-verified claims; no free-form stats             | _open_   |

## Needed during the social track (P8–P10)

| ID   | Question                                                                   | Recommendation                                                                                              | Decision |
| ---- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------- |
| D-09 | Video hosting                                                              | Short clips in Supabase Storage at launch; a streaming provider (Mux / Cloudflare Stream / Bunny) for reels | _open_   |
| D-12 | Private accounts                                                           | Public-only at launch; "followers only" posts later                                                         | _open_   |
| D-13 | Feed ordering                                                              | Chronological at launch                                                                                     | _open_   |
| D-14 | Verified-badge criteria                                                    | Manual review with written criteria; registry link as evidence                                              | _open_   |
| D-27 | Endorsements and coach shortlists (prototype features not in the V2 brief) | Defer to post-launch; revisit with scouting features                                                        | _open_   |

## Needed before launch (P11)

| ID   | Question                          | Recommendation                                                                                                                                                   | Decision                                                                      |
| ---- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| D-15 | Supabase plan                     | Paid tier for production (backups, no pausing)                                                                                                                   | Deferred: free tier while V2 is a demo; decide with the final-version project |
| D-22 | What to import from the prototype | Invite the ~7 prototype users to re-register (no account migration); import registry data; re-create the 2 teams / 1 tournament by hand if wanted; drop the rest | _open_                                                                        |
| D-10 | Player rating methodology         | Post-launch; publish the formula before building                                                                                                                 | _open_                                                                        |

## Superseded by the clean rebuild

| ID           | Was                                                             | Now                                                                     |
| ------------ | --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| D-04         | Convert prototype academy/sponsor _profiles_ into orgs in place | Folded into **D-22**. No in-place migration; users recreate orgs in V2. |
| D-17 (rev 1) | Keep free-form `player_stats` as self-reported                  | Replaced by the new D-17 (structured career entries)                    |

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

### D-21: Supabase project (decided 2026-11-27)

**Decision:** V2 is a demo for teammates and friends for now, so it reuses the existing Supabase project. A new project is created when the final version is built.

**How the two share one project:**

- **Tables:** all V2 tables, functions and policies live in a Postgres schema named **`v2`**, created only by migrations in the repository. The prototype's `public` tables are never touched, so the prototype keeps working, and table names like `profiles`, `teams` and `posts` don't collide.
- **Accounts:** `auth.users` is shared, so prototype accounts can log in to V2 (a `v2.profiles` row is created on first V2 login).
- **Files:** V2 storage buckets are prefixed `v2-` (e.g. `v2-media`, `v2-avatars`).
- **One dashboard step (you):** add `v2` under Project Settings → Data API → Exposed schemas. The V2 app then uses the Supabase client with `db: { schema: 'v2' }`.
- **Moving to the final project:** apply the same migrations to the new project, with no `v2` prefix needed if the old tables aren't there.

**Accepted trade-offs:**

- one shared set of auth settings (email confirmation currently off);
- free-tier limits, and the project pauses when idle;
- an auth trigger added for V2 would also fire on prototype sign-ups (harmless: it only creates a `v2` profile row).

### D-22: Prototype data

Very little to import (see the assessment).

- **Recommended:**
  1. Email the prototype users an invite.
  2. Import registry rows with a one-off script (or read them in place while V2 shares the project).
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

| Stat                | Definition                                                                      |
| ------------------- | ------------------------------------------------------------------------------- |
| Appearance          | In the lineup and played > 0 min; with no lineup recorded, appears in any event |
| Start               | Listed as a starter                                                             |
| Sub appearance      | Entered via `sub_on`                                                            |
| Minutes             | Kick-off or `sub_on` → `sub_off`, red card or full time; stoppage time ignored  |
| Clean sheet         | GK on the pitch ≥ 60 min with 0 goals conceded while on the pitch               |
| Goals conceded (GK) | Opponent goals (incl. own goals) while the keeper is on the pitch               |
| Assist              | Recorded on a goal; none on own goals                                           |
| Player of the Match | One per match, chosen by an organiser or scorekeeper                            |

### D-01 / D-02

Detailed in [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md) §5.1–5.2:

- **D-01:** an organisation has many teams, because clubs and colleges run several squads.
- **D-02:** a unified `actors` handle table, so follows, posts, mentions and verification point at one id for people and orgs alike.
