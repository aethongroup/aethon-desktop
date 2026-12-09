#!/usr/bin/env bash
# Update after replacing the project files (or after git pull). Takes a backup first.
set -euo pipefail
cd "$(dirname "$0")"
docker compose exec -T sentrix node --disable-warning=ExperimentalWarning scripts/backup.js || echo "(no backup taken: is the server running?)"
if grep -q '^SENTRIX_IMAGE=' .env; then docker compose pull sentrix && docker compose up -d --no-build; else docker compose up -d --build; fi
docker compose image prune -f >/dev/null 2>&1 || true
docker compose ps
