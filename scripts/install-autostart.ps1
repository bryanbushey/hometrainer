<#
.SYNOPSIS
  Start Hometrainer automatically when you log in to Windows.

.DESCRIPTION
  Registers a Task Scheduler task named "Hometrainer" for your user that runs
  scripts\start.ps1 hidden at logon, so the dashboard is always at
  http://localhost:4100 and keeps syncing in the background. No admin rights
  needed. If Task Scheduler refuses, falls back to a shortcut in your Startup
  folder. Logs go to data\logs. Remove it with scripts\uninstall-autostart.bat.
#>
[CmdletBinding()]
param([switch]$StartNow)

$ErrorActionPreference = 'Stop'
$TaskName = 'Hometrainer'
$Root = Split-Path -Parent $PSScriptRoot
$StartScript = Join-Path $PSScriptRoot 'start.ps1'
$LogDir = Join-Path $Root 'data\logs'
$ShortcutPath = Join-Path ([Environment]::GetFolderPath('Startup')) 'Hometrainer.lnk'

if ($env:OS -ne 'Windows_NT') {
  Write-Host "Autostart with Task Scheduler is Windows only. On macOS/Linux see docs/SETUP.md." -ForegroundColor Yellow
  exit 1
}

$psExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$psArgs = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$StartScript`" -NoBrowser -LogDir `"$LogDir`""
$user = if ($env:USERDOMAIN) { "$env:USERDOMAIN\$env:USERNAME" } else { $env:USERNAME }

$registered = $false
try {
  $action = New-ScheduledTaskAction -Execute $psExe -Argument $psArgs -WorkingDirectory $Root
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
  $trigger.Delay = 'PT30S'  # let the network come up first
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
  $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
    -Description 'Starts the Hometrainer training dashboard at logon (http://localhost:4100).' -Force | Out-Null
  $registered = $true
  Write-Host "Registered Task Scheduler task '$TaskName' for $user." -ForegroundColor Green
} catch {
  Write-Host "Task Scheduler refused ($($_.Exception.Message)). Using a Startup-folder shortcut instead." -ForegroundColor Yellow
}

if (-not $registered) {
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut($ShortcutPath)
  $lnk.TargetPath = $psExe
  $lnk.Arguments = $psArgs
  $lnk.WorkingDirectory = $Root
  $lnk.WindowStyle = 7  # minimized
  $lnk.Description = 'Start Hometrainer'
  $lnk.Save()
  Write-Host "Created $ShortcutPath" -ForegroundColor Green
}

Write-Host "Hometrainer will start in the background each time you log in."
Write-Host "Open it at http://localhost:4100. Logs: $LogDir"

if ($StartNow) {
  if ($registered) { Start-ScheduledTask -TaskName $TaskName } else { Start-Process $psExe -ArgumentList $psArgs -WorkingDirectory $Root -WindowStyle Hidden }
  Write-Host "Started."
}
