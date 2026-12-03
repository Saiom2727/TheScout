# The Scout V2: UML Diagrams

These diagrams show what is built on branch `v2`.

- **View them:** in VS Code press `Ctrl+Shift+V` (the "Markdown Preview Mermaid Support" extension may be needed), or open the file on GitHub.
- **See also:** the system and data-flow diagrams in [ARCHITECTURE_DIAGRAM.md](ARCHITECTURE_DIAGRAM.md).

---

## 1. Use cases: who can do what

```mermaid
flowchart LR
  Guest((Guest))
  User((Signed-in user))
  Admin((Club admin))
  Org((Tournament organiser))
  SK((Scorekeeper))

  subgraph App["The Scout"]
    UC1([Browse teams, tournaments, matches, profiles])
    UC2([Sign up / onboard: handle, roles, DOB])
    UC3([Post, like, comment])
    UC4([Follow people & clubs])
    UC5([Direct message])
    UC6([Claim a roster spot: 'This is me'])
    UC7([Create club / team, add admins])
    UC8([Manage roster, approve claims])
    UC9([Create tournament, enter teams, generate fixtures])
    UC10([Add co-organisers & scorekeepers])
    UC11([Log goals & cards, set status])
  end

  Guest --> UC1
  Guest --> UC2
  User --> UC1 & UC3 & UC4 & UC5 & UC6 & UC7
  Admin --> UC8
  Org --> UC9 & UC10 & UC11
  SK --> UC11
  Admin -. "is also a" .-> User
  Org -. "is also a" .-> User
  SK -. "is also a" .-> User
```

The roles above are not separate account types. One person can be a player, a club admin and a tournament organiser at the same time, because each role comes from a different table (see the class diagram).

---

## 2. Class diagram: domain model

```mermaid
classDiagram
  direction LR

  class Actor {
    +uuid id
    +kind: person | organization
    +citext handle
    +text display_name
    +text bio
    +text avatar_color
    +timestamptz verified_at
  }
  class Profile {
    +uuid id = auth user id
    +position primary_position
    +text city, country
    +complete_onboarding()
  }
  class ProfilePrivate {
    +date date_of_birth
    +text contact_email
  }
  class PersonRole {
    +role: player | coach | referee | scout | fan
  }
  class Organization {
    +kind: club | college | academy | community …
    +text primary_color
    +create_organization()
    +set_org_member()
  }
  class OrganizationMember {
    +role: owner | admin | manager | editor | scorekeeper
  }
  class Team {
    +citext slug
    +text name, short_name
    +kind: club | college | community | pickup
    +create_team()
  }
  class TeamMembership {
    +text display_name
    +role: player | coach | staff
    +int jersey_number
    +position position
    +status: active | left | removed …
    +date started_on, ended_on
    +uuid claim_profile_id
    +request_roster_claim()
    +resolve_roster_claim()
    +leave_team()
  }
  class Competition {
    +text name
  }
  class Edition {
    +citext slug
    +text season_label
    +format: league | groups | knockout
    +text timezone
    +int points_win, points_draw, points_loss
    +create_competition()
  }
  class CompetitionStaff {
    +role: organizer | scorekeeper
    +set_competition_staff()
  }
  class Entry {
    +text group_label
  }
  class Match {
    +kind: competition | friendly | pickup
    +status: scheduled | live | finished …
    +int home_score, away_score
    +timestamptz kickoff_at
    +text timezone
    +adjust_score()
  }
  class MatchEvent {
    +type: goal | penalty_goal | own_goal | cards …
    +int minute
  }
  class Post {
    +kind: post | activity
    +text body
    +feed()
  }
  class Conversation {
    +start_direct_conversation()
    +my_conversations()
  }
  class Message {
    +text body
  }

  Profile "1" -- "1" Actor : handle
  Organization "1" -- "1" Actor : handle
  Profile "1" *-- "1" ProfilePrivate
  Profile "1" *-- "1..*" PersonRole
  Profile "0..*" --> "0..*" Actor : follows
  Organization "1" *-- "1..*" OrganizationMember
  OrganizationMember "0..*" --> "1" Profile
  Organization "1" o-- "0..*" Team
  Team "1" *-- "0..*" TeamMembership
  TeamMembership "0..*" --> "0..1" Profile : linked person
  Competition "1" *-- "1..*" Edition
  Edition "1" *-- "1..*" CompetitionStaff
  Edition "1" *-- "0..*" Entry
  Entry "0..*" --> "1" Team
  Edition "1" *-- "0..*" Match
  Match "0..*" --> "2" Team : home / away
  Match "1" *-- "0..*" MatchEvent
  MatchEvent "0..*" --> "0..1" TeamMembership : scorer / assist
  Post "0..*" --> "1" Actor : author
  Post "0..1" --> "0..1" Match : result card
  Conversation "1" *-- "2" Profile : members
  Conversation "1" *-- "0..*" Message
```

**How to read it**

