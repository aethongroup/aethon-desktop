#!/usr/bin/env bash
# Update IDENT to the newest image of its channel (for example ghcr.io/you/sentrix:2, which only moves within version 2),
# with a backup first and an automatic rollback if the new version does not come up healthy.
# Exit codes: 0 updated or already current, 1 failed (or rolled back), 2 not configured, 3 waiting for a newer image than a known bad one.
set -uo pipefail
cd "$(dirname "$0")" || exit 1
say() { echo "[$(date -u +%FT%TZ)] $*"; }
envget() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2-; }
IMAGE="$(envget SENTRIX_IMAGE)"; HOOK="$(envget SENTRIX_ALERT_WEBHOOK)"; NAME="$(envget SENTRIX_INSTANCE_NAME)"
notify() { say "$1"; [ -n "$HOOK" ] || return 0; curl -fsS -m 10 -H 'content-type: application/json' -d "{\"text\":\"[$NAME] $1\",\"content\":\"[$NAME] $1\"}" "$HOOK" >/dev/null 2>&1 || true; }
[ -n "$IMAGE" ] || { say "SENTRIX_IMAGE is not set in deploy/.env (for example ghcr.io/you/sentrix:2). For a local build use update.sh."; exit 2; }
# The instance name prefixes every alert. It used to default to "sentrix", so a host whose .env never
# named it sent alerts that could not be traced back to a machine. It is required only when there is a
# webhook to send to; an install with no alerts configured needs no name.
if [ -n "$HOOK" ]; then
  [ -n "$NAME" ] || { say "SENTRIX_INSTANCE_NAME is not set in deploy/.env, so an alert would go out with no instance named"; exit 2; }
fi

HEALTH="fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
healthy() { local _; for _ in $(seq 1 "${1:-40}"); do docker compose exec -T sentrix node -e "$HEALTH" >/dev/null 2>&1 && return 0; sleep 3; done; return 1; }
version() { docker compose exec -T sentrix node -p "require('./package.json').version" 2>/dev/null | tr -d '\r\n'; }

CID="$(docker compose ps -q sentrix | head -1)"
[ -n "$CID" ] || { notify "UPDATE SKIPPED: the sentrix container is not running."; exit 1; }
OLD_ID="$(docker inspect --format '{{.Image}}' "$CID")"; OLD_VER="$(version)"
docker compose pull sentrix >/dev/null 2>&1 || { notify "update check failed: could not pull $IMAGE (registry unreachable?). Nothing was changed."; exit 1; }
NEW_ID="$(docker image inspect --format '{{.Id}}' "$IMAGE" 2>/dev/null)"
[ -n "$NEW_ID" ] || { notify "update check failed: $IMAGE is not available after the pull."; exit 1; }
[ "$NEW_ID" != "$OLD_ID" ] || { say "already up to date ($OLD_VER)"; exit 0; }
if [ -f .last-failed-image ] && [ "$(cat .last-failed-image)" = "$NEW_ID" ]; then say "the newest image already failed to start here. Waiting for a newer one."; exit 3; fi

say "updating from $OLD_VER"
BACKUP="$(docker compose exec -T sentrix node --disable-warning=ExperimentalWarning scripts/backup.js 2>/dev/null | tail -1 | tr -d '\r')"
[ -n "$BACKUP" ] || { notify "UPDATE CANCELLED: a backup could not be taken first. Nothing was changed."; exit 1; }
docker tag "$OLD_ID" sentrix-rollback:latest
docker compose up -d --no-build sentrix >/dev/null 2>&1
if healthy 40; then
  rm -f .last-failed-image; notify "updated $OLD_VER -> $(version) and it is healthy."; docker image prune -f >/dev/null 2>&1 || true; exit 0
fi

notify "the update FAILED its health check. Rolling back to $OLD_VER and restoring the backup taken just before."
echo "$NEW_ID" > .last-failed-image
docker compose stop sentrix >/dev/null 2>&1
docker compose run --rm --no-deps -T --entrypoint sh sentrix -c "cp '$BACKUP' /app/data/sentrix.db && rm -f /app/data/sentrix.db-wal /app/data/sentrix.db-shm" >/dev/null 2>&1 || notify "WARNING: restoring the database backup failed."
SENTRIX_IMAGE=sentrix-rollback:latest docker compose up -d --no-build sentrix >/dev/null 2>&1
if healthy 40; then notify "rolled back to $OLD_VER and it is healthy. Check the new version's logs: docker compose logs sentrix"; exit 1; fi
notify "ROLLBACK FAILED: sentrix is not healthy. Manual action needed (see DEPLOY.md, restore.sh)."; exit 1
