# Hometrainer plan

A self-hosted "athlete operating system" for your own Strava data. Anyone can clone the repo on Windows (or macOS/Linux), run one setup script, paste in their own Strava API keys, sign in with Strava, and get a dashboard that looks like the reference reel.

- Reference: Instagram reel by krudd.jr, "Athlete Operating System" (Dec 2026). Notes on every screen are below.
- Target OS: Windows 10/11 first. Must also run on macOS and Linux.
- Data source for v1: Strava only. Other sources are later, optional modules.

## 1. What the reel shows

The reel is a laptop screen recording of one dashboard with seven pages. Text overlay: "Hey Claude, pls build be an Athlete Operating System so I can plan for 2027".

### Visual style ("Glass")
- Full-bleed landscape photo (snowy mountains, dusk sky) behind everything.
- Frosted dark glass cards: translucent dark fill, backdrop blur, 1px light border, about 16 to 20 px radius, generous padding, thin grid gaps.
- Slim vertical icon rail on the left (about 56 px). Active item is a filled indigo/blue rounded square. Avatar/initials badge at top.
- Page header, top left:
  - Eyebrow line in small text: "Tuesday · Dec 15 · Week 7 of 27".
  - Big two-weight headline: first words bold white, the rest lighter grey. Examples: "**Recovery is** on track. **Readiness is** 57.", "**Your body is** adapting.", "**12 sessions.** Every one logged.", "**Sub-5:00** at Gulf Coast.", "**7 sources.** One view."
  - Meta line under it with dot separators: "VO2 max 54 · Fitness age 26 · Training status: productive".
- Theme switcher pill at top right with five styles: Glass, Calm, Editorial, Night, Kinetic. Primary action buttons beside it ("Ask coach", "Start Zwift VO2 6x3").
- Each card: small uppercase label top left, a chip top right (period or status, e.g. "28 days", "Balanced", "Score 70"), one big hero number with a small unit, then a thin-line chart or bars, then a muted source line ("Garmin Connect").
- Charts are minimal: white rounded bars, thin white/grey lines, ring gauges with a gradient arc, a donut for sport mix, dot/bubble scatter in orange/red/blue. No gridlines, few axis labels, hover tooltips as small light pills.

### Pages
| # | Page | Headline | Cards seen |
|---|------|----------|-----------|
| 1 | Home / Today | "Recovery is on track. Readiness is 57." | Readiness ring (57) with factor rows (HRV, resting HR, sleep, form/TSB); Weekly volume (6.0 hrs, daily bars); Latest route (route line drawing, distance/pace); a big stat (144); Training load line chart with tooltip; Weight (174.8 lb trend); connected sources list |
| 2 | Health | "Your body is adapting." | Sleep ring (5h15, deep/REM/light), HRV (72 ms, overnight line), Daily stress (bubble scatter), Body battery (90), Sleep 7 nights bars, Resting HR (47 bpm line), Race predictor (Half 1:40:06, Marathon 3:41:51, endurance score), VO2 max (54) |
| 3 | Workouts | "12 sessions. Every one logged." | Recent list (icon, name, date, source, distance/time, pace/HR); "Sunday long run, heart rate" line with tooltip and avg/max; Load mix 28 days donut (run, bike, strength, swim, pilates %); Lifting block (top sets: deadlift, front squat, hang clean, bench) |
| 4 | Nutrition | "Protein hit. 217 of 195 g." | Calorie ring with macros, food log by meal, targets bars, 7-day bars, quick-log text box |
| 5 | Race plan | "Sub-5:00 at Gulf Coast." (27 weeks) | Block timeline (phases with a "now W7" marker, tests, taper); This week 7-column grid with planned sessions per day, today highlighted; Zones as tested (bike FTP 226 W, run threshold 7:06/mi, threshold HR 167, swim CSS 2:07/100 m) |
| 6 | Brain | "2,599 notes. One athlete." | Knowledge graph of notes, pinned facts (goal, rules, body, sources), ask-the-coach chat box |
| 7 | Wearables | "7 sources. One view." | Source cards (Garmin, Apple Health, intervals.icu, Endorphins, Hevy, Oura, Uploads) with last sync, what each "leads" on, coverage bars; coverage last 90 days table |

## 2. What Strava can and cannot give us

Strava has activities, streams (HR, pace, power, cadence, altitude, GPS), athlete zones, FTP, weight, gear and best efforts. It does **not** have sleep, HRV, stress, body battery, resting HR trends, nutrition or lifting sets.

So v1 keeps the reel's look and page structure but fills it with what we can compute honestly from Strava:

