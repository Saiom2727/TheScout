# The Scout V2: Product Requirements

**Status:** Draft for review · **Date:** 27 Nov 2026 · **Sport at launch:** Football
**Delivery approach:** clean V2 rebuild; the existing app is a prototype used as reference (see [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md)).

Related: [Current state audit](CURRENT_STATE_AUDIT.md) · [Technical architecture](TECHNICAL_ARCHITECTURE.md) · [Roadmap](IMPLEMENTATION_ROADMAP.md) · [Open decisions](OPEN_DECISIONS.md)

---

## 1. Vision

The Scout gives social networking and football operations equal weight: the social experience of Instagram combined with the sporting identity, activity and performance tracking of Strava.

- **Social side:** people and organisations post, follow, message and get recognised.
- **Football side:** matches are organised, scored and verified. Statistics are derived from what actually happened on the pitch.
- **Combined:** each side feeds the other. A match result becomes a feed item, a goal becomes a stat, and a stat becomes part of a player's identity.

Football comes first. The data model must allow other sports later without a rewrite.

## 2. Users

| User                                      | What they need                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Player**                                | A sporting identity: teams, matches, verified stats, highlights. A way to be discovered.          |
| **Coach / staff**                         | Manage squads, lineups and results; scout players.                                                |
| **Team / club / college / academy admin** | Run an organisation account: roster, invitations, fixtures, posts, multiple co-admins.            |
| **Tournament organiser**                  | Create competitions, register teams, schedule fixtures, delegate scorekeeping, publish standings. |
| **Scorekeeper / referee**                 | Record match events for specific matches without gaining wider admin rights.                      |
| **Pickup organiser**                      | Arrange an informal game, invite participants, record the result.                                 |
| **Fan / follower**                        | Follow players and teams, see results and posts.                                                  |

## 3. Requirements

Each requirement has an ID used by the other documents. **Priority:** P0 = needed for V2 launch, P1 = shortly after launch, P2 = later.

### 3.1 Accounts and identities (ACC)

| ID    | Requirement                                                                                                           | Priority |
| ----- | --------------------------------------------------------------------------------------------------------------------- | -------- |
| ACC-1 | Every individual has exactly one personal account.                                                                    | P0       |
| ACC-2 | Organisation accounts exist for teams, clubs, colleges/universities and academies, separate from personal accounts.   | P0       |
| ACC-3 | A person can hold several global roles at once (e.g. player **and** coach).                                           | P0       |
| ACC-4 | A person can belong to several teams at the same time.                                                                | P0       |
| ACC-5 | A person can manage several organisation accounts.                                                                    | P0       |
| ACC-6 | An organisation can have several administrators with role-based permissions.                                          | P0       |
| ACC-7 | Identity, global roles, organisation membership and organisation permissions are separate concepts in the data model. | P0       |
| ACC-8 | Each personal and organisation account has a unique public handle usable for @mentions. _(implied by SOC-6)_          | P0       |

### 3.2 Team system (TEAM)

| ID     | Requirement                                                                        | Priority |
| ------ | ---------------------------------------------------------------------------------- | -------- |
| TEAM-1 | Supports college/university teams, clubs and community/friendly teams.             | P0       |
| TEAM-2 | Administrators can invite people to a team.                                        | P0       |
| TEAM-3 | Players can request to join a team.                                                | P0       |
| TEAM-4 | Invitations and requests can be approved or rejected.                              | P0       |
| TEAM-5 | Roster spots can exist for people without an account; people can later claim them. | P0       |
| TEAM-6 | A person can have memberships in several teams at once.                            | P0       |
| TEAM-7 | A person can hold several roles within one team (e.g. player and assistant coach). | P0       |
| TEAM-8 | Membership history is kept (who was on the team, in what role, from when to when). | P0       |
| TEAM-9 | Leaving a team never removes historical match participation or statistics.         | P0       |

### 3.3 Social networking (SOC)

| ID     | Requirement                                                                                                 | Priority                  |
| ------ | ----------------------------------------------------------------------------------------------------------- | ------------------------- |
| SOC-1  | Photo and video posts.                                                                                      | P0                        |
| SOC-2  | Reels (short vertical video).                                                                               | P1                        |
| SOC-3  | 24-hour stories.                                                                                            | P1                        |
| SOC-4  | Follow / unfollow people and organisations.                                                                 | P0                        |
| SOC-5  | Likes, comments, sharing; bookmarks.                                                                        | P0 (share & bookmark: P1) |
| SOC-6  | Hashtags and @mentions.                                                                                     | P1                        |
| SOC-7  | Notifications.                                                                                              | P0                        |
| SOC-8  | Real-time direct messaging.                                                                                 | P0                        |
| SOC-9  | Verified athlete and team accounts.                                                                         | P1                        |
| SOC-10 | Organisation accounts can publish posts.                                                                    | P0                        |
| SOC-11 | The feed combines social posts with sporting activity: fixtures, results, team announcements, achievements. | P0                        |

### 3.4 Football operations (FOOT)

| ID      | Requirement                                                   | Priority                       |
| ------- | ------------------------------------------------------------- | ------------------------------ |
| FOOT-1  | Tournaments, leagues, group stages and knockout competitions. | P0 (knockout bracket view: P1) |
| FOOT-2  | Standalone friendly matches between teams.                    | P0                             |
| FOOT-3  | Player-organised pickup games.                                | P1                             |
| FOOT-4  | Match creation and participant management.                    | P0                             |
| FOOT-5  | Fixtures and scheduling.                                      | P0                             |
| FOOT-6  | Lineups, formations and substitutions.                        | P0                             |
| FOOT-7  | Live scorekeeping.                                            | P0                             |
| FOOT-8  | Match timelines.                                              | P0                             |
| FOOT-9  | Team and player statistics.                                   | P0                             |
| FOOT-10 | Matches exist independently of tournaments.                   | P0                             |

