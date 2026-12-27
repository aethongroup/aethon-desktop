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

# Could not measure is not a product failure. This gate exists to say whether the app opens; when the
# machine cannot draw, or the app was never given a chance to run, it has measured nothing about the app
# and must say so in those words rather than call it a red on the product.
could_not_run() {
  echo "COULD-NOT-RUN: $1"
  echo "  nothing about the app was measured here, so this is not a verdict on the APK"
  exit 3
}

# The app's own lines and nothing else. On 2026-12-10 this gate printed a Google Play Services process's
# warnings as "the app's own crash" and its ENOENT as the root cause, for an app whose process had never
# existed. Attribution is the whole point of a crash report: a pid that belongs to the package, or a line
# that names it.
app_lines() {
  local log="$1" out="$2" pids
  : > "$out"
  pids=$(adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  if [ -n "$pids" ]; then
    grep -aE "^[0-9]{2}-[0-9]{2} [0-9:.]+ +($(printf '%s' "$pids" | tr ' ' '|')) +" "$log" >> "$out" 2>/dev/null || true
  fi
  grep -a -e "$PKG" "$log" >> "$out" 2>/dev/null || true
  sort -u -o "$out" "$out" 2>/dev/null || true
}

# --- WHY THE APP IS NO LONGER ALIVE, TOLD APART BY THE LOG --------------------
# Three outcomes, and only one of them is a verdict on the product:
#   app            the app's own process died with an exception of its own -> FAIL
#   platform       the platform killed it and it never drew               -> COULD-NOT-RUN, reason quoted
#   drew-platform  it drew, and something outside it killed it afterwards  -> its own sentence: not a
#                                                                           pass, not the product's fault
# Measured 2026-12-27 on PRISM 1.0.157 (run 52176649570): "Displayed dev.aethongroup.prism/.MainActivity:
# +2s463ms", then sixteen seconds later "ActivityManager: Killing 5547:dev.aethongroup.prism/u0a174
# (adj 0): depends on provider com.google.android.gms/.fonts.provider.FontsProvider in dying proc
# com.google.android.gms.persistent". The gate called that FAIL, which named a healthy app for a machine's
# death. The distinction is structural here, not a sentence someone has to remember.
death_verdict() {  # $1 full logcat, $2 the app's own lines -> prints "<kind>\t<reason>"
  local f="$1" a="$2" syscall drew
  # The app's own death is an exception in ITS OWN lines. Both shapes are read because the two are not
  # the same string in a real log: "FATAL EXCEPTION: main" when AndroidRuntime heads the crash, and a bare
  # "AndroidRuntime: java.lang.RuntimeException: ..." when the head line went to another buffer - which is
  # exactly what run 52175898552 carried, and what a check for the first shape alone would call unknown.
  if grep -aqE 'FATAL EXCEPTION|AndroidRuntime: .*(Exception|Error)' "$a" 2>/dev/null; then
    printf 'app\t%s\n' "$(grep -a -m1 -E 'FATAL EXCEPTION|AndroidRuntime: .*(Exception|Error)' "$a" | sed 's/.*AndroidRuntime: //')"
    return 0
  fi
  syscall=$(grep -a -m1 -E "Killing [0-9]+:${PKG}[^ ]*.*(depends on provider|in dying proc|low memory|empty for [0-9]+s)" "$f" 2>/dev/null || true)
  drew=$(grep -a -m1 -E "Displayed ${PKG}/" "$f" 2>/dev/null || true)
  if [ -n "$syscall" ] && [ -n "$drew" ]; then printf 'drew-platform\t%s\n' "$syscall"; return 0; fi
  if [ -n "$syscall" ]; then printf 'platform\t%s\n' "$syscall"; return 0; fi
  printf 'unknown\tnone\n'
}

die_with_log() {
  adb_t logcat -d > "$OUT/logcat-fail.txt" 2>/dev/null
  app_lines "$OUT/logcat-fail.txt" "$OUT/app-lines.txt"
  # The machine's own ability to draw, from the guest's log. If it cannot allocate a colour buffer, no
  # app can draw here and this gate has nothing to say about the app.
  SURF=$(grep -a -c -E 'Failed to find ColorBuffer|invalid color buffer|Failed to bind to texture|eglCreateWindowSurface failed|Failed to create EGL' "$OUT/logcat-fail.txt" 2>/dev/null || echo 0)
  if [ ! -s "$OUT/app-lines.txt" ]; then
    echo "  the log carries no line from $PKG at all: its process was never created, or never wrote one"
    echo "  (the lines below belong to other processes, shown for context and attributed to nobody)"
    tail -6 "$OUT/logcat-fail.txt" | sed 's/^/    /'
    if [ "${SURF:-0}" -gt 0 ]; then
      echo "  the guest logged ${SURF} colour-buffer/surface error(s) in this window:"
      grep -a -m3 -E 'Failed to find ColorBuffer|invalid color buffer|Failed to bind to texture|eglCreateWindowSurface failed|Failed to create EGL' "$OUT/logcat-fail.txt" | sed 's/^/    /'
      could_not_run "$1 - and the emulator could not allocate a colour buffer, so no app could have drawn here"
    fi
    could_not_run "$1 - the app never wrote a line, so whether it opens was not measured"
  fi
  # THE PLATFORM CAN KILL A HEALTHY APP, AND THAT IS NOT A VERDICT ON THE APP. The three outcomes and
  # their fixtures live in death_verdict above; this is where they are acted on. FAIL is now only for an
  # app that died of its own accord.
  VERDICT=$(death_verdict "$OUT/logcat-fail.txt" "$OUT/app-lines.txt")
  KIND=${VERDICT%%$'\t'*}
  REASON=${VERDICT#*$'\t'}
  case "$KIND" in
    drew-platform)
      echo "  the app drew, and something outside it killed it afterwards:"
      printf '    %s\n' "$REASON"
      grep -a -m1 -E "Displayed ${PKG}/" "$OUT/logcat-fail.txt" | sed 's/.*Displayed/    Displayed/' || true
      echo "OUTCOME: the app drew and was then killed by something outside it - that is not a pass, and it is not the product's fault; whether it stays open was not measured on this machine"
      exit 3 ;;
    platform)
      echo "  the platform killed ${PKG}, not its own code:"
      printf '    %s\n' "$REASON"
      could_not_run "$1 - the platform killed the app (logcat above), so whether it stays open was not measured; that is a fact about the emulator, not a finding about the APK" ;;
  esac
  echo "FAIL: $1"
  echo "  --- the app's own lines from logcat ($(wc -l < "$OUT/app-lines.txt")):"
  grep -a -A8 'FATAL EXCEPTION' "$OUT/app-lines.txt" | head -24 | sed 's/^/    /'
  # Name the cause, not just the symptom: "no process" costs the next person an hour, while the
  # exception's own words say what to fix. 1.0.97-1.0.100 read "Path should end with a slash '/'".
  EXC=$(grep -a -m1 -E 'FATAL EXCEPTION|AndroidRuntime: java\.|AndroidRuntime: [A-Za-z.]*Exception' "$OUT/app-lines.txt" | sed 's/.*AndroidRuntime: //')
  CAUSE=$(grep -a -m1 'Caused by:' "$OUT/app-lines.txt" | sed 's/.*Caused by: //')
  # defaulted-input-ok: parsed out of the app's own lines, and empty is a finding the next line reports in its own words
  [ -n "${EXC:-}" ] && echo "  CAUSE: $EXC"
  # defaulted-input-ok: parsed out of the same lines; empty means the exception chain had no cause line, which the check reports rather than guesses
  [ -n "${CAUSE:-}" ] && [ "${CAUSE:-}" != "${EXC:-}" ] && echo "  CAUSE (root): $CAUSE"
  if [ -z "${EXC:-}${CAUSE:-}" ]; then echo "  CAUSE: the app's own lines carry no exception, so this was not an app-level throw"; fi
  if ! grep -aq 'FATAL EXCEPTION' "$OUT/app-lines.txt"; then
    echo "    (no FATAL EXCEPTION in the app's own lines; its last lines:)"
    tail -12 "$OUT/app-lines.txt" | sed 's/^/    /'
  fi
  exit 1
}

