# The Scout V2: Architecture Diagrams

These diagrams show what is built on branch `v2`. Details are in [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md).

## 1. System

```mermaid
flowchart LR
  subgraph Client["Browser (phone / desktop)"]
    UI["React pages<br/>forms · feed · match centre"]
  end

  subgraph Vercel["Next.js 16 app (Vercel)"]
    Proxy["proxy.ts<br/>refreshes session cookie"]
    RSC["Server Components<br/>read via features/*/queries.ts"]
    SA["Server Actions<br/>zod validation → RPC / insert"]
  end

  subgraph Supabase["Supabase project (shared with prototype, D-21)"]
    Auth["Auth<br/>email + password"]
    API["Data API (PostgREST)<br/>exposed schema: v2"]
    subgraph PG["Postgres"]
      V2[("v2 schema<br/>tables · RLS · RPCs · triggers")]
      PRIV[("private schema<br/>permission helpers")]
      AUD[("audit schema<br/>match event history")]
      PUB[("public schema<br/>prototype, untouched")]
    end
    RT["Realtime<br/>matches · match_events · messages"]
  end

  UI -- "page requests" --> Proxy --> RSC
  UI -- "form submit" --> SA
  RSC --> API
  SA --> API
  Proxy --> Auth
  SA --> Auth
  API --> V2
  V2 -. "RLS calls" .-> PRIV
  V2 -. "trigger writes" .-> AUD
  V2 --> RT
  RT -- "live updates (RLS-filtered)" --> UI
```

**Rules**

- The browser never writes to tables. All writes go through server actions, then the database enforces permissions with RLS and RPCs.
- The browser only reads directly for Realtime subscriptions.

## 2. Write path (example: logging a goal)

```mermaid
sequenceDiagram
  participant S as Scorekeeper (browser)
  participant A as Server Action addMatchEvent
  participant DB as Postgres (v2)
  participant R as Realtime
  participant F as Fan (browser)

  S->>A: submit form (team, player, minute)
  A->>A: zod validate
  A->>DB: insert match_events (as user)
  DB->>DB: RLS: can_score_match()?
  DB->>DB: trigger: validate player ∈ team
  DB->>DB: trigger: update score + write audit row
  DB-->>A: ok / error
  A-->>S: result, page revalidated
  DB->>R: change on matches / match_events
  R-->>F: refresh → new score shown
```

## 3. Data model (core)

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "is"
  ACTORS ||--o| PROFILES : "handle for"
  ACTORS ||--o| ORGANIZATIONS : "handle for"
  PROFILES ||--|| PROFILE_PRIVATE : "DOB (owner-only)"
  PROFILES ||--o{ PERSON_ROLES : "player/coach/…"
  PROFILES ||--o{ FOLLOWS : "follows"
  ACTORS ||--o{ FOLLOWS : "followed"

  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : "admins (role→permissions)"
  PROFILES ||--o{ ORGANIZATION_MEMBERS : ""
  ORGANIZATIONS ||--o{ TEAMS : "has many (D-01)"
  TEAMS ||--o{ TEAM_MEMBERSHIPS : "roster + history"
  PROFILES |o--o{ TEAM_MEMBERSHIPS : "linked / claimed"

  COMPETITIONS ||--o{ COMPETITION_EDITIONS : "seasons"
  COMPETITION_EDITIONS ||--o{ COMPETITION_STAFF : "organisers, scorekeepers"
  COMPETITION_EDITIONS ||--o{ ENTRIES : ""
  TEAMS ||--o{ ENTRIES : ""
  COMPETITION_EDITIONS ||--o{ MATCHES : ""
  TEAMS ||--o{ MATCHES : "home / away"
  MATCHES ||--o{ MATCH_EVENTS : "goals, cards"
  TEAM_MEMBERSHIPS |o--o{ MATCH_EVENTS : "scorer / assist"

  ACTORS ||--o{ POSTS : "author (person or org)"
  MATCHES |o--o| POSTS : "auto result post"
  POSTS ||--o{ POST_LIKES : ""
  POSTS ||--o{ POST_COMMENTS : ""
  CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : ""
  CONVERSATIONS ||--o{ MESSAGES : ""
```

## 4. Environments

```mermaid
flowchart LR
  Dev["Laptop<br/>npm run dev"] --> Local["Local Supabase (Docker)<br/>migrations + pgTAP + e2e"]
  Dev -- "PR into v2" --> CI["GitHub Actions<br/>lint · types · unit · DB · e2e"]
  CI --> Vercel["Vercel demo"] --> Shared["Shared Supabase project<br/>v2 schema"]
  Shared -. "later" .-> Final["New project for the final version"]
```
