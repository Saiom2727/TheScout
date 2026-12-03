# Setting up The Scout on a new computer

For someone starting from a computer with nothing installed. It takes about 15 minutes, or longer if Docker has to download.

There are two ways to run it:

|          | **A. Quick (shared database)**   | **B. Full (your own local database)**    |
| -------- | -------------------------------- | ---------------------------------------- |
| Good for | Trying the app, building UI      | Changing the database, running all tests |
| Needs    | Git, Node.js                     | Git, Node.js, **Docker** (~5 GB disk)    |
| Data     | Shared with everyone on the demo | Private to your machine                  |

---

## 1. Install the tools (once)

| Tool                        | Windows                                          | macOS                                        | Linux (Ubuntu)                                                                                     |
| --------------------------- | ------------------------------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Git**                     | https://git-scm.com/download/win                 | `xcode-select --install`                     | `sudo apt install git`                                                                             |
| **Node.js 20 LTS or newer** | https://nodejs.org (LTS installer)               | https://nodejs.org or `brew install node@20` | `curl -fsSL https://deb.nodesource.com/setup_20.x \| sudo -E bash - && sudo apt install -y nodejs` |
| **Docker** (option B only)  | Docker Desktop: https://docs.docker.com/desktop/ | Docker Desktop                               | `sudo apt install docker.io` and add yourself to the `docker` group                                |
| **VS Code** (recommended)   | https://code.visualstudio.com                    | same                                         | same                                                                                               |

Check the installs (open a **new** terminal first):

```bash
git --version
node --version     # must be v20.9 or higher
npm --version
docker --version   # option B only
```

> **Windows tip:** run the commands below in **Git Bash** or **WSL**, not plain `cmd`.

## 2. Get the code

```bash
git clone git@github.com:Saiom2727/TheScout.git   # or the https:// URL from GitHub
cd TheScout
git switch v2          # V2 lives on this branch (main is the old prototype)
npm ci                 # installs exact dependency versions from package-lock.json
```

You need access to the GitHub repo. Ask the owner to add you as a collaborator.

## 3A. Quick start (shared demo database)

1. Ask a teammate for the two values below. They come from Supabase → Project Settings → API. They are the **publishable** values, never the secret key.
2. Create a file named `.env.local` in the project folder:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
3. Run:
   ```bash
   npm run dev
   ```
4. Open http://localhost:3000. Check http://localhost:3000/api/health; it should say `"db":"ok"`.

## 3B. Full local setup (own database)

1. Start Docker Desktop (Linux: make sure the Docker service is running).
2. Start the local Supabase. The first run downloads images:
   ```bash
   npm run db:start
   npx supabase status        # prints the API URL and the "Publishable" key
   ```
3. Create `.env.local` with those local values:
   ```
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<Publishable key from supabase status>
   ```
4. Run `npm run dev` and open http://localhost:3000.
5. Emails sent locally (password resets) appear in the local inbox at http://127.0.0.1:54324.

Stop the database with `npm run db:stop`. Rebuild it from scratch with `npm run db:reset`.

## 4. Run the tests (option B)

```bash
npm run check        # lint, types, formatting, unit tests, production build
npm run test:db      # database security tests
npm run test:e2e     # browser tests (uses Google Chrome)
```

No Chrome? Run `npx playwright install chromium` once, then run the e2e tests with `CI=1 npm run test:e2e`.

## 5. Common problems

| Problem                                      | Fix                                                                                                                                                             |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Invalid environment configuration` on start | `.env.local` is missing or has a typo. Compare it with `.env.example`.                                                                                          |
| `/api/health` says `db: error`               | The database isn't set up. Option A: the shared project needs the `v2` schema (see `docs/development/DATABASE_CHANGELOG.md`). Option B: run `npm run db:start`. |
| `npm run db:start` fails                     | Docker isn't running, or you're low on disk space (it needs ~5 GB).                                                                                             |
| Port 3000 in use                             | `npm run dev -- -p 3001`                                                                                                                                        |
| `node: bad option` or syntax errors          | Node is too old. Install Node 20 LTS.                                                                                                                           |
| `git push` hangs or is denied                | Set up an SSH key for GitHub (https://docs.github.com/authentication), or use the https URL.                                                                    |

## 6. Before you change things

Read [CONTRIBUTING.md](../CONTRIBUTING.md): branch from `v2`, open a PR, and update `docs/development/DEVELOPER_LOG.md`.
