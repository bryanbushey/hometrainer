@echo off
rem Double-click to set up Hometrainer. Runs setup.ps1 without changing your PowerShell execution policy.
setlocal
cd /d "%~dp0.."
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" %*
set EXITCODE=%ERRORLEVEL%
echo.
pause
exit /b %EXITCODE%
