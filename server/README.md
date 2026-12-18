# Hometrainer server

Fastify + `node:sqlite` API on `http://localhost:4100`. It signs you in with your own Strava API app, syncs your history into `DATA_DIR/hometrainer.sqlite`, and serves it (plus the built web app) to the dashboard.

Needs Node.js 22.13 or newer. Runs on Windows, macOS and Linux with no native modules.

```
npm run dev     # from the repo root: server (tsx watch) + web (vite)
npm start       # serve API + web/dist on 127.0.0.1:4100
npm test        # vitest, against a fake Strava (no network)
npm run build   # type-check the server, build the web app
```

## Configuration

Read from environment variables, then `.env` in the repo root (see `.env.example`). Strava credentials can also come from `DATA_DIR/config.json` (`{ "strava": { "clientId", "clientSecret" } }`), written by the setup wizard; environment variables win. Credentials are read on every sign-in, so saving them in the wizard needs no restart.

| Variable | Default | |
|---|---|---|
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` | | Your own app from strava.com/settings/api, callback domain `localhost` |
| `PORT` | `4100` | |
| `HOST` | `127.0.0.1` | `0.0.0.0` exposes the dashboard to your network |
| `DATA_DIR` | `./data` | Relative to the repo root |
| `PUBLIC_URL` | from the request | Origin used for the OAuth callback |
| `SYNC_INTERVAL_MINUTES` | `15` | `0` turns polling off |
| `LOG_LEVEL` / `LOG_FORMAT` | `info` / pretty | `debug` logs each request; `json` for raw logs |

## Strava sign-in

`GET /auth/strava/login` redirects to Strava with scope `read,activity:read_all,profile:read_all` and a one-time `state`. Strava sends the browser back to `/auth/strava/callback` on the same host you opened the app on, so open `http://localhost:4100` (the callback domain must match). On success it stores the tokens in SQLite, starts a sync and redirects to `/`. On failure it redirects to `/setup?error=<code>`:

| Code | Meaning |
|---|---|
| `no_credentials` | Client ID / Secret not saved yet |
| `access_denied` | You pressed Cancel on Strava |
| `missing_scope` | You unticked "View data about your activities" |
| `invalid_client` | Strava rejected the Client ID or Secret |
| `bad_state` | The sign-in link expired or was reused: try again |
| `token_exchange_failed` | Any other Strava error |

Access tokens last 6 hours and are refreshed automatically. `POST /auth/logout` (body `{ "deleteData": true }` optional) revokes access at Strava and forgets the tokens.

## Sync

1. Profile, gear and zones (every 12 hours).
2. New activities since the newest stored one (`after=`).
3. Backfill of older summaries, 200 per request, walking back with `before=` until Strava returns nothing.
4. Best efforts (runs) and streams for every activity, newest first. Manual activities are skipped.

Strava gives a personal app 100 read requests per 15 minutes and 1,000 per day. The client reads `X-ReadRateLimit-*` on every response; background sync stops 5 short of the 15-minute limit and 25 short of the daily one, so pages you open can still fetch streams on demand. When paused, `GET /api/sync/status` shows `state: "rate_limited"` and `rateLimit.resumesAt` (next :00/:15/:30/:45, or midnight UTC), and the sync resumes by itself. A long history takes a few days to fetch every stream; summaries arrive in the first minutes.

## For other workstreams

Folder plugins (`src/insights`, `src/plan`, `src/setup`) default-export `async (app, ctx: PluginContext)` from `src/context.ts` and register absolute paths. `ctx` has `db` (`DatabaseSync`), `config`, `strava`, `sync`, `dataDir`, `dbPath` and `isConnected()`. Use `ctx.sync.onActivitiesChanged(fromDate => ...)` to react after each sync batch; it also fires (from the first activity's date) when thresholds change in `PUT /api/settings`. Read tables through `src/db/repo.ts` (`getActivityStreams`, `getSettings`, `getAthleteZones`, `listActivities`, ...). Run your own migrations with `runMigrations(db, '<namespace>', [...])` from `src/db/index.ts`.
