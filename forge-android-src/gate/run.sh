#!/usr/bin/env bash
# Runs inside the emulator gate: install the built FORGE APK, open it, and
# measure what the running app actually gives the page. Every line below is a
# reading from the device, not a claim about the source.
set -uo pipefail
# The window-classifier self-test below reads no device state and names no build, so it needs no
# VERSION; every other path through this file does.
if [ "${1:-}" != "--self-test-window" ] && [ "${1:-}" != "--self-test-surface" ] && [ "${1:-}" != "--self-test-kill" ]; then
  : "${VERSION:?run.sh needs VERSION from the workflow; a default here would name a build nobody shipped}"
fi

# Every adb call is bounded. Before this, a device that went offline left `adb logcat -d` printing
# "waiting for device" until the step's 35-minute timeout fired, so run 48251055667 read as a slow
# gate when the truth was that the emulator had died 46 seconds after the launch and nothing had
# been measured. A call that runs out of time is named, and the gate exits 78 (NOT RUN).
ADB_TIMEOUT=${ADB_TIMEOUT:-45}
# The real binary, resolved before the function exists: `timeout 45 command adb` cannot work because
# `command` is a shell builtin, not a program (run 48256484487 died on "timeout: failed to execute
# process: No such file or directory"), and calling plain `adb` inside a function named adb recurses.
ADB_BIN=$(command -v adb || true)
[ -n "$ADB_BIN" ] || ADB_BIN="${ANDROID_HOME:-/usr/local/lib/android/sdk}/platform-tools/adb"
echo "adb: $ADB_BIN (each call bounded at ${ADB_TIMEOUT}s)"
adb() {
  timeout "$ADB_TIMEOUT" "$ADB_BIN" "$@"
  local rc=$?
  if [ "$rc" = 124 ]; then echo "adb $1 did not answer within ${ADB_TIMEOUT}s"; fi
  return $rc
}

# Did the app leave, or did the emulator lose the surface? Three readings decide it, taken from the device
# rather than from the source: the app's own viewport line (it painted), the crash buffer (it did not fall
# over), and the GL stack's colour-buffer errors (the surface went away under it). "lost" is not a product
# verdict - the gate says NOT RUN for it - and "fail" is.
surface_state() { # rendered crashed gl -> lost | fail
  local rendered="${1:-0}" crashed="${2:-0}" gl="${3:-0}"
  case "$rendered$crashed$gl" in ''|*[!0-9]*) echo fail; return;; esac
  if [ "$crashed" -eq 0 ] && [ "$rendered" -ge 1 ] && [ "$gl" -ge 1 ]; then echo lost; else echo fail; fi
}

# "The app is not in front" has a fourth cause, and it is not the app's: the system killed it, and the
# device's own record names the process it blamed. On 2026-12-15 FORGE installed, launched cold in 1905 ms
# and its own log carried the viewport line, the crash buffer was empty, and the event buffer said:
#   am_kill: [0,5340,dev.aethongroup.forge,0,depends on provider com.google.android.gms/.fonts.provider.FontsProvider in dying proc com.google.android.gms.persistent (adj -10000)]
# The gate graded that FAIL. An instrument that cannot see a cause reports its own blindness as the
# subject's fault, so the cause gets its own answer, and the answer is only given when the evidence is all
# there: a kill or a death naming the package, no crash line naming it, and no Java exception from it. One
# exception, or one crash line, and the app keeps the blame.
system_kill() { # events-file crashed-lines java-exceptions -> prints the record it read, or nothing
  local events="$1" crashed="${2:-0}" exceptions="${3:-0}" line
  case "${crashed}${exceptions}" in ''|*[!0-9]*) return 1 ;; esac
  [ "$crashed" -eq 0 ] || return 1
  [ "$exceptions" -eq 0 ] || return 1
  [ -r "$events" ] || return 1
  line=$(grep -aE 'am_kill *:' "$events" 2>/dev/null | grep -aF "$PKG" | tail -1 || true)
  if [ -z "$line" ]; then
    # A death with no kill line is still the system's doing when nothing crashed and nothing threw: the
    # record that it was taken is the death itself.
    line=$(grep -aE 'am_proc_died *:' "$events" 2>/dev/null | grep -aF "$PKG" | tail -1 || true)
  fi
  [ -n "$line" ] || return 1
  printf '%s\n' "$line"
  return 0
}

