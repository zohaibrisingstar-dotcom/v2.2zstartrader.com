@echo off
cd /d "%~dp0"
pm2 stop zstartrader
echo Server stopped. Data remains in data.json.
pause
