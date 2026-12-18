# Setting up Hometrainer

From nothing to your own training dashboard in about 10 minutes. Windows 10/11 is the main target; macOS and Linux work too.

Hometrainer runs on your computer. You connect it to Strava through **your own** Strava API app, so your keys and data never pass through anyone else's server.

## Windows

### 1. Get the code

Pick one:

- **Download a zip (easiest).** On the GitHub page click **Code → Download ZIP**, right-click it, choose **Extract All…**, and extract to a folder like `C:\Hometrainer`.
- **Clone with Git.** In PowerShell:
  ```powershell
  cd C:\
  git clone --branch main https://github.com/bryanbushey/HomeTrainer.git Hometrainer
  ```

> Put it somewhere **outside OneDrive** (so not in Documents or Desktop if those are backed up by OneDrive). `C:\Hometrainer` is a good choice. See [OneDrive](#onedrive-dropbox-and-other-synced-folders) below for why.

### 2. Run setup

Open the folder in File Explorer and double-click **`scripts\setup.bat`**.

It will:

1. Check for Node.js 22.13 or newer. If it is missing or old, it offers to install the current LTS with `winget` (built into Windows 10/11). Say **Y**. Windows may ask for permission to install.
2. Install dependencies and build the app (a few minutes the first time). A release download skips this.
3. Create `.env` and the `data` folder.

If Windows shows **"Windows protected your PC"** for the .bat file, click **More info → Run anyway**. That appears for any downloaded script; you can read both `setup.bat` and `setup.ps1` first, they are short.

If setup installed Node.js but then says it still can't find it, close the window and double-click `setup.bat` again so Windows picks up the new PATH.

### 3. Start Hometrainer

Double-click **`scripts\start.bat`**. A window titled *Hometrainer* opens and your browser goes to **http://localhost:4100**.

Keep that window open while you use Hometrainer. Closing it (or pressing Ctrl+C) stops the app. Your data stays.

### 4. Connect Strava (first-run wizard)

The browser shows a three-step wizard.

**Step 1: create your Strava API app.** Go to [strava.com/settings/api](https://www.strava.com/settings/api) and fill in the form exactly as the wizard shows. The only field that really matters is **Authorization Callback Domain: `localhost`**. After you click Create, Strava asks for an icon: upload any image.

![Step 1 of the wizard](images/setup-step1.jpg)

**Step 2: paste your keys.** Copy **Client ID** and **Client Secret** (click *show* first) from the Strava page into the wizard. **Test keys** checks them with Strava without saving; **Save and continue** checks and saves them to `data\config.json`.

![Step 2 of the wizard](images/setup-step2.jpg)

**Step 3: connect.** Click **Connect with Strava**, leave every checkbox ticked on Strava's page, and click **Authorize**. You come back to Hometrainer and your history starts downloading. If anything goes wrong, the wizard says what and how to fix it:

![Step 3 with an error](images/setup-step3-error.jpg)

Recent activities show up within minutes. A long history takes longer (often a day or two for many years of data) because Strava lets an app make only 100 requests every 15 minutes and 1,000 a day. Hometrainer pauses and resumes on its own; you can watch progress in **Settings**.

### 5. Optional: start automatically at login

Double-click **`scripts\install-autostart.bat`**. It registers a Task Scheduler task named *Hometrainer* for your user (no admin needed) that starts the app hidden in the background at login, so it keeps syncing and is always at http://localhost:4100. Logs go to `data\logs\`. To undo, run **`scripts\uninstall-autostart.bat`**.

### Updating

```powershell
cd C:\Hometrainer
git pull
scripts\setup.bat
```

For a release zip, extract the new version to a new folder and copy your old `data` folder and `.env` into it.

## Settings page

Open **Settings** from the left rail (gear icon).

![Settings](images/settings.jpg)

- **Strava**: who is connected, disconnect, change API keys.
- **Sync**: activities downloaded, Strava request usage for the current 15 minutes and today, *Sync now*.
- **Thresholds**: max HR, resting HR, threshold HR (LTHR), FTP, run threshold pace, swim CSS. These drive training load and zones. Leave a box empty to use your Strava zones or an estimate.
- **Display**: metric or imperial units, and the theme (Glass, Calm, Editorial, Night, Kinetic).
- **Your data**: where the data folder is, its size, warnings (for example OneDrive), and **Export my data**, which downloads a standard SQLite file (Strava sign-in tokens removed) you can open with [DB Browser for SQLite](https://sqlitebrowser.org/).

## macOS and Linux

```bash
git clone --branch main https://github.com/bryanbushey/HomeTrainer.git hometrainer
cd hometrainer
./scripts/setup.sh      # needs Node.js 22.13+ (https://nodejs.org, brew install node, or nvm install --lts)
./scripts/start.sh      # opens http://localhost:4100
```

The wizard is the same. To run it in the background, use a `launchd` agent (macOS) or a `systemd --user` service (Linux) that runs `node --import tsx server/src/main.ts` in the repo folder with `NODE_ENV=production`.

## Docker (optional)

If you prefer Docker Desktop to installing Node.js:

```bash
docker compose -f docker/docker-compose.yml up -d --build
```

Then open http://localhost:4100. Data lives in the `hometrainer-data` Docker volume. The port is bound to `127.0.0.1` only.

## Configuration

Everything can be set in the wizard, but `.env` in the Hometrainer folder also works:

| Setting | Default | What it does |
|---|---|---|
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` | empty | Your Strava API app keys. If set here, they win over the wizard. |
| `PORT` | `4100` | Port the app listens on. |
| `DATA_DIR` | `./data` | Folder for the database (`hometrainer.sqlite`), `config.json` and logs. |
| `HOST` | `127.0.0.1` | Set `0.0.0.0` to open the dashboard from other devices on your network. Anyone on your network can then see your data. |
| `ALLOW_REMOTE_SETUP` | off | Set `1` to allow changing Strava keys and exporting data from other devices. Leave off unless you need it. |
| `PUBLIC_URL` | `http://localhost:<PORT>` | The address you open the app on. Its host must match your Strava app's callback domain. |

## Troubleshooting

### "Port 4100 is already used by another program"
`start.bat` tells you which program. Close it, or add `PORT=4101` to `.env` and open http://localhost:4101. If the other program is an old Hometrainer that didn't shut down, end **node.exe** in Task Manager.

### Strava says "redirect_uri invalid" or "Bad Request" after clicking Connect
Your Strava app's **Authorization Callback Domain** must be exactly `localhost`. Fix it at [strava.com/settings/api](https://www.strava.com/settings/api) (Edit). Also open Hometrainer at **http://localhost:4100**, not `http://127.0.0.1:4100`.

### "The Client Secret is wrong"
On the Strava page, click **show** next to Client Secret and copy the whole value. Don't copy the *access token* or *refresh token* listed below it. If you reset the secret on Strava, paste the new one in **Settings → Change API keys**.

### "Hometrainer needs permission to read all your activities"
On Strava's authorization page, leave every checkbox ticked, including *View data about your private activities*.

### PowerShell says "running scripts is disabled on this system"
Use the `.bat` files: they run the PowerShell script with `-ExecutionPolicy Bypass` for that one run without changing your system setting. To run the `.ps1` directly: `powershell -ExecutionPolicy Bypass -File scripts\setup.ps1`.

### Windows Firewall prompt
Hometrainer only listens on `127.0.0.1`, so Windows normally doesn't ask. If you set `HOST=0.0.0.0` you will be asked; allow **Private networks** only.

### Antivirus slows down or blocks setup
Some antivirus tools scan every file `npm` writes, which makes setup slow, and a few quarantine files from `node_modules`. If setup fails with `EPERM` or `EBUSY` errors, wait a minute and run setup again, or add the Hometrainer folder to your antivirus exclusions.

### OneDrive, Dropbox and other synced folders
Hometrainer keeps your data in a SQLite database. Sync tools can lock it, or upload a half-written copy and later "restore" it, which can corrupt it. Hometrainer warns you in Settings and during setup when the folder is synced. Fix: move the whole Hometrainer folder to `C:\Hometrainer` (close Hometrainer first), or set `DATA_DIR=C:\HometrainerData` in `.env`.

### "Node.js ... is too old" / `node:sqlite` errors
Hometrainer needs Node.js 22.13 or newer for its built-in SQLite. Run `scripts\setup.bat` again and accept the update, or install the LTS from [nodejs.org](https://nodejs.org).

### Syncing seems stuck
Open **Settings → Sync**. *Paused by Strava limit* is normal during the first download; it resumes on its own after the 15-minute window or at midnight UTC. *Sign in again* means Strava revoked access (for example you clicked *Revoke Access* on strava.com/settings/apps): click **Fix connection**.

### Starting over
Close Hometrainer and delete the `data` folder. Your Strava account is not affected. To also remove Hometrainer's access on Strava, go to [strava.com/settings/apps](https://www.strava.com/settings/apps) and revoke it.

### Still stuck?
Open an issue on GitHub with what you did, what you expected, and the text in the Hometrainer window (or `data\logs\hometrainer.err.log`). Remove your Client Secret if it appears anywhere.
