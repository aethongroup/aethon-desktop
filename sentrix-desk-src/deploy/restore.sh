#!/usr/bin/env bash
# Restore a backup: ./restore.sh sentrix-2026-11-28T03-15-00-000Z.db   (list them: ./restore.sh)
set -euo pipefail
cd "$(dirname "$0")"
if [ $# -lt 1 ]; then docker compose run --rm --no-deps -T sentrix ls -1 /app/data/backups; exit 0; fi
case "$1" in *[!A-Za-z0-9._-]*) echo "Bad file name"; exit 1;; esac
read -rp "This replaces ALL current data with $1. Type yes to continue: " yn; [ "$yn" = yes ] || exit 1
docker compose stop sentrix
docker compose run --rm --no-deps -T sentrix sh -c "test -f /app/data/backups/$1 && cp /app/data/sentrix.db /app/data/before-restore.db 2>/dev/null; cp /app/data/backups/$1 /app/data/sentrix.db && rm -f /app/data/sentrix.db-wal /app/data/sentrix.db-shm"
docker compose start sentrix
echo "Restored. The previous data was kept as before-restore.db in the volume."