- **`+name()` entries are database RPCs.** They run inside Postgres with permission checks. They are not methods in app code.
- **Every class is a table in the `v2` schema.**
- **Actor** is the shared "@handle": people and organisations both have one, so follows and posts work the same way for either.
- **A roster spot (`TeamMembership`) can exist without a `Profile`.** The person claims it later.

---

## 3. Component diagram: code structure

```mermaid
flowchart TB
  subgraph app["src/app (routes: thin pages)"]
    pages["(site)/… pages · (auth)/… pages · api/health · auth/confirm"]
  end
  subgraph features["src/features (one folder per domain)"]
    auth[auth] --- identity[identity] --- orgs[orgs] --- teams[teams]
    competitions[competitions] --- matches[matches] --- social[social] --- messaging[messaging]
    shell[shell: header, nav]
  end
  subgraph each["inside each feature"]
    act["actions.ts<br/>'use server' writes"]
    q["queries.ts<br/>server-only reads"]
    comp["components.tsx<br/>client UI"]
  end
  subgraph lib["src/lib"]
    sb["supabase/ server · client · proxy · database.types"]
    authlib["auth/viewer: getViewer · getMe · requireMe"]
    util["forms · result · time · redirect · sports/standings"]
  end
  ui["src/ui<br/>Button · Field · ActionForm · TeamBadge · Avatar · LocalTime"]
  db[("Supabase v2 schema")]

  pages --> features
  features --> each
  act --> sb
  q --> sb
  comp --> ui
  act --> util
  sb --> db
```

---

## 4. State machines

### Match status

```mermaid
stateDiagram-v2
  [*] --> scheduled
  scheduled --> live : scorekeeper starts
  scheduled --> postponed
  scheduled --> cancelled
  postponed --> scheduled
  live --> finished : full time
  finished --> live : reopened to correct
  finished --> [*]
  note right of finished
    entering 'finished' sets finalized_at
    and creates one result post in the feed
  end note
```

### Roster spot (TeamMembership)

```mermaid
stateDiagram-v2
  [*] --> active_unlinked : admin adds spot (no account)
  active_unlinked --> claim_pending : player taps "This is me"
  claim_pending --> active_linked : admin approves
  claim_pending --> active_unlinked : admin rejects
  active_linked --> left : player leaves
  active_unlinked --> removed : admin removes
  active_linked --> removed : admin removes
  left --> [*]
  removed --> [*]
  note right of left
    rows are never deleted:
    goals stay on the record
  end note
```

---

## 5. Sequence diagrams

### Sign-up and onboarding

```mermaid
sequenceDiagram
  actor U as User
  participant W as Next.js (server action)
  participant A as Supabase Auth
  participant DB as Postgres v2

  U->>W: sign-up form (email, password)
  W->>A: signUp()
  A-->>W: session cookie
  W-->>U: redirect /onboarding
  U->>W: name, @handle, roles, date of birth
  W->>W: zod validation
  W->>DB: rpc complete_onboarding()
  DB->>DB: check handle rules, uniqueness, age ≥ 13
  DB->>DB: insert actor, profile, private DOB, roles
  DB-->>W: profile
  W-->>U: redirect to feed
```

### Claiming a roster spot

```mermaid
sequenceDiagram
  actor P as Player
  actor M as Team admin
  participant DB as Postgres v2

  M->>DB: insert team_memberships (name, #10), profile_id = null
  P->>DB: rpc request_roster_claim(spot)
  DB->>DB: spot active, unlinked, no pending claim?
  DB-->>P: "Claim pending"
  M->>DB: rpc resolve_roster_claim(spot, approve = true)
  DB->>DB: caller can manage team?
  DB->>DB: profile_id := claimant
  DB-->>M: linked; player's profile now shows the team and goals
```

### Direct message (with the under-18 rule)

```mermaid
sequenceDiagram
  actor A as Sender
  actor B as Recipient
  participant DB as Postgres v2
  participant RT as Realtime

  A->>DB: rpc start_direct_conversation(B)
  alt B is under 18 and does not follow A
    DB-->>A: error "only accepts messages from people they follow"
  else allowed
    DB-->>A: conversation id
    A->>DB: insert message
    DB->>RT: new row
    RT-->>B: message appears (members-only via RLS)
  end
```

---

## 6. Activity diagram: hosting a tournament

```mermaid
flowchart TD
  S([Start]) --> C[Create tournament<br/>name, season, format, dates]
  C --> E{Enter teams}
  E -->|new team| NT[create_team → own community org] --> EN[insert entry]
  E -->|my existing team| EN
  EN --> More{More teams?}
  More -->|yes| E
  More -->|no| R[Add players to each roster]
  R --> F{Format}
  F -->|league / groups| G[Generate round-robin<br/>home games balanced]
  F -->|knockout| M[Add fixtures one by one]
  G --> H[Optional: add scorekeepers by @handle]
  M --> H
  H --> L[Match day: set Live, log goals and cards]
  L --> FT[Set Full time]
  FT --> AUTO[[Table, top scorers and feed<br/>result card update automatically]]
  AUTO --> Next{More matches?}
  Next -->|yes| L
  Next -->|no| Z([End])
```
