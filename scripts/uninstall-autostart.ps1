<#
.SYNOPSIS
  Stop Hometrainer from starting at logon (undoes install-autostart.ps1).
  Your data is not touched.
#>
$ErrorActionPreference = 'Stop'
$TaskName = 'Hometrainer'
$ShortcutPath = Join-Path ([Environment]::GetFolderPath('Startup')) 'Hometrainer.lnk'
$removed = $false

if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Removed Task Scheduler task '$TaskName'." -ForegroundColor Green
  $removed = $true
}
if (Test-Path $ShortcutPath) {
  Remove-Item $ShortcutPath -Force
  Write-Host "Removed $ShortcutPath" -ForegroundColor Green
  $removed = $true
}
if (-not $removed) { Write-Host "Autostart was not installed. Nothing to remove." }
Write-Host "If Hometrainer is running in the background, it keeps running until you log out (or end 'node' in Task Manager)."