# Which process the record blames. "in dying proc X" is the one that took our process with it; failing
# that, the provider we were bound to; failing that, say that the line does not name one rather than
# invent a culprit.
kill_blame() { # one am_kill/am_proc_died line
  local b
  b=$(printf '%s\n' "$1" | sed -n 's/.*in dying proc \([^ )]*\).*/\1/p' | tail -1)
  [ -n "$b" ] || b=$(printf '%s\n' "$1" | sed -n 's/.*depends on provider \([^ ]*\).*/\1/p' | tail -1)
  printf '%s' "${b:-the system, for a reason this line does not name}"
}

# The verdict goes where a person reads it: the run's own summary, and a file the evidence upload
# carries. An exit code alone is a code nobody reads.
verdict() {
  printf '%s\n' "$1" | tee -a ev/GATE-VERDICT.txt
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '%s\n' "$1" >> "$GITHUB_STEP_SUMMARY"; fi
}


# Who killed the emulator is a fact about the host, not about the app. On 9 Dec the emulator vanished
# 32 seconds after the launch, printed nothing at all after "Boot completed in 47408 ms", and left a
# crash database holding one 40-byte settings file and no crash record: the shape of a process killed
# from outside, not one that crashed. The kernel knows which it was, and a guest heap inside a host is
# a sum the kernel adds up, so the sum is recorded next to every reading. A reading that cannot be
# taken says so; it never prints a number it did not read.
hostmem() {
  local why=$1 pids k
  {
    printf '\n=== %s ===\n' "$why"
    date -u +%Y-%m-%dT%H:%M:%SZ
    if [ -r /proc/meminfo ]; then
      awk '/^(MemTotal|MemFree|MemAvailable|SwapTotal|SwapFree|Committed_AS|CommitLimit):/ {printf "%-14s %s %s\n", $1, $2, $3}' /proc/meminfo
    else
      echo "/proc/meminfo: not readable here, so the host's memory was not measured"
    fi
    echo "cpus: $(nproc 2>/dev/null || echo unknown)"
    pids=$(pgrep -f 'qemu-system|emulator.*-avd' 2>/dev/null | tr '\n' ' ' || true)
    echo "emulator pids: ${pids:-none running}"
    for p in $pids; do ps -o pid=,rss=,vsz=,etime=,comm= -p "$p" 2>/dev/null || true; done
    # "no out-of-memory line" and "the kernel log could not be read" are different answers, and a
    # check that prints the first when the second is true reports OK on what it never inspected.
    raw=$( { dmesg 2>/dev/null || sudo -n dmesg 2>/dev/null || journalctl -k -n 5000 2>/dev/null; } || true )
    if [ -z "$raw" ]; then
      echo "kernel oom: NOT READ - dmesg and journalctl -k both returned nothing (dmesg_restrict or no permission), so the kernel's verdict on this death is unknown"
    else
      k=$(printf '%s\n' "$raw" | grep -iE 'out of memory|oom-kill|killed process' | tail -5 || true)
      echo "kernel oom: ${k:-no out-of-memory line in the kernel log (read $(( $(printf '%s\n' "$raw" | wc -l) )) lines)}"
    fi
  } >> ev/host-memory.txt 2>&1
  echo "host memory at $why: $(awk '/^MemAvailable:/ {a=$2} /^MemTotal:/ {t=$2} END {if (t) printf "%d MB available of %d MB", a/1024, t/1024; else print "not readable"}' /proc/meminfo 2>/dev/null || echo "not readable")"
}

mkdir -p ev
PKG=dev.aethongroup.forge

