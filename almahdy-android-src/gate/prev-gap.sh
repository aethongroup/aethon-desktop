#!/usr/bin/env bash
# Measure the PREVIOUS release's OPENING GAP on THIS runner, so the candidate is read beside it on one machine.
#
# usage: prev-gap.sh --apk FILE [--out FILE] [--timeout S]
#        prev-gap.sh --self-test
#
# Why (2026-12-22, main's instruction): the opening-gap row judged one reading against a 400 ms ceiling drawn from four
# readings on this emulator. Run 50973634991 read 448 ms and went red - on a package whose classes.dex, resources.arsc,
# AndroidManifest.xml and assets/version.json were byte-for-byte the same as the package that read 111 ms two runs earlier.
# A fixed ceiling from a handful of readings measures the machine the moment the machine moves, and this row had no way to
# tell a moved machine from a moved app. So the previous release's own APK is installed on this same emulator, launched
# once, and read with the same two log lines the candidate is judged on: "mark: the opening mark is first drawn ... at="
# and "reveal: the platform splash is released ... at=". Two numbers, one machine, no tolerance and no covariate.
#
# Exit 0 with the number printed and written to --out; 3 (COULD-NOT-RUN) when the previous build reported no gap, because a
# previous build that could not be measured is not a zero and not a pass.
set -uo pipefail

PKG=${PKG:-com.aethon.almahdy}
ACT=${ACT:-$PKG/.MainActivity}
LAUNCH_TIMEOUT=${LAUNCH_TIMEOUT:-25}

parse_gap() {  # $1 a logcat dump -> the gap in ms, or empty
  local mark rel
  mark=$(sed -n 's/.*mark: the opening mark is first drawn .*clock=elapsedRealtime at=\([0-9][0-9]*\).*/\1/p' "$1" 2>/dev/null | tail -1)
  rel=$(sed -n 's/.*reveal: the platform splash is released .*clock=elapsedRealtime at=\([0-9][0-9]*\).*/\1/p' "$1" 2>/dev/null | tail -1)
  [ -n "$mark" ] && [ -n "$rel" ] || return 0
  # A release BEFORE the mark is the impossible-order fault, which run.sh names as its own thing; it is not a gap and it
  # must not be averaged into this number.
  [ "$rel" -ge "$mark" ] || return 0
  echo $((rel - mark))
}

guest_uptime() {  # how far into the session the guest is, in whole seconds, or empty
  adb shell cat /proc/uptime 2>/dev/null | tr -d '\r' | cut -d' ' -f1 | cut -d. -f1 | tail -1
}

