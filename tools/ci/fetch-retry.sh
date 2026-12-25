#!/usr/bin/env bash
# ONE BOUNDED RETRY FOR A FETCH THAT FAILED, AND NOTHING ELSE.
#
# WHY THIS EXISTS. A cut that dies on an artifact fetch is not a verdict about the build. On 2026-12-20 run
# 50642556595 was dispatched for 1.5.42 / 10542 and died in "Build the release APK" with
#
#     > Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20.
#
# and nothing retried it: the feed stayed a version behind with nobody to notice. The first answer to that was a
# separate scheduled sweep that looked at failed runs afterwards and asked the API which ones looked like a
# fetch. It worked once and then went silent - it retired itself on 2026-12-24 (12d6f3844) after a run that
# exited 1 having printed nothing at all, not even the line that says how many runs it examined. A watcher that
# has to guess which cuts failed can be silent, and a silent watcher is worse than none.
#
# So the retry lives in the fetch itself, where the failure is the cut's own and cannot go unprinted: this
# wrapper runs one command, and if that command failed in a way that names a FETCH, it waits and runs it once
# more. Exactly once, whatever happens. A failure that names no fetch - a compile error, a guard that refused,
# a test that failed - is NOT retried, because retrying it would only spend another build on the same answer.
#
# WHAT IT PRINTS. Which url (or which coordinate, when the fetch named no url) and which attempt, on every
# path. If the second attempt also fails, the cut fails with that url in the message, so the next reader does
# not have to open a log to learn what was not fetched.
#
# USAGE
#   bash tools/ci/fetch-retry.sh --name 'the room APK build' -- ./build-apk.sh --stacktrace
#
#   --name NAME     what is being fetched, for the message (required)
#   --wait SECONDS  how long to wait before the one retry (default 10)
#   --              everything after this is the command, run in the caller's cwd
#
# Exit status: 0 when the command succeeded on either attempt; the command's own non-zero status when it failed
# in a shape that is not a fetch; 1 when a fetch-shaped failure repeated.

set -uo pipefail

NAME=''
WAIT=10
while [ "$#" -gt 0 ]; do
  case "$1" in
    --name) NAME="${2:-}"; shift 2 ;;
    --wait) WAIT="${2:-}"; shift 2 ;;
    --) shift; break ;;
    *) echo "fetch-retry: unknown argument '$1' (expected --name, --wait or --)" >&2; exit 2 ;;
  esac
done

if [ -z "$NAME" ]; then
  echo "fetch-retry: --name is required - the message this prints has to say what was being fetched" >&2
  exit 2
fi
if [ "$#" -eq 0 ]; then
  echo "fetch-retry: no command given (put it after --)" >&2
  exit 2
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# The shape of a fetch failure, and only that shape. These are the words a resolver or a downloader uses when
# the artifact did not arrive: Gradle's "Could not resolve" / "Could not GET", curl's connection and TLS
# failures, DNS, and a 5xx from the far end. A compile error or a refused guard matches none of them.
FETCH_SHAPE='Could not resolve|Could not GET|Could not HEAD|Could not download|Could not install|Connection reset|Connection timed out|Read timed out|Temporary failure in name resolution|SSL_ERROR|Bad Gateway|Service Unavailable|Gateway Time-out|server returned HTTP 5[0-9][0-9]|HTTP 5[0-9][0-9]|status code 5[0-9][0-9]'

# The url the failure names, or the coordinate when the far end was named by module rather than by url.
fetch_target() {
  local log="$1" url
  url=$(grep -oE 'https?://[^ )"'"'"'>]+' "$log" 2>/dev/null | head -1)
  if [ -z "$url" ]; then
    url=$(grep -oE 'Could not resolve [^ ,]+' "$log" 2>/dev/null | head -1 | sed 's/^Could not resolve //')
  fi
  if [ -z "$url" ]; then url='(the failure names no url)'; fi
  printf '%s' "$url"
}

run_once() {
  local log="$1"; shift
  local -a st
  # One stream, one order: the command's stdout and stderr go through the same tee, so the log reads the way
  # the runner's log reads. PIPESTATUS[0] is the command's own status - tee's is not the answer to anything.
  "$@" 2>&1 | tee "$log"
  st=("${PIPESTATUS[@]}")
  return "${st[0]}"
}

echo "fetch-retry: attempt 1 of 2 - $NAME"
run_once "$TMP/attempt1.log" "$@"
code=$?
if [ "$code" -eq 0 ]; then
  exit 0
fi

if ! grep -qE "$FETCH_SHAPE" "$TMP/attempt1.log" 2>/dev/null; then
  last=$(tail -n 1 "$TMP/attempt1.log" 2>/dev/null | cut -c1-300)
  echo "fetch-retry: NO RETRY - $NAME failed (exit $code) and the failure names no fetch, so this is not a fetch that could come back. Nothing is retried. Last line the command printed: ${last:-<nothing>}"
  exit "$code"
fi

TARGET="$(fetch_target "$TMP/attempt1.log")"
echo "fetch-retry: FETCH RETRY - attempt 1 of 2 failed fetching $TARGET ($NAME, exit $code). Waiting ${WAIT}s, then one more attempt."

sleep "$WAIT"

echo "fetch-retry: attempt 2 of 2 - $NAME"
run_once "$TMP/attempt2.log" "$@"
code2=$?
if [ "$code2" -eq 0 ]; then
  echo "fetch-retry: attempt 2 of 2 succeeded - $NAME is built; the fetch that failed on attempt 1 was $TARGET"
  exit 0
fi

echo "fetch-retry: FAIL - $NAME failed on both attempts (exit $code then $code2). The fetch this run could not make: $TARGET"
tail -n 5 "$TMP/attempt2.log" 2>/dev/null | cut -c1-300
exit 1
