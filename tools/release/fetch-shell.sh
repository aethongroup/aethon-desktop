#!/bin/sh
# Fetch the live shell a desktop cut wraps, and wait for a deploy that is still landing.
#
# WHY THIS EXISTS. The cut and the web deploy are two runs, and on 2026-12-26 the room's 1.5.248 desktop
# cut was dispatched in the same minute as its web deploy: the deploy completed at 08:39:14Z, the linux leg
# had fetched the previous page at 08:38:00Z, and the product's fetcher refused a page that was one deploy
# behind - correctly, and it cost the leg, the release, and a lane's attention. A cut whose site is still
# deploying started early; it should wait for the page it needs rather than fail on it. The wait is
# bounded, it happens only for the one refusal a deploy in flight produces ("the served page says it is X,
# and this cut is Y"), and when it runs out the fetcher's own sentence is the verdict, unchanged: a site
# genuinely serving another build still fails, after asking more than once instead of once.
#
# AND WHY IT IS ONE FILE. This step had three copies, one per leg, and a rule that lives in three copies is
# a rule two of them eventually stop following. The linux leg is where the race was measured; the windows
# and mac legs call the same file, so they wait the same way and cannot drift from it.
#
# usage: fetch-shell.sh <fetcher> <site> <outdir> [logfile]
#   FETCH_SHELL_ATTEMPTS   how many times to ask in total (default 8)
#   FETCH_SHELL_WAIT       seconds between asks (default 45)
# Exit: the fetcher's 0 on success; 1 when it refused and the refusal was not the ordering, or the wait ran
# out. Never 0 on a page the fetcher did not accept.
set -u

FETCHER=${1:?the fetcher to run}
SITE=${2:-}
OUT=${3:?the directory the page is written into}
ATTEMPTS=${FETCH_SHELL_ATTEMPTS:-8}
WAIT=${FETCH_SHELL_WAIT:-45}
PROBE=${GITHUB_WORKSPACE:-.}/gate-common/probe-site.sh
# The caller gets the fetcher's output at a path it names, because a leg reads the provenance line out of it
# (FETCHED_FROM) and a log in a temporary file nobody else knows the name of would have silently emptied the
# package's record of where its page came from.
LOG=${4:-}
if [ -z "$LOG" ]; then LOG=$(mktemp); else : > "$LOG"; fi
attempt=0
while :; do
  attempt=$((attempt + 1))
  python3 "$FETCHER" "$SITE" "$OUT" > "$LOG" 2>&1
  rc=$?
  if [ "$rc" -eq 0 ]; then
    cat "$LOG"
    exit 0
  fi
  # THE FETCHER'S OWN LINE IS THE CLASSIFICATION. A wrapper that guesses from markers the fetcher no longer
  # prints tells the reader the subject said nothing when it spoke.
  said=$(grep -m1 -E '^(FAIL|COULD-NOT-RUN):' "$LOG" || true)
  # ONLY ONE SHAPE WAITS: "the served page says it is X, and this cut is Y" - the page is not the version
  # this cut packages, which is what a deploy still landing looks like. A pin mismatch ("the served page says
  # it is X, the pin expects Y") is a different verdict about a different thing, and waiting for it would
  # spend the bound on a red that is not going to change.
  case "$said" in
    *"the served page says it is"*"and this cut is"*) ;;
    *)
      echo "::error::${said:-the fetcher exited with no FAIL or COULD-NOT-RUN line, so its output below is the whole record of why}"
      echo "the fetcher said, in full:"
      cat "$LOG"
      if [ -n "$SITE" ]; then bash "$PROBE" "$SITE" 3 5 || true; fi
      exit 1
      ;;
  esac
  if [ "$attempt" -ge "$ATTEMPTS" ]; then
    echo "::error::${said}"
    echo "the fetcher said, in full, on the last of $ATTEMPTS asks:"
    cat "$LOG"
    echo "asked $ATTEMPTS times over $((ATTEMPTS * WAIT)) seconds and the host never served the page this cut wraps, so the deploy this cut was waiting for is not the reason - the site is."
    if [ -n "$SITE" ]; then bash "$PROBE" "$SITE" 3 5 || true; fi
    exit 1
  fi
  echo "attempt $attempt of $ATTEMPTS: ${said}"
  echo "a deploy can still be reaching this host, so this cut waits for the page it wraps - asking again in ${WAIT}s"
  sleep "$WAIT"
done
