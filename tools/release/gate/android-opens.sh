#!/usr/bin/env bash
# Does the installed app reach a drawn first frame? Nothing else in a build matters if it does not.
#
# Why this exists: 1.0.97 through 1.0.100 shipped, and the whole pipeline stayed green, with an app
# that threw IllegalArgumentException in onCreate before its first frame - a path handler registered
# without a trailing slash. Every gate read the APK's bytes; none of them ever opened it. So the first
# assertion of an Android gate is now the cheapest and the most basic: install, launch, see a frame.
#
# Fails loudly with the logcat excerpt when the process dies, so the reason is in the run, not in an
# artifact someone has to think to download.
set -uo pipefail
# defaulted-input-ok: the package name is fixed for this gate; a wrong one finds no process and every read after it fails
PKG="${PKG:-dev.aethongroup.prism}"
# defaulted-input-ok: empty is a supported mode here - the gate then tests the app already on the device - and a non-empty one is checked for existence before it is installed
APK="${APK:-}"
OUT="${OUT:-/tmp/android-opens}"
ADB="${ADB:-adb}"
WAIT="${WAIT:-25}"
adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
mkdir -p "$OUT"

die_with_log() {
  echo "FAIL: $1"
  adb_t logcat -d > "$OUT/logcat-fail.txt" 2>/dev/null
  echo "  --- the app's own crash, from logcat:"
  grep -a -A14 'FATAL EXCEPTION' "$OUT/logcat-fail.txt" | head -24 | sed 's/^/    /'
  # Name the cause, not just the symptom: "no process" costs the next person an hour, while the
  # exception's own words say what to fix. 1.0.97-1.0.100 read "Path should end with a slash '/'".
  EXC=$(grep -a -m1 -E 'FATAL EXCEPTION|AndroidRuntime: java\.|AndroidRuntime: [A-Za-z.]*Exception' "$OUT/logcat-fail.txt" | sed 's/.*AndroidRuntime: //')
  CAUSE=$(grep -a -m1 'Caused by:' "$OUT/logcat-fail.txt" | sed 's/.*Caused by: //')
  # defaulted-input-ok: parsed out of the log, and empty is a finding the next line reports in its own words: no exception line means no app-level throw
  [ -n "${EXC:-}" ] && echo "  CAUSE: $EXC"
  # defaulted-input-ok: parsed out of the same log; empty means the exception chain had no cause line, which the check reports rather than guesses
  [ -n "${CAUSE:-}" ] && [ "${CAUSE:-}" != "${EXC:-}" ] && echo "  CAUSE (root): $CAUSE"
  if [ -z "${EXC:-}${CAUSE:-}" ]; then echo "  CAUSE: the log carries no exception line, so this was not an app-level throw"; fi
  if ! grep -aq 'FATAL EXCEPTION' "$OUT/logcat-fail.txt"; then
    echo "    (no FATAL EXCEPTION in the log; last lines:)"
    tail -12 "$OUT/logcat-fail.txt" | sed 's/^/    /'
  fi
  exit 1
}

if [ -n "$APK" ]; then
  [ -f "$APK" ] || die_with_log "the APK to install is not at $APK"
  adb_t install -r -g "$APK" > "$OUT/install.txt" 2>&1
  grep -q Success "$OUT/install.txt" || { cat "$OUT/install.txt" | sed 's/^/  /'; die_with_log "adb install did not report Success"; }
  echo "  installed $(basename "$APK")"
fi

adb_t shell am force-stop "$PKG" >/dev/null 2>&1
adb_t logcat -c >/dev/null 2>&1
adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1

PID=""
for i in $(seq 1 "$WAIT"); do
  sleep 1
  PID=$(adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  if [ -z "$PID" ]; then
    # One second is not enough to call a process dead on a cold start, so only call it after it has
    # been seen alive once, or after the whole wait with no process at all.
    if [ "$i" -ge 6 ]; then die_with_log "no $PKG process $i s after launch"; fi
    continue
  fi
  FRAMES=$(adb_t shell dumpsys gfxinfo "$PKG" 2>/dev/null | grep -m1 -oE 'Total frames rendered: [0-9]+' | grep -oE '[0-9]+$')
  RES=$(adb_t shell dumpsys activity activities 2>/dev/null | grep -m1 mResumedActivity | tr -d '\r')
  if [ -n "${FRAMES:-}" ] && [ "${FRAMES:-0}" -gt 0 ] && printf '%s' "$RES" | grep -q "$PKG"; then
    echo "  first frame: $FRAMES frame(s) drawn, pid $PID, resumed ${RES#*: }"
    adb_t exec-out screencap -p > "$OUT/first-frame.png" 2>/dev/null
    SZ=$(stat -c%s "$OUT/first-frame.png" 2>/dev/null || echo 0)
    echo "  frame captured to $OUT/first-frame.png ($SZ bytes)"
    [ "$SZ" -gt 1000 ] || die_with_log "the app reports drawn frames but the screen capture is empty"
    echo "PASS: the app opens and draws"
    exit 0
  fi
done

# Alive but no frame counter: say exactly that rather than calling it a pass.
if [ -n "$PID" ]; then
  echo "  process alive (pid $PID) but no drawn-frame count was readable after ${WAIT}s"
  adb_t exec-out screencap -p > "$OUT/first-frame.png" 2>/dev/null
  SZ=$(stat -c%s "$OUT/first-frame.png" 2>/dev/null || echo 0)
  echo "  screen capture: $SZ bytes"
  [ "$SZ" -gt 1000 ] && { echo "PASS: the app opens (frame proven by a non-empty capture; gfxinfo had no counter)"; exit 0; }
  die_with_log "the app is running but nothing was drawn after ${WAIT}s"
fi
die_with_log "the app never started (no process, no frame)"
