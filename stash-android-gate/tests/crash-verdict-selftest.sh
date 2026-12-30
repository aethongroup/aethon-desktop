#!/usr/bin/env bash
# The crash verdict must be derived from the log, not written beside it.
#
# Measured 2026-12-30, run 52802540818: crash-excerpt.sh prints "no FATAL EXCEPTION for <pkg> in ..." when it
# found none, the verdict grepped for the bare phrase "FATAL EXCEPTION", matched that denial, and the run then
# printed "the app crashed - the FATAL EXCEPTION is printed above and kept in ev/crash-excerpt.txt" directly
# under its own sentence saying no exception was found. A search for a phrase cannot tell an assertion from its
# negation. Fixing that by choosing a different bare string would keep the same weakness, so this proves the
# check against a log that carries ONLY the denial: it must not fire. The second case proves it still fires on
# what logcat actually writes.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
RUN="$HERE/../run.sh"
FN=$(mktemp); DENIAL=$(mktemp); CRASH=$(mktemp)
trap 'rm -f "$FN" "$DENIAL" "$CRASH"' EXIT
sed -n '/^crashed() {/,/^}/p' "$RUN" > "$FN"
[ -s "$FN" ] || { echo "FAIL: run.sh carries no crashed() function, so the crash verdict is not testable at all"; exit 1; }
# shellcheck disable=SC1090
. "$FN"
printf '%s\n' "  no FATAL EXCEPTION for com.aethon.stash in ev/logcat-full.txt, and no other process crashed either - so the process went away without a Java crash: killed, force-stopped, or the system reclaimed it. That is a different finding from a crash, and it points at the device or the launch, not at an exception." > "$DENIAL"
{
  printf '%s\n' "12-30 17:31:02.100  1234  1234 E AndroidRuntime: FATAL EXCEPTION: main"
  printf '%s\n' "	Process: com.aethon.stash, PID: 1234"
} > "$CRASH"
if crashed "$DENIAL"; then
  echo "FAIL: a log carrying only the denial sentence fired the crash verdict - the check is matching the words it denies"
  exit 1
fi
echo "PASS: a log carrying only the denial does not fire the crash verdict"
if ! crashed "$CRASH"; then
  echo "FAIL: a real 'FATAL EXCEPTION: main' line did not fire the crash verdict, so a real crash would read as a kill"
  exit 1
fi
echo "PASS: a real 'FATAL EXCEPTION: main' line fires it"
echo "PASS: crash verdict self-test (2 cases: denial alone, real crash)"
