#!/usr/bin/env bash
# The one way to cut Nur.
#
# deploy.sh already decides what is red, but a status only counts if the caller keeps it. The cut was
# run as `./deploy.sh | tee log`, and a pipeline reports the status of tee - 0 - whatever the deploy
# said. That is how v153 shipped while printing "THE SITE HAS MOVED AHEAD OF THE COMMITTED MANIFEST".
#
# So the cut is this script: pipefail makes the deploy's own status the pipeline's, set -e makes it
# this script's, and the log still lands somewhere a person can read afterwards.
set -euo pipefail
cd "$(dirname "$0")"
LOGDIR=../cut-logs
mkdir -p "$LOGDIR"
LOG="$LOGDIR/cut-$(date -u +%Y%m%dT%H%M%SZ).log"
echo "cut log: $LOG"
./deploy.sh "${1:-main}" 2>&1 | tee "$LOG"