| Reel page | v1 version | Notes |
|-----------|-----------|-------|
| Home / Today | **Today**: readiness (from training load, not HRV), weekly volume, latest route, training load chart, form, next planned session, next race countdown, streak | Readiness is labelled "estimated from training load" |
| Health | **Fitness**: CTL/ATL/TSB chart, estimated VO2 max (VDOT from best efforts), race predictor, aerobic efficiency trend, HR/power zone time, ramp rate | Sleep/HRV cards become optional later |
| Workouts | **Training**: recent sessions, activity detail with HR/pace/power charts and route, load mix donut, weekly/monthly volume, records (best efforts, PRs), gear mileage | Lifting sets out of scope (not in Strava API) |
| Nutrition | Not in v1 | Possible later as manual log |
| Race plan | **Plan**: race goals, phase timeline, weekly session grid, zones as tested, planned vs done matching | User-entered; zones prefilled from Strava |
| Brain | Not in v1 | Strava's API agreement restricts feeding API data to AI models; revisit later with care |
| Wearables | **Sync & settings**: Strava connection, sync progress, rate limit usage, athlete thresholds, units, theme | Becomes multi-source later |

## 3. Architecture

```
hometrainer/
  package.json            npm workspaces (owner: A)
  .env.example
  packages/
    shared/               TypeScript types = the contract (owner: A)
    metrics/              pure metric functions + tests (owner: B)
  server/                 Node + Fastify API, Strava OAuth, sync, SQLite (owner: A)
    src/insights/         routes that serve computed metrics (owner: B)
    src/plan/             race plan routes + tables (owner: C3)
    src/setup/            first-run setup routes (owner: D)
  web/                    React app (owner: C1, page folders below)
    src/pages/Today/      (C1)
    src/pages/Training/   (C2)
    src/pages/Fitness/    (C2)
    src/pages/Plan/       (C3)
    src/pages/Setup/      (D)
    src/pages/Settings/   (D)
  scripts/                Windows/macOS/Linux setup + start scripts (owner: D)
  docs/                   PLAN.md, SETUP.md (D), METRICS.md (B)
  .github/workflows/      CI (owner: D)
```

### Stack
- **Runtime:** Node.js 22 LTS or newer (one installer on Windows, no compiler needed). TypeScript everywhere.
- **Server:** Fastify, run with `tsx` in both dev and start (no compile step, so workspace packages can ship TypeScript source; `npm run build` type-checks the server).
- **Database:** SQLite through Node's built-in `node:sqlite` (needs Node >= 22.13). No native module to compile on Windows. Database file lives in `DATA_DIR` (default `./data/hometrainer.sqlite`).
- **Web:** React + Vite + TypeScript, Tailwind CSS, Recharts for charts, TanStack Query for data, React Router. Routes drawn as SVG from the encoded polyline (no map tiles, no API keys).
- **One process in production:** the server serves the built web app and the API on `http://localhost:4100`.

### Strava sign-in (works for anyone who clones the repo)
- Each user creates their **own** Strava API app at strava.com/settings/api with Authorization Callback Domain `localhost`. New apps start in "Single Player Mode" (1 athlete: themselves), which is exactly what a self-hosted app needs. No shared secrets in the repo.
- First run: the setup page asks for Client ID and Client Secret, saves them to `DATA_DIR/config.json` (or reads `.env`), then shows "Connect with Strava".
- OAuth: `GET /auth/strava/login` redirects to Strava with scope `read,activity:read_all,profile:read_all`; callback `GET /auth/strava/callback` exchanges the code and stores access/refresh tokens in SQLite. Access tokens expire after 6 hours; refresh automatically.
- The app binds to `127.0.0.1` by default. LAN access is opt-in via `HOST=0.0.0.0` with a warning in the docs.