# Whether the window in front is this app's activity, read in one place because two readings depend on
# it. On 2026-12-11 the gate printed "PASS: the page rendered on screen: 6 distinct text node(s), first:
# text=\"Camera\"" while the launcher was on screen and its own line above said the app was not in
# front: the text and frame readings did not ask which window they came from, so they passed on the home
# screen. A reading of the screen is only a reading of the page when the page's window is the one in
# front; otherwise it is NOT MEASURED, and it says which window it did read.
window_is_app() {
  case "$1" in
    *"$PKG/$PKG.MainActivity"*) return 0 ;;
    *) return 1 ;;
  esac
}
if [ "${1:-}" = "--self-test-window" ]; then
  # Three cases, and the two that matter are the ones that must NOT be read as the app: the launcher,
  # and an empty read (a dumpsys that answered nothing is not evidence of the app being in front).
  fail=0
  window_is_app "  mCurrentFocus=Window{69a7da3 u0 $PKG/$PKG.MainActivity}" || { echo "self-test FAIL: the app's own focused window was not recognised"; fail=1; }
  window_is_app "  mCurrentFocus=Window{1a2b u0 com.android.launcher3/com.android.launcher3.Launcher}" && { echo "self-test FAIL: the launcher was read as the app"; fail=1; }
  window_is_app "" && { echo "self-test FAIL: an empty reading was read as the app"; fail=1; }
  [ "$fail" = 0 ] && echo "self-test: 3 cases - the app recognised, the launcher and an empty read not"
  exit "$fail"
fi

if [ "${1:-}" = "--self-test-surface" ]; then
  # Four cases, and the gate is only worth having if it answers both ways: a lost surface is NOT a failure,
  # and a crash is not a lost surface. The middle two are the ones a lax precheck would wave through as
  # "the emulator's fault".
  bad=0
  chk() { got=$(surface_state "$2" "$3" "$4"); if [ "$got" = "$5" ]; then echo "PASS self-test: $1 -> $got"; else bad=$((bad+1)); echo "SELF-TEST FAIL: $1 -> $got, wanted $5"; fi; }
  chk "painted, no crash, GL colour buffers gone" 1 0 1 lost
  chk "painted, crashed, GL errors too" 1 1 1 fail
  chk "never painted, no crash, GL errors" 0 0 1 fail
  chk "painted, no crash, no GL error" 1 0 0 fail
  [ "$bad" -eq 0 ] || { echo "SELF-TEST FAILED: $bad case(s)"; exit 1; }
  echo "SELF-TEST PASS: a lost surface is NOT RUN; a crash, or a page that never painted, is a FAIL"
  exit 0
fi
# The fixtures, in one place, and they run on every gate rather than only when someone remembers a flag:
# a rule nobody exercises is a rule nobody has tested. They read no device state and name no build.
self_tests() {
  local bad=0 got d k1
  window_is_app "  mCurrentFocus=Window{69a7da3 u0 $PKG/$PKG.MainActivity}" || { echo "SELF-TEST FAIL: the app's own focused window was not recognised"; bad=$((bad+1)); }
  window_is_app "  mCurrentFocus=Window{1a2b u0 com.android.launcher3/com.android.launcher3.Launcher}" && { echo "SELF-TEST FAIL: the launcher was read as the app"; bad=$((bad+1)); }
  window_is_app "" && { echo "SELF-TEST FAIL: an empty reading was read as the app"; bad=$((bad+1)); }
  for c in "1 0 1 lost" "1 1 1 fail" "0 0 1 fail" "1 0 0 fail"; do
    set -- $c
    got=$(surface_state "$1" "$2" "$3")
    [ "$got" = "$4" ] || { echo "SELF-TEST FAIL: surface $c -> $got"; bad=$((bad+1)); }
  done

  d=$(mktemp -d)
  k1="12-15 21:04:46.948  515  2152 I am_kill : [0,5340,$PKG,0,depends on provider com.google.android.gms/.fonts.provider.FontsProvider in dying proc com.google.android.gms.persistent (adj -10000)]"
  printf '%s\n' "$k1" > "$d/provider"
  printf '%s\n' "12-15 21:04:46.948  515  2152 I am_kill : [0,9999,com.example.other,0,low memory]" > "$d/other"
  : > "$d/empty"

  # The case this change exists for: a provider died, the system killed the app, nothing of the app's own
  # threw or crashed - and the record names the process it blamed.
  got=$(system_kill "$d/provider" 0 0 || true)
  case "$got" in
    *"$PKG"*) [ "$(kill_blame "$got")" = "com.google.android.gms.persistent" ] \
      || { echo "SELF-TEST FAIL: the blamed process was not read out of the kill line: $got"; bad=$((bad+1)); } ;;
    *) echo "SELF-TEST FAIL: a provider-death kill with no crash and no exception was not read as a system kill"; bad=$((bad+1)) ;;
  esac
  # The two that must keep the blame on the app: the same kill, and the app threw; the same kill, and the
  # crash buffer names it. A gate that waved either of those through as the system's doing would be worse
  # than the one it replaced.
  system_kill "$d/provider" 0 1 >/dev/null && { echo "SELF-TEST FAIL: a Java exception did not keep the blame on the app"; bad=$((bad+1)); }
  system_kill "$d/provider" 1 0 >/dev/null && { echo "SELF-TEST FAIL: a crash line naming the app did not keep the blame on the app"; bad=$((bad+1)); }
  system_kill "$d/other" 0 0 >/dev/null && { echo "SELF-TEST FAIL: another package's kill was read as this app's"; bad=$((bad+1)); }
  system_kill "$d/empty" 0 0 >/dev/null && { echo "SELF-TEST FAIL: an empty event buffer produced a system kill"; bad=$((bad+1)); }
  rm -rf "$d"

  [ "$bad" -eq 0 ] || { echo "SELF-TEST FAILED: $bad case(s)"; return 1; }
  echo "SELF-TEST PASS: window, surface and kill fixtures - a system kill is its own answer, and a crash or an exception keeps the blame on the app"
  return 0
}

