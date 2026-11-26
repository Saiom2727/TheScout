# THE SCOUT

**THE SCOUT** is a professional sports networking and recruitment platform built to connect **athletes, coaches, academies, teams, and sponsors** in one ecosystem.

The platform serves as a centralized place where sports professionals can build their profiles, showcase achievements, discover opportunities, network with organizations, and grow their careers.

---

## Features

### Athlete Profiles

* Create and manage professional athlete profiles
* Add sport, position, experience, bio, and personal information
* Showcase career achievements
* Add highlight videos
* Maintain a career timeline

### Coach Profiles

* Professional coach profiles
* Connect with athletes
* Endorse players
* Discover new talent

### Academy Profiles

* Create academy pages
* Display academy information
* Publish updates through the platform feed
* Be discoverable by athletes

### Sponsor Profiles

* Create sponsor/company pages
* Display sponsorship interests
* Connect with athletes and organizations
* Publish updates

### Social Feed

* Create posts
* Like posts
* Comment on posts
* Edit and delete your own posts
* View updates from the sports community

### Discover

Search and browse:

* Athletes
* Coaches
* Academies
* Sponsors

### Messaging

* Direct messaging between users
* Conversation history
* Real-time communication using Supabase

### Career Highlights

* Upload and manage highlight video links
* Showcase performances
* Build a professional sports portfolio

### Career Timeline

Maintain important milestones including:

* Awards
* Championships
* Team changes
* Career achievements

### Coach Endorsements

Coaches can endorse athletes to improve credibility and visibility.

---

## Tech Stack

### Frontend

* Next.js
* React
* TypeScript
* Tailwind CSS

### Backend

* Supabase
* PostgreSQL
* Supabase Authentication
* Supabase Storage (future)
* Row Level Security (RLS)

---

## Project Structure

```text
app/
├── components/
├── discover/
├── inbox/
├── login/
├── onboarding/
├── profile/
├── auth/
└── utils/
```

---

## Current Modules

* Authentication
* User Onboarding
* Athlete Profiles
* Coach Profiles
* Academy Profiles
* Sponsor Profiles
* Discover Page
* Social Feed
* Likes & Comments
* Direct Messaging
* Career Timeline
* Highlight Videos
* Coach Endorsements

---

## Future Roadmap

Planned features include:

* Team / Club Profiles
* Trial Listings
* Recruitment Dashboard
* Player Statistics
* Verification System
* Organization Management
* Public Athlete Portfolio URLs
* Profile Analytics
* Notifications
* AI-Powered Scouting Reports
* Match Video Analysis
* Resume Generator
* Recruitment Pipeline
* Mobile Application

---

## Getting Started

### Clone the repository

```bash
git clone https://github.com/yourusername/the-scout.git
cd the-scout
```

### Install dependencies

```bash
npm install
```

### Configure environment variables

Create a `.env.local` file.

```env
NEXT_PUBLIC_SUPABASE_URL=YOUR_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

### Set up the database

Open Supabase → **SQL Editor**, paste the contents of
`supabase/migrations/20261126000000_teams_tournaments.sql` and run it.
It creates the teams / tournaments / matches tables, their security
rules, the `logos` storage bucket and realtime for live scores.
It is safe to run more than once.

### Run the development server

```bash
npm run dev
```

Open:

```
http://localhost:3000
```

---

## Security

THE SCOUT uses Supabase Authentication together with PostgreSQL Row Level Security (RLS) to ensure users can only access and modify data they are authorized to manage.

---

## Vision

THE SCOUT aims to become the professional networking and recruitment platform for sports, enabling athletes, coaches, academies, teams, and sponsors to discover opportunities, build meaningful connections, and accelerate sporting careers through a modern digital ecosystem.

---

## License

This project is currently under active development and is intended for educational and portfolio purposes. Licensing may be updated as the platform evolves.