# ---- can this machine draw at all, before the app is touched? --------------------------------
# The emulator's own log carried "Failed to find ColorBuffer: 116" and "Failed to bind to texture:
# invalid color buffer" while this gate reported the app as not drawing. A gate that calls the product
# broken when the machine cannot draw is reporting its own defect as the product's, so the screen is
# captured and read before the app is started.
screen_colours() {
  python3 - "$1" <<'PY'
import struct, sys, zlib
try:
    d = open(sys.argv[1], 'rb').read()
    if d[:8] != b'\x89PNG\r\n\x1a\n':
        print(0); raise SystemExit
    i, idat, w, h, ct = 8, b'', 0, 0, None
    while i < len(d):
        ln = struct.unpack('>I', d[i:i+4])[0]
        typ = d[i+4:i+8]
        body = d[i+8:i+8+ln]
        i += 12 + ln
        if typ == b'IHDR':
            w, h, _bd, ct = struct.unpack('>IIBB', body[:10])
        elif typ == b'IDAT':
            idat += body
        elif typ == b'IEND':
            break
    raw = zlib.decompress(idat)
    bpp = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[ct]
    stride = w * bpp + 1
    seen = set()
    for y in range(0, h, max(1, h // 24)):
        row = raw[y * stride + 1:(y + 1) * stride]
        for x in range(0, len(row), max(1, bpp * 24)):
            seen.add(row[x:x + bpp])
    print(len(seen))
except Exception:
    print(0)
PY
}

# --- the three outcomes, proved on fixtures -----------------------------------
# A rule nobody can run is a sentence. --self-test feeds death_verdict the log from the run that made this
# necessary (52176649570: drew, then the platform killed it) and a genuine crash in the app's own code,
# and checks that each one lands on the outcome it should.
if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); rc=0
  cat > "$T/drew-platform.log" <<'FIXTURE'
12-27 21:53:58.021   512  2871 D CoreBackPreview: Window{d43e59b u0 dev.aethongroup.prism/dev.aethongroup.prism.MainActivity}: Setting back callback
12-27 21:53:58.835   512   531 I ActivityTaskManager: Displayed dev.aethongroup.prism/.MainActivity: +2s463ms
12-27 21:54:14.126   512   874 I ActivityManager: Killing 5547:dev.aethongroup.prism/u0a174 (adj 0): depends on provider com.google.android.gms/.fonts.provider.FontsProvider in dying proc com.google.android.gms.persistent (adj -10000)
12-27 21:54:14.163   512  2253 I WindowManager: WIN DEATH: Window{d43e59b u0 dev.aethongroup.prism/dev.aethongroup.prism.MainActivity}
FIXTURE
  printf 'I ALMAHDY : probe=card painted\n' > "$T/drew-platform.app"
  cat > "$T/app-crash.log" <<'FIXTURE'
12-27 21:47:36.154  5629  5629 V GraphicsEnvironment: ANGLE Developer option for 'dev.aethongroup.prism' set to: 'default'
12-27 21:47:37.213  5629  5629 E AndroidRuntime: Process: dev.aethongroup.prism, PID: 5629
12-27 21:47:37.213  5629  5629 E AndroidRuntime: java.lang.RuntimeException: Unable to start activity ComponentInfo{dev.aethongroup.prism/dev.aethongroup.prism.MainActivity}: java.lang.IllegalArgumentException: Path should end with a slash '/'
FIXTURE
  grep -a 'AndroidRuntime' "$T/app-crash.log" > "$T/app-crash.app"
  printf 'I something: nothing to do with the app\n' > "$T/quiet.log"; : > "$T/quiet.app"

  check() {  # $1 label, $2 log, $3 app-lines, $4 expected kind
    local got; got=$(death_verdict "$2" "$3"); got=${got%%$'\t'*}
    if [ "$got" = "$4" ]; then echo "PASS: $1 reads as $4"
    else echo "FAIL: $1 reads as '$got', expected $4"; rc=1; fi
  }
  check "the app drew and the platform killed it (52176649570)" "$T/drew-platform.log" "$T/drew-platform.app" drew-platform
  check "a crash in the app's own code" "$T/app-crash.log" "$T/app-crash.app" app
  check "a process that left no trace" "$T/quiet.log" "$T/quiet.app" unknown
  rm -rf "$T"
  exit "$rc"
fi

# THE OUTCOME, WRITTEN WHERE A PUBLISH STEP CAN READ IT. This gate has three endings and only one of them is
# a verdict on the product; a publish step that only knows the job "did not fail" cannot tell "the app drew"
# from "the machine could not draw". Measured 2026-12-27: the PRISM android build ran this gate, the gate
# exited 3 on a runner whose emulator never drew, and the publish step's own comment said a broken build
# "fails the run instead of shipping" - which is true of exit 1 and not of exit 3. So the outcome is recorded
# next to the evidence, on every exit path, and the publish step asserts it by name.
_opens_write_verdict() {
  local rc=$?
  local v reason
  case "$rc" in
    0) v=PASS; reason="the app opened and drew a first frame" ;;
    1) v=FAIL; reason="the app did not draw a frame; the logcat excerpt above names why" ;;
    3) v=COULD-NOT-RUN; reason="the app was not measured on this machine, so nothing about the APK was decided" ;;
    *) v=COULD-NOT-RUN; reason="the gate ended with exit $rc, which is not one of its documented endings" ;;
  esac
  printf '%s\t%s\n' "$v" "$reason" > "$OUT/verdict.txt" 2>/dev/null || true
}
trap _opens_write_verdict EXIT