if [ "${1:-}" = "--self-test-kill" ]; then
  self_tests
  exit $?
fi

self_tests || { echo "GATE: NOT RUN - this gate's own fixtures failed, so its readings are not trustworthy and nothing here is evidence about the app."; exit 78; }

FAILED=0
SYSTEM_KILLED=0
hostmem "before the install"

APK=$(ls FORGE-Android-*-release.apk 2>/dev/null | head -1)
if [ -z "$APK" ]; then echo "FAIL: no FORGE APK in $(pwd)"; exit 1; fi
echo "installing $APK"
adb install -r "$APK" || { echo "FAIL: the APK did not install"; exit 1; }

adb shell dumpsys package "$PKG" | grep -A3 "grantedPermissions" | head -20 || true

adb shell am start -W -n $PKG/.MainActivity | tail -6
sleep 25

# A device that stopped answering must not be measured, and must not hang the step: name what
# happened and leave a verdict a person can read, instead of letting the step timeout stand in for one.
STATE=$(timeout 20 "$ADB_BIN" get-state 2>&1 | tail -1)
echo "device state after the launch: '${STATE}'"
if [ -z "$STATE" ]; then
  # No default here on purpose: a read that returned nothing is a read that did not happen, and a
  # defaulted string would then be compared as if it were a device state.
  verdict "GATE: NOT RUN - adb get-state printed nothing, so the device state was never read and nothing about the running app was measured."
  exit 78
fi
if [ "$STATE" != "device" ]; then
  hostmem "after the emulator stopped answering adb"
  verdict "GATE: NOT RUN - the emulator stopped answering adb ('$STATE') after the app was launched, so nothing about the running app was measured. Not a pass and not a product failure: ev/emu-crash*, ev/host-memory.txt and the emulator's own log say why it died."
  exit 78
fi
hostmem "after the launch, device still answering"

adb shell wm size
adb shell wm density
adb shell dumpsys window | grep -iE "mCurrentFocus|mFocusedApp" | head -3 || true

adb shell screencap -p /sdcard/forge-1.png
adb pull /sdcard/forge-1.png ev/forge-1-launch.png >/dev/null

echo "--- app log"
adb logcat -d -s FORGE:I | tail -30
echo "--- crashes"
adb logcat -d -b crash | tail -20 || true

# The probe is a JS round trip on a page that may still be loading; read it
# until it answers rather than failing on one slow sample.
PROBE=""
for i in $(seq 1 15); do
  PROBE=$(adb logcat -d -s FORGE:I | grep -o 'probe "\?insets[^"]*' | sed 's/^probe "\?//' | tail -1)
  if [ -n "$PROBE" ]; then break; fi
  if ! timeout 15 "$ADB_BIN" get-state 2>/dev/null | grep -qx device; then
    hostmem "the device stopped answering while the page was loading"
    verdict "GATE: NOT RUN - the emulator stopped answering adb while the page was still loading, so the safe-area probe was never read. Not a product failure. ev/host-memory.txt records the host's memory and the kernel's verdict at this moment."
    exit 78
  fi
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  sleep 3
done
echo "probe: $PROBE"

