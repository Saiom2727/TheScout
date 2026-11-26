# THE SCOUT: Feature Overview

A list of everything the app does today, grouped by area.
Last updated: 27 Nov 2026.

**Where things live**
- **Core social features** (accounts, feed, profiles, discover, messages) are on `main`.
- **Sports features** (teams, tournaments, matches, live scoring) are on the `feature/tournaments` branch. They need the SQL migration in `supabase/migrations/20261126000000_teams_tournaments.sql` to be run once in the Supabase SQL Editor.

---

## 1. Accounts & onboarding

- **Sign up / log in** with email and password (Supabase Auth). Errors are shown on the login page.
- **Sign out** from the navbar.
- **Onboarding**: new users enter their name (or organisation name) and choose a role:
  - Athlete
  - Coach / Staff
  - Academy
  - Sponsor
- Logged-in users who haven't finished onboarding are sent back to it when they open the feed.

## 2. Profiles (`/profile/[id]`)

Each profile's layout and colour theme depend on the role.

**Profile details** (edited at `/edit-profile`)
- Name, sport, position, experience level (Amateur / Semi-Pro / Professional), location, bio
- Athletes only: height and weight
- Team name
- Contact email, website, Instagram and LinkedIn links

**Athlete content**
- **Highlight videos**: add a title and a video URL. YouTube links play inline; other links open in a new tab. You can delete them.
- **Career timeline**: milestones with a title, organisation and date. Each is typed as Award / Trophy, Joined Team or Championship. You can delete them.
- **Player stats**: free-form stats per season (e.g. "2024 · Goals · 20"). You can delete them.
- **Endorsements**: written by coaches and shown with a link to the coach's profile.

**Coach tools**
- **Endorse** an athlete from their profile.
- **Save to shortlist** (or remove) from an athlete's profile.
- **My Shortlist**: the coach's own profile lists their saved athletes.

**Everyone**
- A **Message** button on other people's profiles opens a chat.
- *(feature/tournaments)* A **Teams & stats** card lists every team the person is on, with their role, number and position. It also shows career goals, assists and cards from logged matches.

## 3. Feed (`/`)

- A chronological feed of posts from everyone. You must be logged in.
- **Create** text posts.
- **Edit** or **delete** your own posts (delete asks for confirmation).
- **Like / unlike** posts.
- **Comment** on posts. Comments show the commenter's name.

## 4. Discover (`/discover`)

- Browse everyone who has completed onboarding. You must be logged in.
- **Filters** (combinable, kept in the URL so searches can be shared):
  - Name search
  - Role: Athletes / Coaches / Academies / Sponsors
  - Sport
  - Experience level

## 5. Messaging (`/inbox`)

- One-to-one direct messages between users.
- A conversation list showing everyone you've messaged, with their role.
- Full message history per conversation.
- **Note:** new incoming messages appear only after a page refresh. The chat is not real-time yet, even though the README says it is.
- **Note:** messages have an `is_read` field and a `markChatAsRead` function exists, but nothing calls it, so messages are never marked as read and there's no unread indicator.

---

## 6. Teams *(feature/tournaments)*

**Browse & create**
- `/teams`: a grid of all teams with search by name.
- `/teams/new`: create a team. You become its admin.
  - Fields: name, short name (up to 4 letters, used on badges), sport, city, year founded, bio, crest/logo upload (PNG/JPG/WebP, max 2 MB), and team colour (preset swatches or a custom picker).
  - With no logo, the team gets an automatic badge with its initials in the team colour.

**Team page** (`/teams/[slug]`)
- A header in the team's colour with the crest, name, city, sport and founding year.
- Counters: Players / Won / Drawn / Lost (from finished matches).
- **Squad**: player cards grouped by position (Goalkeepers / Defenders / Midfielders / Forwards). Each card shows the shirt number, a captain badge, and the player's goals and assists.
- **Coaches & staff**: a separate list with titles (Head Coach, Physio, etc.).
- **Competing in**: the tournaments the team is entered in.
- **Next up**: upcoming fixtures. **Recent results**: the last 6 results.

**Roster management** (`/teams/[slug]/manage`, team admin only)
- **Add players**: name, shirt number (taken numbers are shown), position, captain.
- **Add coaches / staff**: name and title, with suggestions for common titles.
- One person can be both a player and a coach.
- **Remove** someone from the roster. Their past goals and cards stay on record.
- **Edit team details**: everything from the create form.

**Claiming a roster spot**
- Hosts can register players who don't have an account yet.
- A logged-in user can tap **"This is me"** on an unlinked roster spot.
- The team admin sees the request in a **Profile claims** box and approves or rejects it.
- On approval, the spot (and all its stats) is linked to that person's profile.

## 7. Tournaments *(feature/tournaments)*