### 3.5 Match permissions and verification (VER)

| ID     | Requirement                                                                                         | Priority |
| ------ | --------------------------------------------------------------------------------------------------- | -------- |
| VER-1  | Tournament matches are controlled by the tournament organisers and the scorekeepers they authorise. | P0       |
| VER-2  | For team friendlies, the opposing side must confirm a submitted result.                             | P0       |
| VER-3  | For pickup matches, participants confirm the result.                                                | P1       |
| VER-4  | Disputed and unverified results are clearly distinguishable from verified ones.                     | P0       |
| VER-5  | Creating a standalone team match requires approval from the teams involved.                         | P0       |
| VER-6  | Any registered user can organise a pickup game.                                                     | P1       |
| VER-7  | Match creators and authorised admins can assign one or more scorekeepers.                           | P0       |
| VER-8  | Referees can be given match-specific permissions.                                                   | P1       |
| VER-9  | Scorekeepers do not automatically become team administrators.                                       | P0       |
| VER-10 | Every change to match events is recorded in an audit history.                                       | P0       |

### 3.6 Statistics (STAT)

| ID     | Requirement                                                                                                     | Priority |
| ------ | --------------------------------------------------------------------------------------------------------------- | -------- |
| STAT-1 | Player stats: appearances, starts, substitute appearances, minutes played.                                      | P0       |
| STAT-2 | Player stats: goals, assists, yellow and red cards.                                                             | P0       |
| STAT-3 | Goalkeeper stats: saves, goals conceded, clean sheets.                                                          | P0       |
| STAT-4 | Player of the Match awards.                                                                                     | P1       |
| STAT-5 | Team stats: matches, W/D/L, goals for/against, goal difference, clean sheets, form, standings.                  | P0       |
| STAT-6 | Event types: starting lineups, substitutions, formations, goals, own goals, penalties, missed penalties, cards. | P0       |
| STAT-7 | Statistics are derived from match participation and events wherever possible.                                   | P0       |
| STAT-8 | Manually entered historical statistics are clearly distinguished from verified match-derived ones.              | P0       |

### 3.7 Rankings (RANK)

| ID     | Requirement                                                              | Priority |
| ------ | ------------------------------------------------------------------------ | -------- |
| RANK-1 | Statistical leaderboards.                                                | P1       |
| RANK-2 | Leaderboard filters: competition, season, team, location, position.      | P1       |
| RANK-3 | Optional overall player rating.                                          | P2       |
| RANK-4 | Ratings are position-aware, transparent and only shown with enough data. | P2       |
| RANK-5 | Ratings distinguish verified from unverified performance.                | P2       |
| RANK-6 | Ratings are never presented as an objective measure of ability.          | P2       |

### 3.8 Platform (PLAT)

These requirements are not in the original brief. They are added here because the requirements above depend on them.

| ID     | Requirement                                                                                                                                                                                                    | Why                                                                                                      | Priority         |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------- |
| PLAT-1 | The architecture supports adding other sports (event types, positions, points rules per sport).                                                                                                                | Stated in the vision.                                                                                    | P0 (design only) |
| PLAT-2 | Report and block for posts, comments, messages and accounts.                                                                                                                                                   | Any social product with DMs needs this, especially one involving academies and colleges (likely minors). | P0               |
| PLAT-3 | Platform administrator role for verification, moderation and disputes.                                                                                                                                         | Verification (SOC-9) and disputes (VER-4) need someone to act on them.                                   | P0               |
| PLAT-4 | Privacy controls for personal data (contact email, date of birth, location).                                                                                                                                   | See the audit: profile contact data is currently readable by anyone.                                     | P0               |
| PLAT-5 | Automated tests and CI for permissions and statistics.                                                                                                                                                         | Verification and stats are trust features; regressions would undermine the product.                      | P0               |
| PLAT-6 | Reproducible environments: the database is built only from versioned migrations; local and hosted environments are separate (during the demo phase, V2 shares the prototype's project in its own `v2` schema). | The prototype's schema was partly made by hand in the dashboard and can't be reproduced.                 | P0               |
| PLAT-7 | Accessibility target WCAG 2.2 AA; mobile-first layouts.                                                                                                                                                        | Young users are mostly on phones; scorekeeping happens pitch-side.                                       | P0               |
| PLAT-8 | Error monitoring and structured logs without personal data.                                                                                                                                                    | Production quality; the prototype logged user emails.                                                    | P0               |
| PLAT-9 | Maintained developer documentation: developer log, database changelog, known issues.                                                                                                                           | Two developers working together; nothing claimed without verification.                                   | P0               |

## 4. Non-goals for V2

- Native mobile apps. V2 is a responsive web app; a PWA is worth evaluating.
- Payments, ticketing and registration fees.
- Automated video analysis.
- Sports other than football. The design must allow them, but none ship in V2.
- Ranked or algorithmic feed. V2 starts chronological (see [OPEN_DECISIONS.md](OPEN_DECISIONS.md), D-13).

## 5. Success measures (proposed)

- A tournament organiser can go from sign-up to a published fixture list in under 15 minutes.
- At least 80% of finished tournament matches have at least one goal scorer recorded.
- At least 70% of friendly results are confirmed by the opponent within 72 hours.
- Weekly active users who follow at least one team or player.
- Zero permission-bypass bugs found in RLS tests before each release.