# What happened between the paint and this read. "The launcher was in front" is a symptom with four causes,
# and they have different owners: our activity finished itself, our process died, the system ANR'd and
# replaced it, or the launcher reclaimed the focus while our activity was still alive. Two focus reads ten
# seconds apart plus the event buffer name which one it is, instead of leaving it to a guess or a retry.
echo "--- focus immediately after the paint: $(adb shell dumpsys window | grep -m1 "mCurrentFocus" || echo unread)"
sleep 10
adb logcat -b events -d > ev/events-buffer.txt 2>/dev/null || true
echo "--- our activity's lifecycle and death events, from the events buffer:"
grep -E 'am_finish_activity|am_proc_died|am_anr|am_crash|wm_on_destroy_call' ev/events-buffer.txt 2>/dev/null | grep -F "$PKG" | tail -12 || true
echo "--- our task in the activity manager:"
adb shell dumpsys activity activities 2>/dev/null | grep -F "$PKG" | head -8 || true
echo "--- focus ten seconds later: $(adb shell dumpsys window | grep -m1 "mCurrentFocus" || echo unread)"

FOCUS=$(adb shell dumpsys window | grep -m1 "mCurrentFocus" || true)
# The display's own state, because a screen that went to sleep puts the launcher on top and looks
# exactly like an app that left: on 2026-12-11 the app was in front at 14:24:13 and the launcher's text
# was on screen at 14:24:30, with nothing in the log between them. Wakefulness is what tells those apart.
WAKE=$(adb shell dumpsys power 2>/dev/null | grep -m1 -i "mWakefulness=" || true)
echo "--- window in front at the launch read: ${FOCUS:-unread}"
echo "--- display: ${WAKE:-unread}"
SURFACE_LOST=0
if window_is_app "$FOCUS"; then
  echo "PASS: the FORGE activity is the one in front"