**Hub** (`/tournaments`)
- **Live now**: every match currently in progress across the platform.
- **You're hosting**: your own tournaments.
- **Happening now / Upcoming / Completed**: sorted automatically by the tournament dates.
- Each tournament card shows the logo, sport, format, dates, location and number of teams.

**Create** (`/tournaments/new`)
- Name and format: **League**, **Groups** or **Knockout**.
- Sport (Football, Futsal, Hockey, Basketball, Handball), location, start and end dates, description, logo and accent colour.

**Tournament page** (`/tournaments/[slug]`) has these tabs:
- **Matches**: live matches, then fixtures grouped by round, then results. A side panel shows matches played, matches remaining and total goals.
- **Table**: league standings (P, W, D, L, GF:GA, GD, Pts) with the last-5 form. Tables are split by group when groups are used. Ties are broken by goal difference, then goals scored.
- **Stats**: Top scorers (the leader is highlighted), Assists, and Discipline (yellow and red cards).
- **Teams**: all entered teams, grouped by group.
- **Manage**: visible to the host only.

**Host dashboard** (`/tournaments/[slug]/manage`)
- **Progress checklist**: Teams → Players → Fixtures → Results. Each step ticks off automatically.
- **Add teams**: create a new team on the spot, or add one of your existing teams. Assign a group if the tournament uses groups.
- Each team row shows its player count (highlighted when the team has no players yet) and links to its roster page.
- **Remove** a team from the tournament.
- **Auto-schedule**: generates a full round-robin in one click, within each group. Options:
  - First kick-off time
  - Days between rounds
  - Home & away (each pair plays twice)
  - Home games are balanced across teams.
- **Add a single fixture**: home, away, kick-off, round name (suggestions like Quarter-final, Final) and venue.
- **Settings**: edit the details and the points system (win / draw / loss; 3 / 1 / 0 by default).
- **Delete** the tournament. Its matches are deleted too; teams and players are kept.

## 8. Matches & live scoring *(feature/tournaments)*

**Match page** (`/matches/[id]`), public
- A scoreboard in both teams' colours showing the crests, a large score and the status (kick-off time / LIVE / Full time / Postponed / Cancelled).
- The penalty shoot-out score is shown when there was one.
- Round name and venue.
- **Event timeline**: goals, penalty goals, own goals, missed penalties, yellow and red cards. Each shows the minute, player and assist, with home events on the left and away events on the right.
- **Live updates**: the page refreshes automatically for everyone watching when the score or events change (Supabase Realtime).

**Scorekeeper panel** (only the tournament host sees it on the match page)
- **Status**: Not started / Live / Full time / Postponed / Cancelled.
- **Quick score +/-** for each team, for goals where the scorer isn't known.
- **Log an event**:
  - Choose the team, event type and minute.
  - Choose the player from that team's roster, or "Unknown".
  - Goals can also record an assist.
  - Logging a goal **updates the score automatically**. An own goal counts for the other team, and deleting a goal takes it back off the score.
- **Delete** individual events.
- **Match details**: kick-off time, round, venue and penalty shoot-out score.
- **Delete** the match.

---

## 9. Design & navigation

- **Desktop**: a top navbar with Feed, Tournaments, Teams, Discover, Messages and Me. The current page is highlighted.
- **Mobile**: a bottom tab bar (Feed, Cups, Teams, Discover, Inbox, Me).
- **Style**:
  - Off-white background with near-black panels and an electric-lime accent.
  - Team colours are used on team pages and scoreboards.
  - **Barlow Condensed** for headlines, scores and shirt numbers; **Geist** for body text.
- **Times** are shown in each viewer's own timezone.
- **Accessibility**: animations are turned off for users who prefer reduced motion.

## 10. Security & data

- **Login**: Supabase Auth with session refresh on every request (`proxy.ts`).
- **Row Level Security** on all sports tables:
  - Anyone, including logged-out visitors, can **view** teams, tournaments, matches and stats, so results can be shared.
  - Only a team's admin can edit that team and its roster.
  - Only the tournament host can edit the tournament, its teams, its fixtures and its match events.
  - Roster claims go through checked database functions, so users can't link themselves to a spot without the admin's approval.
- **Logo uploads**: a public `logos` storage bucket. Users can only upload to their own folder; PNG/JPG/WebP only, 2 MB maximum.
- The database checks that events belong to a team playing in the match and that the player is on that team's roster.

---

## Known gaps / next up

- No bracket view for knockout tournaments yet; rounds are entered by name.
- Only the host can keep score; there's no co-scorekeeper invite.
- Messaging isn't real-time.
- No follow system yet, and teams can't post to the feed.
- Scoring is football-style (goals, points table) even when a different sport is selected.
- The older pages (feed, profile, inbox) still use some of their original blue styling.
