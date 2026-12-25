#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 26 or newer is required for this package." >&2
  exit 1
fi
if ! command -v pm2 >/dev/null 2>&1; then
  echo "PM2 is not installed. Run: sudo npm install -g pm2" >&2
  exit 1
fi
node --check server.js
node --check web-push.js
node --check service-worker.js

read -r -s -p "Create a strong admin password (at least 16 characters): " ADMIN_PASSWORD
printf '\n'
if [ "${#ADMIN_PASSWORD}" -lt 16 ]; then
  echo "Password must be at least 16 characters." >&2
  exit 1
fi
export NODE_ENV=production
export PORT="${PORT:-3100}"
export DATA_DIR="${DATA_DIR:-$PWD/data}"
mkdir -p "$DATA_DIR"
chmod 700 "$DATA_DIR"
export ADMIN_PASSWORD

if pm2 describe zstartrader >/dev/null 2>&1; then
  pm2 restart zstartrader --update-env
else
  pm2 start server.js --name zstartrader --time
fi
pm2 save
unset ADMIN_PASSWORD

echo "Z Star Trader started under PM2."
echo "App port: $PORT"
echo "Persistent data directory: $DATA_DIR"
echo "Check: curl http://127.0.0.1:$PORT/api/health"
echo "Logs: pm2 logs zstartrader"
