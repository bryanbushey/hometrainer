@echo off
rem Double-click to start Hometrainer and open it in your browser. Close this window to stop it.
setlocal
cd /d "%~dp0.."
title Hometrainer
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
if errorlevel 1 pause