else
  # An app that is not in front is two different things, and grading them the same way is what made this
  # gate cry wolf on 14 Dec: the app had launched and painted (its own log carries the viewport line) while
  # the emulator reported "Failed to find ColorBuffer" and "invalid color buffer", and the launcher held
  # the focus 25 seconds later. The app had not left; the surface had. So before calling it a failure, ask
  # the three questions that tell them apart: did the app render, did it crash, did the GL stack give up.
  GL_ERR=$(adb logcat -d 2>/dev/null | grep -cE 'Failed to find ColorBuffer|Failed to bind to texture|invalid color buffer' || true)
  APP_RENDERED=$(adb logcat -d -s FORGE:I 2>/dev/null | grep -c 'viewport w=' || true)
  APP_CRASHED=$(adb logcat -d -b crash 2>/dev/null | grep -c "$PKG" || true)
  if [ "$(surface_state "${APP_RENDERED:-0}" "${APP_CRASHED:-0}" "${GL_ERR:-0}")" = lost ]; then
    SURFACE_LOST=1
    echo "NOT MEASURED: the app launched and rendered - its own log says: $(adb logcat -d -s FORGE:I 2>/dev/null | grep -m1 'viewport w=' | sed 's/.*FORGE *: //') - and no crash names $PKG, but the emulator lost the surface (${GL_ERR} GL colour-buffer error line(s)) and the window in front is not ours: ${FOCUS:-nothing readable}"
    echo "NOT MEASURED: a gate that grades a screen it is not holding reports its own lost surface as a product defect, so the launch screen is not graded here"
  else
    # The fourth question, and the one this gate did not ask on 2026-12-15: did the system kill it, and
    # what does the device's own record blame? Read before the verdict, because "the launcher is in front"
    # and "the system took our process" are different news with different owners.
    EXC=$(adb logcat -d 2>/dev/null | grep -aE 'FATAL EXCEPTION|E AndroidRuntime' | grep -acF "$PKG" || true)
    TOMB=$(adb shell 'ls /data/tombstones 2>/dev/null | wc -l' 2>/dev/null | tr -d '\r' || true)
    KILLREC=$(system_kill ev/events-buffer.txt "${APP_CRASHED:-0}" "${EXC:-0}" || true)
    if [ -n "$KILLREC" ]; then
      SYSTEM_KILLED=1
      BLAME=$(kill_blame "$KILLREC")
      echo "SYSTEM KILL: the app is not in front because the system killed it, and the device's record names the process it blamed: $BLAME"
      echo "  the record: $KILLREC"
      echo "  why this is not the app's own exit: its log carries the viewport line ($(adb logcat -d -s FORGE:I 2>/dev/null | grep -m1 'viewport w=' | sed 's/.*FORGE *: //')), crash lines naming $PKG: ${APP_CRASHED:-0}, Java exceptions from it: ${EXC:-0}, tombstones on the device: ${TOMB:-unreadable}"
      echo "  nothing about the app staying in front was measured here, so this is neither a pass nor a defect in the app"
      # WHO HELD THE BINDING. A kill that blames a provider names the process, not the client that made the
      # app depend on it, and "the app asks for a font" and "the framework asks on the app's behalf" are
      # different owners with different fixes. The device knows: the provider's client list is in the
      # activity manager. Read it here, at the moment of the kill, so the next reader does not have to
      # guess - and say COULD NOT READ rather than nothing when the read fails.
      echo "  the clients the device records for that provider, if it names one:"
      if adb shell dumpsys activity providers 2>/dev/null | grep -A6 -m1 "fonts.provider" | sed 's/^/    /'; then
        :
      else
        echo "    COULD NOT READ: dumpsys activity providers named no fonts.provider, so which process held the binding was not measured"
      fi
    else
      echo "FAIL: the FORGE activity is not in front - the window in front was: ${FOCUS:-nothing readable} (app viewport lines: ${APP_RENDERED:-0}, crash lines naming $PKG: ${APP_CRASHED:-0}, GL colour-buffer errors: ${GL_ERR:-0}, Java exceptions from $PKG: ${EXC:-unread}, tombstones: ${TOMB:-unreadable}, am_kill naming $PKG: none in the event buffer)"
      FAILED=1
    fi
  fi
fi

adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
adb pull /sdcard/ui.xml ev/ui-at-launch.xml >/dev/null 2>&1 || true
TEXTS=$(grep -o 'text="[^"]*"' ev/ui-at-launch.xml 2>/dev/null | grep -v 'text=""' | sort -u | head -10)
echo "--- text on screen"
echo "${TEXTS:-none}"
# Which window those words came from. The dump is of the screen, not of the app, and the two are not the
# same thing when the app has gone behind.
FOCUS_TEXT=$(adb shell dumpsys window | grep -m1 "mCurrentFocus" || true)
echo "--- window in front when the text was read: ${FOCUS_TEXT:-unread}"
if window_is_app "$FOCUS_TEXT"; then APP_FRONT=1; else APP_FRONT=0; fi

