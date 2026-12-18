<#
.SYNOPSIS
  Start Hometrainer and open it in your browser.

.DESCRIPTION
  Starts the server on http://localhost:<PORT> (PORT from .env, default 4100),
  waits until it answers, then opens your browser. Close this window or press
  Ctrl+C to stop Hometrainer. If it is already running, just opens the browser.

.PARAMETER NoBrowser
  Do not open the browser (used by the autostart task).

.PARAMETER LogDir
  Write output to hometrainer.log / hometrainer.err.log in this folder instead
  of the console (used by the autostart task).
#>
[CmdletBinding()]
param(
  [switch]$NoBrowser,
  [string]$LogDir,
  [int]$Port
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$OnWindows = $env:OS -eq 'Windows_NT'
$Npm = if ($OnWindows) { 'npm.cmd' } else { 'npm' }
Set-Location $Root

function Get-EnvValue([string]$Name) {
  $envFile = Join-Path $Root '.env'
  if (-not (Test-Path $envFile)) { return $null }
  foreach ($line in Get-Content $envFile) {
    if ($line -match "^\s*$Name\s*=\s*(.*?)\s*$") { return $Matches[1].Trim('"', "'") }
  }
  return $null
}

function Test-Hometrainer([string]$Url) {
  try {
    $res = Invoke-RestMethod -Uri "$Url/api/health" -TimeoutSec 2 -UseBasicParsing
    return [bool]$res.ok
  } catch { return $false }
}

function Test-PortBusy([int]$P) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $task = $client.ConnectAsync('127.0.0.1', $P)
    return ($task.Wait(500) -and $client.Connected)
  } catch { return $false } finally { $client.Dispose() }
}

function Open-Browser([string]$Url) {
  if ($NoBrowser) { return }
  if ($OnWindows) { Start-Process $Url }
  elseif (Get-Command xdg-open -ErrorAction SilentlyContinue) { & xdg-open $Url | Out-Null }
  elseif (Get-Command open -ErrorAction SilentlyContinue) { & open $Url | Out-Null }
}

if (-not $Port) {
  $fromEnv = if ($env:PORT) { $env:PORT } else { Get-EnvValue 'PORT' }
  $Port = if ($fromEnv) { [int]$fromEnv } else { 4100 }
}
# OAuth with Strava only works on the callback domain you registered: localhost.
$Url = "http://localhost:$Port"

if (Test-Hometrainer $Url) {
  Write-Host "Hometrainer is already running at $Url"
  Open-Browser $Url
  exit 0
}

if (Test-PortBusy $Port) {
  Write-Host "Port $Port is already used by another program." -ForegroundColor Red
  if ($OnWindows) {
    $owner = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($owner) {
      $proc = Get-Process -Id $owner.OwningProcess -ErrorAction SilentlyContinue
      if ($proc) { Write-Host "It is: $($proc.ProcessName) (process id $($proc.Id))." }
    }
  }
  Write-Host "Close that program, or set PORT=4101 in .env (and use http://localhost:4101), then try again."
  exit 1
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js was not found. Run scripts\setup.bat first." -ForegroundColor Red
  exit 1
}

$entry = Join-Path $Root 'server\src\main.ts'
if (-not (Test-Path (Join-Path $Root 'node_modules\tsx'))) {
  Write-Host "Hometrainer is not installed yet. Run scripts\setup.bat first." -ForegroundColor Red
  exit 1
}
if ((Test-Path (Join-Path $Root 'web\package.json')) -and -not (Test-Path (Join-Path $Root 'web\dist\index.html'))) {
  Write-Host "The dashboard is not built yet. Building now (run scripts\setup.bat if this fails)..."
  & $Npm run build
  if ($LASTEXITCODE -ne 0) { Write-Host "Build failed." -ForegroundColor Red; exit 1 }
}

$env:NODE_ENV = 'production'
$env:PORT = "$Port"

# Same as `npm start`, but runs node directly (not through npm.cmd) so Ctrl+C
# stops it cleanly on Windows without a "Terminate batch job?" prompt.
$startArgs = @{ FilePath = (Get-Command node).Source; ArgumentList = @('--import', 'tsx', "`"$entry`""); WorkingDirectory = $Root; PassThru = $true }
if ($LogDir) {
  New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
  $startArgs.RedirectStandardOutput = Join-Path $LogDir 'hometrainer.log'
  $startArgs.RedirectStandardError = Join-Path $LogDir 'hometrainer.err.log'
  if ($OnWindows) { $startArgs.WindowStyle = 'Hidden' }
} else {
  $startArgs.NoNewWindow = $true
  Write-Host "Starting Hometrainer on $Url ..."
  Write-Host "Keep this window open. Close it or press Ctrl+C to stop Hometrainer."
}
$server = Start-Process @startArgs

$deadline = (Get-Date).AddSeconds(60)
while ((Get-Date) -lt $deadline -and -not $server.HasExited) {
  if (Test-Hometrainer $Url) { break }
  Start-Sleep -Milliseconds 500
}
if ($server.HasExited) {
  Write-Host "Hometrainer stopped while starting (exit code $($server.ExitCode))." -ForegroundColor Red
  if ($LogDir) { Write-Host "See $LogDir\hometrainer.err.log" }
  exit 1
}
if (Test-Hometrainer $Url) {
  if (-not $LogDir) { Write-Host "Hometrainer is running at $Url" -ForegroundColor Green }
  Open-Browser $Url
} else {
  Write-Host "Hometrainer is taking a while to answer on $Url. It may still be starting." -ForegroundColor Yellow
}

$server.WaitForExit()
exit $server.ExitCode
