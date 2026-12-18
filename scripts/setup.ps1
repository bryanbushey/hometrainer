<#
.SYNOPSIS
  One-time setup for Hometrainer on Windows.

.DESCRIPTION
  Checks for Node.js 22.13+ (offers to install it with winget), installs
  dependencies, builds the app, creates .env and the data folder, then tells
  you how to start it. Safe to run again at any time (for example after
  `git pull`).

  Run it by double-clicking scripts\setup.bat, or from PowerShell:
    powershell -ExecutionPolicy Bypass -File scripts\setup.ps1

.PARAMETER Yes
  Answer yes to every question (unattended install).

.PARAMETER SkipBuild
  Install dependencies but do not build.
#>
[CmdletBinding()]
param(
  [switch]$Yes,
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$MinNode = [version]'22.13.0'
$Root = Split-Path -Parent $PSScriptRoot
$OnWindows = $env:OS -eq 'Windows_NT'
$Npm = if ($OnWindows) { 'npm.cmd' } else { 'npm' }

function Write-Step([string]$Text) { Write-Host ""; Write-Host "==> $Text" -ForegroundColor Cyan }
function Write-Ok([string]$Text) { Write-Host "    $Text" -ForegroundColor Green }
function Write-Warn([string]$Text) { Write-Host "    $Text" -ForegroundColor Yellow }
function Write-Fail([string]$Text) { Write-Host ""; Write-Host "ERROR: $Text" -ForegroundColor Red }

function Confirm-Step([string]$Question) {
  if ($Yes) { return $true }
  $answer = Read-Host "$Question [Y/n]"
  return ($answer -eq '' -or $answer -match '^(y|yes)$')
}

function Get-NodeVersion {
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if (-not $cmd) { return $null }
  try {
    $raw = (& $cmd.Source --version 2>$null) | Select-Object -First 1
    if ($raw -match '^v?(\d+\.\d+\.\d+)') { return [version]$Matches[1] }
  } catch { }
  return $null
}

function Update-SessionPath {
  # winget updates PATH for new windows only; pull the new value into this one.
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = (@($machine, $user) | Where-Object { $_ }) -join ';'
}

function Invoke-Native([string]$File, [string[]]$Arguments, [string]$What) {
  & $File @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE)." }
}

try {
  Set-Location $Root
  Write-Host ""
  Write-Host "Hometrainer setup" -ForegroundColor White
  Write-Host "Folder: $Root"

  # --- Folder checks -------------------------------------------------------
  $oneDrives = @($env:OneDrive, $env:OneDriveConsumer, $env:OneDriveCommercial) | Where-Object { $_ }
  foreach ($od in $oneDrives) {
    if ($Root.StartsWith($od, [StringComparison]::OrdinalIgnoreCase)) {
      Write-Warn "This folder is inside OneDrive ($od)."
      Write-Warn "OneDrive can lock or roll back the database while it syncs."
      Write-Warn "Recommended: move the Hometrainer folder to e.g. C:\Hometrainer and run setup again."
      if (-not (Confirm-Step '    Continue here anyway?')) { exit 1 }
      break
    }
  }

  # --- Node.js -------------------------------------------------------------
  Write-Step "Checking Node.js (need $MinNode or newer)"
  $nodeVersion = Get-NodeVersion
  if ($nodeVersion -and $nodeVersion -ge $MinNode) {
    Write-Ok "Node.js $nodeVersion found."
  } else {
    if ($nodeVersion) { Write-Warn "Node.js $nodeVersion is too old." } else { Write-Warn "Node.js is not installed." }
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($OnWindows -and $winget) {
      if (Confirm-Step '    Install the current Node.js LTS with winget now?') {
        $wingetArgs = @('install', '--id', 'OpenJS.NodeJS.LTS', '--exact', '--source', 'winget',
          '--accept-source-agreements', '--accept-package-agreements')
        if ($nodeVersion) { $wingetArgs[0] = 'upgrade' }
        & $winget.Source @wingetArgs
        Update-SessionPath
        $nodeVersion = Get-NodeVersion
      }
    }
    if (-not $nodeVersion -or $nodeVersion -lt $MinNode) {
      Write-Fail "Node.js $MinNode or newer is required."
      Write-Host "  Install the LTS version from https://nodejs.org/en/download (Windows Installer, .msi),"
      Write-Host "  then close this window and run scripts\setup.bat again."
      Write-Host "  If you just installed it, close this window first so Windows picks up the new PATH."
      exit 1
    }
    Write-Ok "Node.js $nodeVersion ready."
  }

  if (-not (Get-Command $Npm -ErrorAction SilentlyContinue)) {
    Write-Fail "npm was not found next to Node.js. Reinstall Node.js from https://nodejs.org and try again."
    exit 1
  }

  # --- Dependencies and build ----------------------------------------------
  $isRelease = Test-Path (Join-Path $Root '.release')
  if ($isRelease) {
    Write-Step "Release download detected: dependencies and build are included"
  } else {
    Write-Step "Installing dependencies (first time takes a few minutes)"
    if (Test-Path (Join-Path $Root 'package-lock.json')) {
      Invoke-Native $Npm @('ci', '--no-audit', '--no-fund') 'npm ci'
    } else {
      Invoke-Native $Npm @('install', '--no-audit', '--no-fund') 'npm install'
    }
    Write-Ok "Dependencies installed."

    if (-not $SkipBuild) {
      Write-Step "Building Hometrainer"
      Invoke-Native $Npm @('run', 'build') 'npm run build'
      Write-Ok "Build finished."
    }
  }

  # --- Config and data folder ----------------------------------------------
  Write-Step "Preparing settings"
  $envFile = Join-Path $Root '.env'
  if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $Root '.env.example') $envFile
    Write-Ok "Created .env (you can leave the Strava keys empty and enter them in the browser)."
  } else {
    Write-Ok ".env already exists, left unchanged."
  }
  $dataDir = Join-Path $Root 'data'
  $dataLine = Get-Content $envFile -ErrorAction SilentlyContinue | Where-Object { $_ -match '^\s*DATA_DIR\s*=\s*(.+?)\s*$' } | Select-Object -First 1
  if ($dataLine -and $Matches[1]) {
    $dataDir = if ([IO.Path]::IsPathRooted($Matches[1])) { $Matches[1] } else { Join-Path $Root $Matches[1] }
  }
  $dataDir = [IO.Path]::GetFullPath($dataDir)
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  Write-Ok "Data folder: $dataDir"

  # --- Done -----------------------------------------------------------------
  Write-Host ""
  Write-Host "Setup complete." -ForegroundColor Green
  Write-Host ""
  Write-Host "Next:"
  Write-Host "  1. Double-click scripts\start.bat (or run: npm start)."
  Write-Host "  2. Your browser opens http://localhost:4100 and walks you through connecting Strava."
  Write-Host "  Optional: run scripts\install-autostart.bat to start Hometrainer when you log in."
  Write-Host ""
  exit 0
} catch {
  Write-Fail $_.Exception.Message
  Write-Host "  See docs\SETUP.md, section Troubleshooting, or open an issue on GitHub with the text above."
  exit 1
}