if [ -n "$APK" ]; then
  [ -f "$APK" ] || die_with_log "the APK to install is not at $APK"
  adb_t install -r -g "$APK" > "$OUT/install.txt" 2>&1
  grep -q Success "$OUT/install.txt" || { cat "$OUT/install.txt" | sed 's/^/  /'; die_with_log "adb install did not report Success"; }
  echo "  installed $(basename "$APK")"
fi

# Before the app is touched: can this emulator draw? A flat or unreadable capture means the machine has
# no renderer to measure with, which is a fact about the emulator, not about the APK.
adb_t exec-out screencap -p > "$OUT/screen-before.png" 2>/dev/null
BEFORE_SZ=$(stat -c%s "$OUT/screen-before.png" 2>/dev/null || echo 0)
COLOURS=$(screen_colours "$OUT/screen-before.png")
echo "  screen before launch: $BEFORE_SZ bytes, $COLOURS distinct colour(s) sampled"
if [ "${BEFORE_SZ:-0}" -lt 2000 ] || [ "${COLOURS:-0}" -lt 2 ]; then
  could_not_run "the emulator's own screen is $BEFORE_SZ bytes with $COLOURS distinct colour(s) before this gate touched the app, so nothing can be drawn here and the app's first frame cannot be measured"
fi

adb_t shell am force-stop "$PKG" >/dev/null 2>&1
adb_t logcat -c >/dev/null 2>&1
# The launch is captured, not discarded: a launch that never reached the app and a launch that started an
# app which then died are different findings, and throwing the output away made them look identical.
adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > "$OUT/launch.txt" 2>&1
if grep -q 'No activities found to run' "$OUT/launch.txt"; then
  echo "  the package declares no launcher activity, which is a fact about the APK:"
  sed 's/^/    /' "$OUT/launch.txt"
  die_with_log "the launcher intent found no activity in $PKG"
fi
if ! grep -q 'Events injected: 1' "$OUT/launch.txt"; then
  echo "  the launch command did not inject an event:"
  sed 's/^/    /' "$OUT/launch.txt"
  could_not_run "the launcher intent for $PKG never reached the app (see $OUT/launch.txt), so whether it opens was not measured"
fi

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
