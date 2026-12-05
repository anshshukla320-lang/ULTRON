@echo off
rem Double-click to update and start ULTRON, then open the dashboard.

rem Run from a copy in TEMP: "git pull" below can replace this very file,
rem and Windows reads a running .bat as it goes, so a changed file would
rem be read from the wrong place.
if /i not "%~1"=="--from-copy" (
  copy /y "%~f0" "%TEMP%\start-ultron.bat" >nul
  "%TEMP%\start-ultron.bat" --from-copy "%~dp0"
)
cd /d "%~2"
title ULTRON

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js isn't installed. Get the LTS version from https://nodejs.org, install it, then run this again.
  pause
  exit /b 1
)

echo Getting the latest ULTRON...
git pull --ff-only
if errorlevel 1 echo Couldn't download the update - starting the version already on this PC.

echo Installing what it needs (the first time takes a few minutes)...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo.
  echo npm install failed - send a screenshot of this window.
  pause
  exit /b 1
)

echo.
echo Starting ULTRON. Keep this window open - closing it stops ULTRON.
echo The browser opens by itself as soon as ULTRON is ready.
echo.
rem Wait until the server really answers (up to 5 minutes), then open the dashboard.
start "" powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 300; $i++) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 'http://localhost:3000/login' | Out-Null; Start-Process 'http://localhost:3000/dashboard'; exit } catch { if ($_.Exception.Response) { Start-Process 'http://localhost:3000/dashboard'; exit } }; Start-Sleep -Seconds 1 }"
call npm run dev -- -p 3000
echo.
echo ULTRON stopped. If there's red error text above, send a screenshot of this window.
pause
