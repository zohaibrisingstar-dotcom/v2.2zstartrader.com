@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Z Star Trader 24H Service

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is missing from PATH.
  pause
  exit /b 1
)
for /f "tokens=1 delims=." %%V in ('node -p "process.versions.node.split('.')[0]"') do set "NODE_MAJOR=%%V"
if %NODE_MAJOR% LSS 24 (
  echo [ERROR] Node.js 24 or newer is required. Current version:
  node -v
  pause
  exit /b 1
)

node --check server.js
if errorlevel 1 (
  echo [ERROR] server.js syntax check failed.
  pause
  exit /b 1
)

where pm2 >nul 2>nul
if errorlevel 1 (
  echo [INFO] Installing PM2 globally for background running and crash recovery...
  call npm install -g pm2
  if errorlevel 1 (
    echo [ERROR] PM2 installation failed. Run this file as Administrator or install PM2 manually:
    echo npm install -g pm2
    pause
    exit /b 1
  )
)

set "PORT=3100"
set "HOST=0.0.0.0"
set "NODE_ENV=development"

pm2 describe zstartrader >nul 2>nul
if errorlevel 1 (
  echo [INFO] Starting Z Star Trader under PM2...
  pm2 start server.js --name zstartrader --time --restart-delay 5000
) else (
  echo [INFO] Restarting existing Z Star Trader PM2 process...
  pm2 restart zstartrader --update-env
)
if errorlevel 1 (
  echo [ERROR] PM2 could not start the server. Run: pm2 logs zstartrader
  pause
  exit /b 1
)
pm2 save

REM Re-launch the saved PM2 process at the current Windows user's next sign-in.
schtasks /Create /TN "ZStarTraderPM2" /SC ONLOGON /TR "cmd.exe /c pm2 resurrect" /F >nul 2>nul
if errorlevel 1 (
  echo [WARNING] Could not create the Windows logon startup task.
  echo PM2 will still restart the server after a crash while this PC is on.
) else (
  echo [OK] Windows sign-in auto-start task is installed.
)

echo.
echo Z Star Trader is running in the background through PM2.
echo Node.js:
node -v
echo.
echo Website: http://localhost:3100/
echo Admin:   http://localhost:3100/admin
echo Health:  http://localhost:3100/api/health
echo.
echo Closing this launcher will NOT stop the PM2 server.
echo Useful commands: pm2 status   ^|   pm2 logs zstartrader   ^|   pm2 restart zstartrader
echo.
start "" "http://localhost:3100/"
start "" "http://localhost:3100/admin"
start "" "http://localhost:3100/api/health"
exit /b 0
