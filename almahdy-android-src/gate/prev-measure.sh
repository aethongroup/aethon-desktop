#!/usr/bin/env bash
# Measure the PREVIOUS release's page paint on THIS runner, so the candidate is compared with it on one machine.
#
# usage: prev-measure.sh --apk FILE [--out FILE] [--timeout S]
#        prev-measure.sh --self-test
#
# Why (2026-12-22, main's instruction): the page-paint row compared the candidate's number with a number recorded from an
# earlier run on a different machine, and had to correct for the difference with the runner's own baseline. That correction
# was wrong in both directions - a ratio of page paint to a trivial activity start manufactured a red out of a build that was
# faster, and the mirror rule manufactured one out of the same build the other way. The machine cannot be corrected for; it
# can be removed. The previous release's own APK is on the product's download route, so the job installs it, launches it
# once, reads the same line the candidate is judged on, and then measures the candidate the same way. Two numbers, one
# machine, no tolerance and no covariate.
#
# The line is the app's own: "pagepaint ms=N", written by the wrapper's opening clock and read here the same way opening.sh
# reads it, so the two numbers are the same measurement rather than two that are said to be.
#
# Exit 0 with the number printed and written to --out; 3 (COULD-NOT-RUN) when the app never reported one, because a previous
# build that could not be measured is not a zero and not a pass.
set -uo pipefail

PKG=${PKG:-com.aethon.almahdy}
ACT=${ACT:-$PKG/.MainActivity}
LAUNCH_TIMEOUT=${LAUNCH_TIMEOUT:-25}

parse() {  # the app's own page clock out of a logcat dump, or empty
  sed -n 's/.*pagepaint ms=\([0-9][0-9]*\).*/\1/p' "$1" 2>/dev/null | head -1
}

measure() {  # $1 apk  $2 out file
  local apk=$1 out=$2
  [ -f "$apk" ] || { echo "COULD-NOT-RUN: no APK at $apk, so the previous build was not measured"; return 3; }
  command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: adb is not on this machine, so the previous build was not measured"; return 3; }
  echo "installing the previous build: $apk ($(stat -c%s "$apk" 2>/dev/null || echo '?') bytes)"
  adb install -r -d "$apk" >/tmp/prev-install.txt 2>&1 || {
    echo "COULD-NOT-RUN: the previous build could not be installed, so it was not measured:"; tail -3 /tmp/prev-install.txt; return 3; }
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
  local waited=0 ms=""
  while [ "$waited" -lt "$((LAUNCH_TIMEOUT * 4))" ]; do
    adb logcat -d > /tmp/prev-logcat.txt 2>/dev/null || true
    ms=$(parse /tmp/prev-logcat.txt)
    [ -n "$ms" ] && break
    sleep 0.25; waited=$((waited + 1))
  done
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb uninstall "$PKG" >/dev/null 2>&1 || true
  if [ -z "$ms" ]; then
    echo "COULD-NOT-RUN: the previous build launched but never reported its page clock in ${LAUNCH_TIMEOUT}s, so this run has no number to compare against on this machine"
    return 3
  fi
  echo "PREVIOUS BUILD PAGE PAINT: ${ms} ms, measured on this runner"
  [ -n "$out" ] && printf '%s\n' "$ms" > "$out"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d) || exit 1
  trap 'rm -rf "$T"' EXIT
  n=0; fail=0
  ok() { n=$((n+1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }
  # The parse, against the line the app actually writes and against a log that carries none.
  printf 'I/ALMAHDY: opening firstframe ms=59 pagepaint ms=1839 extra\n' > "$T/one.txt"
  ok 'the page clock is read out of the app line' '[ "$(parse "$T/one.txt")" = "1839" ]'
  printf 'I/ALMAHDY: something else\n' > "$T/none.txt"
  ok 'a log with no page clock reads empty' '[ -z "$(parse "$T/none.txt")" ]'
  # A stub adb that installs nothing, starts nothing and reports a fixed log: the whole path, without an emulator.
  mkdir -p "$T/bin"
  cat > "$T/bin/adb" <<'STUB'
#!/bin/sh
case "$1 $2" in
  "logcat -d") printf 'I/ALMAHDY: opening firstframe ms=41 pagepaint ms=2046\n' ;;
  "logcat -c") : ;;
  "install -r") : ;;
esac
exit 0
STUB
  chmod +x "$T/bin/adb"
  printf 'x' > "$T/fake.apk"
  PATH="$T/bin:$PATH" measure "$T/fake.apk" "$T/out.txt" > "$T/measure.txt" 2>&1
  ok 'the measured number is printed and written' '[ "$(cat "$T/out.txt")" = "2046" ] && grep -q "PREVIOUS BUILD PAGE PAINT: 2046 ms" "$T/measure.txt"'
  # No APK at all is could-not-run, not a zero.
  PATH="$T/bin:$PATH" measure "$T/missing.apk" "$T/out2.txt" > "$T/missing.txt" 2>&1; rc=$?
  ok 'a missing previous APK is could-not-run' '[ "$rc" = 3 ] && grep -q "COULD-NOT-RUN" "$T/missing.txt"'
  # An app that never reports its clock is could-not-run too.
  cat > "$T/bin/adb" <<'STUB'
#!/bin/sh
case "$1 $2" in
  "logcat -d") printf 'I/ALMAHDY: nothing useful\n' ;;
esac
exit 0
STUB
  chmod +x "$T/bin/adb"
  PATH="$T/bin:$PATH" LAUNCH_TIMEOUT=1 measure "$T/fake.apk" "$T/out3.txt" > "$T/silent.txt" 2>&1; rc=$?
  ok 'a previous build that never reports is could-not-run' '[ "$rc" = 3 ] && grep -q "never reported its page clock" "$T/silent.txt"'
  if [ "$fail" = 0 ]; then echo "prev-measure self-test: $n passed"; exit 0; fi
  echo "prev-measure self-test: FAILED ($fail of $n)"; exit 1
fi

APK=""; OUT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK=${2:-}; shift 2 ;;
    --out) OUT=${2:-}; shift 2 ;;
    --timeout) LAUNCH_TIMEOUT=${2:-25}; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ -n "$APK" ] || { echo "usage: prev-measure.sh --apk FILE [--out FILE]" >&2; exit 2; }
measure "$APK" "$OUT"
