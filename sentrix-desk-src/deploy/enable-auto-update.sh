#!/usr/bin/env bash
# Turn automatic updates on (daily, default 04:30 server time) or off.   sudo bash deploy/enable-auto-update.sh [HH:MM | --off]
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run as root: sudo bash deploy/enable-auto-update.sh"; exit 1; }
cd "$(dirname "$0")"; HERE="$(pwd)"; FILE=/etc/cron.d/sentrix-auto-update
if [ "${1:-}" = "--off" ]; then rm -f "$FILE"; echo "Automatic updates are off."; exit 0; fi
grep -q '^SENTRIX_IMAGE=' .env 2>/dev/null || { echo "Set SENTRIX_IMAGE in deploy/.env first (for example ghcr.io/you/sentrix:2), see DEPLOY.md."; exit 1; }
T="${1:-04:30}"; echo "$T" | grep -Eq '^([01][0-9]|2[0-3]):[0-5][0-9]$' || { echo "Time must look like 04:30"; exit 1; }
echo "${T#*:} ${T%:*} * * * root cd $HERE && ./auto-update.sh >> /var/log/sentrix-update.log 2>&1" > "$FILE"; chmod 644 "$FILE"
echo "Automatic updates will run every day at $T. Log: /var/log/sentrix-update.log. Turn off with: sudo bash deploy/enable-auto-update.sh --off"