measure() {  # $1 apk  $2 out file
  local apk=$1 out=$2 up
  [ -f "$apk" ] || { echo "COULD-NOT-RUN: no APK at $apk, so the previous build's opening gap was not measured"; return 3; }
  command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: adb is not on this machine, so the previous build's opening gap was not measured"; return 3; }
  echo "installing the previous build for its opening gap: $apk ($(stat -c%s "$apk" 2>/dev/null || echo '?') bytes)"
  adb install -r -d "$apk" >/tmp/prev-gap-install.txt 2>&1 || {
    echo "COULD-NOT-RUN: the previous build could not be installed, so its opening gap was not measured:"; tail -3 /tmp/prev-gap-install.txt; return 3; }
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
  local waited=0 gap=""
  while [ "$waited" -lt "$((LAUNCH_TIMEOUT * 4))" ]; do
    adb logcat -d > /tmp/prev-gap-logcat.txt 2>/dev/null || true
    gap=$(parse_gap /tmp/prev-gap-logcat.txt)
    [ -n "$gap" ] && break
    sleep 0.25; waited=$((waited + 1))
  done
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb uninstall "$PKG" >/dev/null 2>&1 || true
  if [ -z "$gap" ]; then
    echo "COULD-NOT-RUN: the previous build launched but never reported both its opening mark and the splash release in ${LAUNCH_TIMEOUT}s, so this run has no gap to compare against on this machine"
    return 3
  fi
  # THE NUMBER TRAVELS WITH ITS CONDITION. A number without where it was taken is what cost this gate five attempts: the
  # first pair compared a reading taken seconds after boot with one taken after the gate's own setup rows had run, and
  # nothing in the row said so. The phase and the guest's uptime are written beside the number and the row prints them.
  up=$(guest_uptime)
  PHASE_LINE="${PHASE}${up:+, guest uptime ${up} s}"
  echo "PREVIOUS BUILD OPENING GAP: ${gap} ms, measured ${PHASE_LINE}"
  if [ -n "$out" ]; then
    printf '%s\n' "$gap" > "$out"
    printf '%s\n' "$PHASE_LINE" > "$out.phase"
  fi
  return 0
}

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d) || exit 1
  trap 'rm -rf "$T"' EXIT
  n=0; fail=0
  ok() { n=$((n+1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }
  printf 'I/ALMAHDY: mark: the opening mark is first drawn page=1 app-mode=on clock=elapsedRealtime at=75959\nI/ALMAHDY: reveal: the platform splash is released clock=elapsedRealtime at=76065\n' > "$T/one.txt"
  ok 'the gap is the release minus the mark' '[ "$(parse_gap "$T/one.txt")" = "106" ]'
  printf 'I/ALMAHDY: mark: the opening mark is first drawn app-mode=on clock=elapsedRealtime at=98121\n' > "$T/half.txt"
  ok 'a log with no release reads empty' '[ -z "$(parse_gap "$T/half.txt")" ]'
  printf 'I/ALMAHDY: mark: the opening mark is first drawn clock=elapsedRealtime at=98232\nI/ALMAHDY: reveal: the platform splash is released clock=elapsedRealtime at=98121\n' > "$T/back.txt"
  ok 'a release before the mark is not a gap' '[ -z "$(parse_gap "$T/back.txt")" ]'
  mkdir -p "$T/bin"
  cat > "$T/bin/adb" <<'STUB'
#!/bin/sh
case "$1 $2" in
  "logcat -d") printf 'I/ALMAHDY: mark: the opening mark is first drawn app-mode=on clock=elapsedRealtime at=5000\nI/ALMAHDY: reveal: the platform splash is released clock=elapsedRealtime at=5121\n' ;;
esac
exit 0
STUB
  chmod +x "$T/bin/adb"
  printf 'x' > "$T/fake.apk"
  PATH="$T/bin:$PATH" PHASE="right before the candidate's cold start" measure "$T/fake.apk" "$T/out.txt" > "$T/measure.txt" 2>&1
  ok 'the measured gap is printed and written' '[ "$(cat "$T/out.txt")" = "121" ] && grep -q "PREVIOUS BUILD OPENING GAP: 121 ms" "$T/measure.txt"'
  ok 'the number is written with the condition it was taken under' \
     'grep -q "right before the candidate" "$T/out.txt.phase"'
  PATH="$T/bin:$PATH" measure "$T/missing.apk" "$T/out2.txt" > "$T/missing.txt" 2>&1; rc=$?
  ok 'a missing previous APK is could-not-run' '[ "$rc" = 3 ] && grep -q "COULD-NOT-RUN" "$T/missing.txt"'
  cat > "$T/bin/adb" <<'STUB'
#!/bin/sh
case "$1 $2" in
  "logcat -d") printf 'I/ALMAHDY: nothing useful\n' ;;
esac
exit 0
STUB
  chmod +x "$T/bin/adb"
  PATH="$T/bin:$PATH" LAUNCH_TIMEOUT=1 measure "$T/fake.apk" "$T/out3.txt" > "$T/silent.txt" 2>&1; rc=$?
  ok 'a previous build that never reports is could-not-run' '[ "$rc" = 3 ] && grep -q "never reported both" "$T/silent.txt"'
  if [ "$fail" = 0 ]; then echo "prev-gap self-test: $n passed"; exit 0; fi
  echo "prev-gap self-test: FAILED ($fail of $n)"; exit 1
fi

# TWO ATTEMPTS, BECAUSE MOST OF THE WAYS THIS FAILS ARE TRANSIENT - the previous APK installing slowly, adb not yet ready after
# the emulator came up. A single retry removes most of them without weakening the verdict (main's instruction, 2026-12-22).
# Only after the second attempt does the row go red, and when it does the row's own sentence says the red is about the
# harness and not the build.
ATTEMPTS=${PREV_GAP_ATTEMPTS:-2}

APK=""; OUT=""; PHASE="on this runner"
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK=${2:-}; shift 2 ;;
    --out) OUT=${2:-}; shift 2 ;;
    --phase) PHASE=${2:-"on this runner"}; shift 2 ;;
    --timeout) LAUNCH_TIMEOUT=${2:-25}; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ -n "$APK" ] || { echo "usage: prev-gap.sh --apk FILE [--out FILE]" >&2; exit 2; }
rc=3
for attempt in $(seq 1 "$ATTEMPTS"); do
  echo "=== previous build's opening gap: attempt $attempt of $ATTEMPTS"
  measure "$APK" "$OUT"; rc=$?
  [ "$rc" = 0 ] && exit 0
done
echo "COULD-NOT-RUN: the previous build's opening gap was not measured on this runner after ${ATTEMPTS} attempt(s), so this run has no number to read the candidate beside"
exit 3
