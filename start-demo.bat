@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Install Node.js LTS first. & pause & exit /b 1)
start "Z Star Trader Server" cmd /k node server.js
timeout /t 4 /nobreak >nul
node demo-setup.js
start "" http://localhost:3100/admin
start "" http://localhost:3100/
echo.
echo Demo is ready. Keep the server window open.
pause