### Sync
- Rate limits for a default app (Strava docs, checked Dec 2026): 100 read requests per 15 minutes and 1,000 per day; 200/2,000 overall. Read the `X-ReadRateLimit-*` headers on every response and pause until the next 15-minute boundary or midnight UTC.
- **Backfill:** page through `/athlete/activities` (200 per page) to get all summaries fast, then fetch streams for each activity newest first, throttled. A big history takes a few days to fully stream; the dashboard is useful after the first minutes because summaries arrive first.
- **Incremental:** poll for new activities every 15 minutes while the app runs, and on demand from a "Sync now" button. Webhooks are skipped because a home PC has no public URL.
- After each sync, recompute metrics for the affected date range (B's functions).

### API contract (server -> web)
All responses are JSON using the types in `packages/shared/src/index.ts`.

| Method & path | Returns | Owner |
|---|---|---|
| `GET /api/health` | `{ ok: true, version }` | A |
| `GET /api/setup/status` | `{ hasCredentials, connected }` | D |
| `POST /api/setup/credentials` | saves client id/secret | D |
| `GET /auth/strava/login`, `/auth/strava/callback`, `POST /auth/logout` | OAuth | A |
| `GET /api/athlete` | `Athlete` | A |
| `GET/PUT /api/settings` | `AthleteSettings` | A |
| `GET /api/sync/status`, `POST /api/sync/run` | `SyncStatus` | A |
| `GET /api/activities?from&to&sport&limit&cursor` | `{ items: Activity[], nextCursor? }` | A |
| `GET /api/activities/:id` | `Activity` | A |
| `GET /api/activities/:id/streams` | `ActivityStreams` | A |
| `GET /api/gear` | `Gear[]` | A |
| `GET /api/dashboard/today` | `TodayView` | B |
| `GET /api/insights/load?from&to` | `DailyLoad[]` | B |
| `GET /api/insights/readiness?date` | `Readiness` | B |
| `GET /api/insights/weekly?weeks=12` | `WeeklySummary[]` | B |
| `GET /api/insights/zones?from&to&kind` | `ZoneDistribution` | B |
| `GET /api/insights/records` | `BestEffort[]` | B |
| `GET /api/insights/predictions` | `RacePrediction[]` | B |
| `GET /api/insights/efficiency?sport&weeks` | `{ weekStart, efficiencyFactor }[]` | B |
| `GET/POST/PUT/DELETE /api/plan/races` | `RaceGoal` | C3 |
| `GET/POST/PUT/DELETE /api/plan/phases` | `TrainingPhase` | C3 |
| `GET/POST/PUT/DELETE /api/plan/sessions?from&to` | `PlannedSession` | C3 |

### Rules for parallel work
- Each workstream works only inside the folders it owns (section 3). If you need a change elsewhere, ask that owner's thread.
- `packages/shared` is the contract. A owns it. Others may **add** optional fields or new types in a PR that touches only that file, and note it below under "Contract changes".
- `server/src/index.ts` (A) mounts route plugins by folder: `insights`, `plan`, `setup` each export a Fastify plugin from their `index.ts`. A creates empty stubs for them on day one so owners just fill them in.
- `web/src/App.tsx` and the router (C1) register every page folder on day one with a placeholder, so C2, C3 and D only edit inside their page folders.
- Web pages read fixtures from `web/src/fixtures/*.json` (C1 creates them from the shared types) until the real endpoints land, behind one `api` client with a `VITE_USE_FIXTURES` switch.
- Every branch opens a PR to `main`. Keep PRs small. CI (D) must pass on `windows-latest` and `ubuntu-latest`.

## 4. Workstreams

Wave 1 runs in parallel: A, B, C1, D. Wave 2 starts once C1's shell is merged (about the first PR): C2, C3. C2 and C3 can start building page components against fixtures right away.

### A. Server core, Strava sign-in and sync
**Goal:** a running local server that signs a user in with their own Strava app, syncs their full history into SQLite within rate limits, and serves raw data over the API.
**Owns:** root `package.json`, `packages/shared`, `server/` (except `src/insights`, `src/plan`, `src/setup`).
**Build:**
1. Workspace setup: root scripts `dev`, `build`, `start`, `test`, `typecheck`; `server/` Fastify app in TypeScript; serve `web/dist` statically in production; bind `127.0.0.1:4100` by default.
2. Config loader: `.env` then `DATA_DIR/config.json`; create `DATA_DIR` if missing. Use `path` APIs everywhere (Windows paths).
3. SQLite schema with migrations (`node:sqlite`): `athlete`, `tokens`, `settings`, `activities` (columns per `Activity` plus raw JSON), `streams` (activity_id, key, data JSON or compressed blob), `best_efforts`, `gear`, `sync_state`, `daily_load` (written by B's code). Leave `plan_*` tables to C3.
4. Strava OAuth (login, callback, refresh, logout, deauthorize). Scopes `read,activity:read_all,profile:read_all`.
5. Strava client with rate-limit tracking from `X-ReadRateLimit-*` headers, 429 handling, pause until next 15-minute window or midnight UTC.
6. Sync engine: summary backfill, then detail + streams newest first; incremental polling every 15 min; `POST /api/sync/run`; progress in `SyncStatus`. After each batch call `recomputeFrom(date)` exported by B (stub it until B lands).
7. Routes for athlete, settings, activities, streams, gear, sync, health (contract table).
8. Mount stub plugins for `insights`, `plan`, `setup`.
9. Tests with Vitest against recorded Strava fixtures (no live calls in CI).
**Done when:** on Windows, `npm run dev` starts the server, OAuth completes with a personal Strava app, history appears in SQLite, sync status shows rate-limit pauses correctly, tests pass.

### B. Metrics engine and insights API
**Goal:** turn raw Strava activities and streams into the numbers the dashboard shows, as pure tested functions plus the insights routes.
**Owns:** `packages/metrics/`, `server/src/insights/`, `docs/METRICS.md`.
**Build (pure functions, no I/O, unit tested):**
1. Per-activity training load: power TSS when power + FTP exist; hrTSS from HR stream via TRIMP scaled to LTHR; rTSS for runs from pace vs threshold pace; swim sTSS from CSS; fallback to Strava `suffer_score`, then a duration x sport-intensity estimate. Return which method was used.
2. Daily load series and fitness/fatigue/form: CTL (42-day EWMA), ATL (7-day), TSB; ramp rate.
3. Readiness score 0 to 100 with label and headline text ("Recovery is on track.") from TSB, ramp rate, monotony/strain (Foster), and days since last hard session. Factors list for the ring card. Clearly marked as estimated.
4. Weekly summaries by sport group; load mix percentages for the donut; streak days.
5. Zone time from HR/power streams using the athlete's zones (Strava `/athlete/zones` via A's data, or settings).
6. Best efforts and PRs; race predictions (Riegel, exponent 1.06) and VDOT-based VO2 max estimate from recent best efforts.
7. Aerobic efficiency factor (speed or power per heartbeat) by week; aerobic decoupling for long steady sessions.
8. `recomputeFrom(date)` that writes `daily_load` and activity `trainingLoad` (A calls this after sync).
9. Insights routes and `GET /api/dashboard/today` (contract table).
10. `docs/METRICS.md`: every formula, its inputs, and its limits, in plain English.
**Inputs:** types from `packages/shared`. Until A's DB is ready, test with JSON fixtures in `packages/metrics/test/fixtures`.
**Done when:** functions have unit tests with known values, routes return contract-shaped JSON from a seeded DB, METRICS.md explains each number.

### C1. Dashboard shell, design system, themes and Today page
**Goal:** the look of the reel. App shell, glass design system, five themes, and the Today page.
**Owns:** `web/` config and everything in `web/src` except `pages/Training`, `pages/Fitness`, `pages/Plan`, `pages/Setup`, `pages/Settings`.
**Build:**
1. Vite + React + TS + Tailwind + Recharts + TanStack Query + React Router in `web/`. Dev proxy `/api` and `/auth` to `localhost:4100`.
2. Shell: left icon rail (Today, Training, Fitness, Plan, Settings; avatar on top), page header component (eyebrow, two-weight headline, dot-separated meta line), theme pill switcher top right, action button slot.
3. Design system components: `GlassCard` (label, chip, hero number + unit, body, source footer), `RingGauge`, `BarSpark`, `LineSpark`, `Donut`, `BubbleScatter`, `RouteSketch` (SVG from polyline), `StatRow`, `Tooltip` pill, `Chip`, `Button`.
4. Themes via CSS variables: Glass (frosted dark cards over a full-bleed landscape photo, ship one royalty-free image or a CSS gradient fallback), Calm (soft light), Editorial (serif headlines, paper tones), Night (true black, high contrast), Kinetic (bold accent colours, motion). Saved in settings.
5. Responsive: works at 1440 px laptop and on a phone (rail becomes bottom bar).
6. `api` client + typed hooks; `web/src/fixtures/*.json` for every contract response; `VITE_USE_FIXTURES=1` switch.
7. Today page from `TodayView`: readiness ring with factors, weekly volume bars, latest route sketch, training load line, form/TSB stat, next session, race countdown, streak.
8. Register routes for every page folder with placeholders on day one.
**Done when:** with fixtures, the Today page visually matches the reel's home screen in Glass theme, all five themes switch live, Lighthouse accessibility >= 90.

### C2. Training and Fitness pages
**Goal:** the reel's Workouts and Health pages rebuilt from Strava data.
**Owns:** `web/src/pages/Training/`, `web/src/pages/Fitness/`.
**Build:** Training page ("12 sessions. Every one logged."): recent session list with sport icons and filters; activity detail drawer with HR/pace/power/elevation charts and route sketch; load mix 28-day donut; weekly and monthly volume; records (best efforts, PRs); gear mileage. Fitness page ("Your fitness is building."): CTL/ATL/TSB chart with range picker, ramp rate, estimated VO2 max, race predictor card, efficiency trend, zone distribution. Use C1's components only (ask C1 for new shared components rather than building them locally twice).
**Depends on:** C1 shell and components (start against fixtures), A and B endpoints.
**Done when:** both pages render from fixtures and from a real synced account, in all five themes.

### C3. Race plan (UI + storage)
**Goal:** the reel's Race plan page: goals, phase timeline, weekly grid, zones as tested, planned vs done.
**Owns:** `web/src/pages/Plan/`, `server/src/plan/` (routes, `plan_*` tables and migrations in that folder).
**Build:** CRUD for `RaceGoal`, `TrainingPhase`, `PlannedSession`; block timeline with "now" marker and test markers; this-week 7-column grid with today highlighted, click to add/edit a session; auto-match planned sessions to completed Strava activities by date and sport; "Zones as tested" card prefilled from settings (FTP, threshold pace, LTHR, CSS) and editable; headline like "Sub-5:00 at Gulf Coast." from the A race. Expose `nextSession` and `nextRace` helpers that B's Today endpoint can call.
**Depends on:** C1 shell, A's DB access and migration runner.
**Done when:** a user can create a race and a 12+ week block, see this week's grid, and see completed sessions ticked off from Strava.

### D. Windows setup, first-run wizard, packaging and CI
**Goal:** anyone on GitHub can go from clone to signed in on Windows in under 10 minutes.
**Owns:** `scripts/`, `docs/SETUP.md`, `README.md` (install section), `.github/workflows/`, `server/src/setup/`, `web/src/pages/Setup/`, `web/src/pages/Settings/`, optional `docker/`.
**Build:**
1. `scripts/setup.ps1` (and `setup.bat` wrapper that bypasses execution policy for that one script): check Node >= 22.13 and offer `winget install OpenJS.NodeJS.LTS` if missing, `npm ci`, `npm run build`, copy `.env.example`, print next steps. `scripts/start.ps1`/`start.bat`: start the server and open `http://localhost:4100`. Bash equivalents for macOS/Linux.
2. Optional `scripts/install-autostart.ps1`: register a Task Scheduler task to start at login (and an uninstall script).
3. First-run wizard (setup routes + Setup page): step-by-step guide with screenshots to create a Strava API app (callback domain `localhost`), paste Client ID/Secret, test them, then "Connect with Strava". Shows clear errors for wrong secret or callback domain.
4. Settings page: Strava connection and disconnect, sync status and rate-limit usage (from A), athlete thresholds (max/resting HR, LTHR, FTP, threshold pace, CSS), units, theme, data folder location, "export my data" (zip of SQLite).
5. `docs/SETUP.md`: Windows walkthrough with screenshots, troubleshooting (port in use, firewall prompt, antivirus, execution policy, OneDrive-synced folders and SQLite locking).
6. CI: GitHub Actions on `windows-latest` and `ubuntu-latest`: install, typecheck, test, build. Release workflow that zips a ready-to-run build on tags.
7. Optional: `docker-compose.yml` for people who prefer Docker Desktop.
**Done when:** on a clean Windows 11 machine with nothing but Git, following README gets a user to a synced dashboard; CI is green on both OSes.

## 5. Later (not in v1)
- Health page from other sources: manual HRV/sleep/resting HR entry, CSV import from Garmin Connect or intervals.icu, Apple Health export.
- Nutrition log.
- Coach / "Brain": check Strava API agreement limits on AI use first.
- Strength sets (not in Strava's public API).
- Single-file Windows executable (Node SEA) and system-tray launcher.

## 6. Open questions for Bryan
1. ~~Is Strava-only for v1 right?~~ Decided Dec 18 2026: yes, Strava only for v1. Health and Nutrition are later add-ons.
2. Units default: imperial (the reel uses miles and lb)? (Assumed: follow the Strava account's preference.)
3. Licence: MIT? (Assumed MIT so anyone can use it.)

## Contract changes
_Add a line per change to `packages/shared`: date, workstream, what changed._
- 2026-12-18, C3: `PlannedSession` gains optional `kind`, `matchedBy`, `intensity`.
- 2026-12-18, A: no type changes. Server plugin interface is `PluginContext` in `server/src/context.ts`; `activities` also has nullable `load_method` for B.
- 2026-12-18, D: added `SetupStatus`, `SetupCredentialsRequest`, `CredentialCheck`, `SetupCredentialsResult`, `SetupInfo` (all new types; `GET /api/setup/status` keeps `hasCredentials` and `connected` and adds optional fields).