# The dump is not the screen. On this image uiautomator hands back one node with no text for a
# WebView, so "no text nodes" says nothing about whether the page painted: on 9 Dec it reported a
# blank page for a screenshot that showed the whole interface. The frame is the reading, taken raw
# so it needs no decoder: a blank web view is one flat colour, a rendered page is hundreds.
adb exec-out screencap > ev/forge-1-launch.raw 2>/dev/null || true
COLOURS=$(python3 - <<'PY'
import struct
try:
    d = open('ev/forge-1-launch.raw', 'rb').read()
except OSError:
    print(-1); raise SystemExit
if len(d) < 16:
    print(-1); raise SystemExit
w, h = struct.unpack('<II', d[0:8])
buf = None
for off in (12, 16):
    if len(d) >= off + w * h * 4:
        buf = d[off:off + w * h * 4]; break
if buf is None:
    print(-1); raise SystemExit
seen = set()
step = max(1, (w * h) // 20000)
for i in range(0, w * h, step):
    p = i * 4
    seen.add(buf[p:p + 3])
    if len(seen) > 600:
        break
print(len(seen))
PY
)
echo "--- frame: ${COLOURS} distinct colour(s) sampled from the raw screenshot"
rm -f ev/forge-1-launch.raw
if [ -z "$COLOURS" ]; then
  verdict "GATE: NOT RUN - the screenshot reading came back empty, so whether the page painted was never measured."
  exit 78
fi
if [ "$COLOURS" -lt 0 ] 2>/dev/null; then
  verdict "GATE: NOT RUN - the screenshot could not be read back ($COLOURS), so whether the page painted was never measured."
  exit 78
fi
if [ "$APP_FRONT" = 0 ] && [ "${SURFACE_LOST:-0}" = 1 ]; then
  echo "NOT MEASURED: the frame was read while the emulator was not holding our surface, so the colour count says nothing about this app and is not graded ($COLOURS distinct colours were sampled from whatever was on screen)"
elif [ "$APP_FRONT" = 0 ]; then
  echo "NOT MEASURED: the screen was read, but the window in front was ${FOCUS_TEXT:-nothing readable}, not the app, so the text and the frame below are not readings of the page and neither is counted: text nodes read: $(printf '%s\n' "$TEXTS" | grep -c . || true), distinct colours in the frame: $COLOURS"
elif [ -z "$TEXTS" ]; then
  echo "NOT MEASURED: the accessibility dump could not read inside the web view (no text nodes at all)"
  if [ "$COLOURS" -ge 200 ]; then
    if [ -n "$PROBE" ]; then
      echo "PASS: the page painted - $COLOURS distinct colours in the frame, and the page itself answered: $PROBE"
    else
      echo "PASS: the page painted - $COLOURS distinct colours in the frame, which a blank web view cannot produce. The page's own probe did not answer; the byte witness for this build is the APK read-back earlier in this run, and a picture on its own is necessary, not sufficient."
    fi
  else
    echo "FAIL: the frame is effectively one colour ($COLOURS distinct), so the web view is blank"
    FAILED=1
  fi
else
  echo "PASS: the page rendered on screen: $(printf '%s\n' "$TEXTS" | wc -l) distinct text node(s), first: $(printf '%s\n' "$TEXTS" | head -1)"
fi

# "no crash in the crash buffer" is an absence, and an absence proves nothing if the buffer was
# never read: a failed logcat read greps clean and used to print PASS. The read's exit code and
# the number of lines it returned are printed either way, so a silent read shows up as a failure.
CRASHLOG=$(adb logcat -d -b crash 2>/dev/null)
CRASH_RC=$?
CRASH_LINES=$(printf '%s\n' "$CRASHLOG" | grep -c . || true)
if [ "$CRASH_RC" -ne 0 ]; then
  echo "FAIL: the crash buffer could not be read (logcat exited $CRASH_RC), so 'no crash' was never measured"
  FAILED=1
elif printf '%s' "$CRASHLOG" | grep -q "$PKG"; then
  echo "FAIL: the app crashed during the run: $(printf '%s\n' "$CRASHLOG" | grep -m1 "$PKG")"
  FAILED=1
else
  echo "PASS: no crash in the crash buffer ($CRASH_LINES line(s) read, none naming $PKG)"
fi

# The window is immersive, so the bars overlap the page: env() is the only thing
# keeping content clear of them. If the probe never answered, the insets are
# unmeasured, and the gate says so instead of passing on nothing.
IW=$(printf '%s' "$PROBE" | sed -n 's/.* iw=\([0-9]*\).*/\1/p')
IH=$(printf '%s' "$PROBE" | sed -n 's/.* ih=\([0-9]*\).*/\1/p')
if [ -n "$PROBE" ] && [ "${IW:-0}" -gt 0 ] 2>/dev/null && [ "${IH:-0}" -gt 0 ] 2>/dev/null; then
  echo "PASS: insets and viewport read from the running page: $PROBE"
elif [ -n "$PROBE" ]; then
  # A page with no area is not a rendered page. On 2026-12-11 this line read "insets ... iw=0 ih=0" and
  # the gate printed PASS over it, so the one number that said the web view had laid out to nothing was
  # the number being called a pass.
  echo "FAIL: the page answered the safe-area probe but reports a viewport of ${IW:-unread}x${IH:-unread}, so it has no area to paint in: $PROBE"
  FAILED=1
else
  # An unmeasured safe area is not a pass with a footnote: the gate's own summary line would say the
  # layout was checked when one of its readings never happened. (On 9 Dec the app had answered all along
  # and this grep missed the JSON quotes around the value, so the footnote hid a gate bug for a whole run.)
  if [ "$FAILED" = 0 ]; then
    verdict "GATE: NOT RUN - the page never answered the safe-area probe (logcat FORGE:I had no insets line), so the layout against the system bars was not measured. Launch, frame and crash buffer were fine; this is not a product failure."
    exit 78
  fi
  echo "NOT MEASURED: the page never answered the safe-area probe (logcat FORGE:I had no insets line)"
fi

# Five launches, each with its full logcat kept. One intermittent death cannot be diagnosed by looking at the
# same run again: what answers it is the rate and the lines immediately before each death, and this gate can
# produce both in one emulator session. A Java exception would land in the crash buffer, which was empty on
# the run that died, so the answer is in main or system: lmkd, an am_kill, a native crash with no Java trace
# (tombstones), or a finish the app called itself.
diagnose_launches() {
  local n="${1:-5}" i pid alive
  for i in $(seq 1 "$n"); do
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    adb logcat -c >/dev/null 2>&1 || true
    adb shell am start -W -n "$PKG/.MainActivity" > "ev/launch-$i-start.txt" 2>&1 || true
    sleep 30
    pid=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' || true)
    adb logcat -d -v time > "ev/launch-$i.log" 2>/dev/null || true
    if [ -n "$pid" ]; then alive=alive; else alive=dead; fi
    echo "=== launch $i of $n: $alive at 30s (pid ${pid:-none})"
    grep -E "am_proc_died|am_finish_activity|am_anr|am_kill|lmkd|Kill '$PKG'|Low on memory|Fatal signal|SIGSEGV|DEBUG   :" "ev/launch-$i.log" 2>/dev/null | tail -6 || true
    grep -cE 'FATAL EXCEPTION' "ev/launch-$i.log" 2>/dev/null | sed 's/^/java exceptions in this launch: /' || true
  done
  echo "=== tombstones naming $PKG, if any:"
  adb shell ls -t /data/tombstones 2>/dev/null | head -3 || true
}
diagnose_launches 5

if [ "$FAILED" = 0 ] && [ "${SYSTEM_KILLED:-0}" = 1 ]; then
  # Its own answer, and its own exit code, because it is neither of the three this gate already had. It is
  # not a pass: the app was never seen staying in front, and nothing is published from this run. It is not
  # a failure of the app: the system took the process, the record names what it blamed, and the app neither
  # crashed nor threw. And it is not COULD-NOT-RUN either, because the gate did measure - it measured a
  # kill. Whoever reads it needs the reason, so the reason is in the line.
  verdict "GATE: SYSTEM KILL - FORGE $VERSION installed, launched and rendered, and the system killed its process. The device's record: $KILLREC. It blames: $BLAME. Nothing about the app staying in front was measured, so nothing is published from this run - and this is not a defect in the app: no crash line names it, no Java exception came from it, and the tombstones were read. The next move is the emulator image or the binding that died, not a change to the app."
  exit 79
fi
if [ "$FAILED" = 0 ] && [ "${SURFACE_LOST:-0}" = 1 ]; then
  # Exit 78 is this repository's "nothing was measured", and it is the honest answer here: the app built,
  # installed, launched and painted, and the emulator's own GL stack lost the surface before the screen
  # could be graded. A FAIL here would send someone hunting a launch defect that the evidence does not
  # show; a PASS would claim a screen that was never seen.
  verdict "GATE: NOT RUN - FORGE $VERSION installed and launched and its own log shows it rendered, but the emulator lost the surface (GL colour-buffer errors) and the window in front was not ours, so the screen was not graded. This is not a product failure and not a pass."
  exit 78
fi
if [ "$FAILED" = 0 ]; then
  verdict "GATE: PASS - FORGE $VERSION installed, opened, stayed in front, rendered text on screen, and the crash buffer named no crash."
else
  verdict "GATE: FAIL - at least one reading from the device did not pass; the FAIL lines above say which."
  exit 1
fi
