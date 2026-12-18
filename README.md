# Hometrainer

A self-hosted training dashboard for your own Strava data: readiness, training load, workouts, trends and a race plan, on one page that looks good.

Everything runs on your own computer. You sign in with your own Strava account through your own Strava API app, and your data stays in a local SQLite file.

> Status: planning. See [docs/PLAN.md](docs/PLAN.md).

## Install

### Windows 10/11

1. Get the code: download the latest **Release** zip and extract it to `C:\Hometrainer`, or `git clone https://github.com/BryanSRS/hometrainer.git C:\Hometrainer`. Keep it out of OneDrive.
2. Double-click **`scripts\setup.bat`**. It installs Node.js (via winget) if needed, then installs and builds Hometrainer.
3. Double-click **`scripts\start.bat`**. Your browser opens http://localhost:4100.
4. Follow the three-step wizard: create your own Strava API app (callback domain `localhost`), paste its Client ID and Secret, click **Connect with Strava**.

Optional: **`scripts\install-autostart.bat`** starts Hometrainer in the background every time you log in.

### macOS / Linux

```bash
git clone https://github.com/BryanSRS/hometrainer.git && cd hometrainer
./scripts/setup.sh && ./scripts/start.sh
```

Needs Node.js 22.13 or newer. Docker users: `docker compose -f docker/docker-compose.yml up -d --build`.

Full walkthrough and troubleshooting: [docs/SETUP.md](docs/SETUP.md).
