# Hometrainer

A self-hosted training dashboard for your own Strava data: readiness, training load, workouts, trends and a race plan, on one page.

Everything runs on your own computer. You sign in with your own Strava account through your own Strava API app, and your data stays in a local SQLite file in the `data` folder. No keys or data are included in this repository: each person sets up their own.

## What you need

- Windows 10/11, macOS or Linux
- Node.js 22.13 or newer (the Windows setup script installs it for you)
- A Strava account

## Install and launch on Windows 10/11

1. **Get the code.** Either:
   - On the GitHub page click **Code → Download ZIP**, then right-click the zip, choose **Extract All…** and extract it to `C:\Hometrainer`, or
   - in PowerShell:
     ```powershell
     git clone --branch main https://github.com/bryanbushey/HomeTrainer.git C:\Hometrainer
     ```
   Keep it out of OneDrive (so not in Documents or Desktop if OneDrive backs them up).
2. **Run setup once.** Open the folder and double-click **`scripts\setup.bat`**. It checks for Node.js (and offers to install it with `winget` if missing), installs dependencies, builds the app, and creates `.env` and the `data` folder. If Windows says "Windows protected your PC", click **More info → Run anyway**. If it installed Node.js but then can't find it, close the window and run `setup.bat` again.
3. **Start it.** Double-click **`scripts\start.bat`**. Your browser opens **http://localhost:4100**. Keep that window open while you use the app; closing it stops Hometrainer.
4. **Connect Strava** in the three-step wizard that appears on first launch:
   1. Create your own API app at https://www.strava.com/settings/api. Any name and website work; set **Authorization Callback Domain** to `localhost`.
   2. Paste that app's **Client ID** and **Client Secret** into the wizard.
   3. Click **Connect with Strava** and approve. Your activities start syncing.

Next time, just double-click `scripts\start.bat`.

Optional: **`scripts\install-autostart.bat`** starts Hometrainer in the background every time you log in (`scripts\uninstall-autostart.bat` removes it).

## Install and launch on macOS / Linux

```bash
git clone --branch main https://github.com/bryanbushey/HomeTrainer.git hometrainer
cd hometrainer
./scripts/setup.sh    # once; needs Node.js 22.13+
./scripts/start.sh    # opens http://localhost:4100
```

Then follow the same Strava wizard as step 4 above.

Docker users: `docker compose -f docker/docker-compose.yml up -d --build`.

## Settings

Units (metric or imperial), thresholds (FTP, heart rate, run pace, swim CSS), theme and data export are on the **Settings** page. Optional server settings (port, sync interval, data folder) are in `.env`; see `.env.example`.

## Your keys and data

Your Strava Client ID/Secret and sign-in tokens are saved in `data/` on your computer, which git ignores, so they never end up in a commit. Don't share your `data` folder or `.env` file.

Full walkthrough and troubleshooting: [docs/SETUP.md](docs/SETUP.md).
