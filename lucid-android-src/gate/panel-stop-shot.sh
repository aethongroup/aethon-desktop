#!/usr/bin/env bash
# Not a gate. One photograph of the control panel while a task is genuinely running, and one number
# the gate has never measured: how long a task takes to reach its own "task ended" line.
#
# Why the photograph: the panel sends itself to the back the moment a task starts (a panel in front
# makes the service blind, and it would cover the app it is working on at 360 wide), so no gate
# screenshot has ever caught the panel in its running state. Run 48210208144 then judged "the panel
# offered no Stop control" while its own dumps were of com.android.settings - the gate opens the
# panel, taps Start, and then reads whatever the Start tap left on screen, which is Settings. The
# fix for that is the gate's ordering, not the app's layout; this script does the read in the order
# the gate should: tap Start, then bring the panel forward, then read and photograph it.
#
# Why the timing: that same run reported a task that never logged "task ended" and read wifi_on 0,
# and that was called a hang. The gate judged 23 seconds after the tap and then stopped watching, so
# nothing had waited. This waits, and prints the elapsed seconds and the app's own last line, so
# "hangs" becomes a number instead of an impression.
#
# It publishes nothing and exits 0 whatever it found. The evidence is the point.
set -u
PKG=com.aethon.lucid
SVC="$PKG/com.aethon.lucid.control.LucidControlService"
PANEL="$PKG/.MainActivity"
APK="${APK:?set APK to the apk path}"
OUT="${OUT:-/tmp/lucid-stop-shot}"
ADB="${ADB:-adb}"
WAIT_END="${WAIT_END:-60}"
mkdir -p "$OUT"
a() { timeout "${ADB_TIMEOUT:-120}" "$ADB" "$@"; }
note() { echo "  $*"; }
shot() { a exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; note "shot $1.png ($(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0) bytes)"; }
dump() { a shell uiautomator dump /sdcard/d.xml >/dev/null 2>&1; a shell cat /sdcard/d.xml > "$OUT/$1.xml" 2>/dev/null; }
# The dump is one long line, and stripping tags with sed returned an empty string on it - which made
# this script report "the panel offered Stop: no" about a panel whose dump carried the button. Read it
# with a parser, so a verdict about the app is never produced by a broken reader.
text() { python3 - "$OUT/$1.xml" <<'PYEOF'
import sys, xml.etree.ElementTree as ET
try:
    t = ET.parse(sys.argv[1])
except Exception:
    print(""); raise SystemExit
print(" | ".join((n.get('text') or '').strip() for n in t.iter('node') if (n.get('text') or '').strip()))
PYEOF
}
pkgs() { grep -o 'package="[^"]*"' "$OUT/$1.xml" 2>/dev/null | sort -u | tr '\n' ' '; }
front() { a shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r'; }
ended_count() { a logcat -d 2>/dev/null | grep -c 'LUCID-Control: task ended' || true; }
step_count() { a logcat -d 2>/dev/null | grep -c 'LUCID-Control: step 1/4' || true; }
# A patient harness. Run 48235696340's ANR trace has MainActivity's main thread in
# ViewRootImpl.performDraw, waiting on HardwareRenderer.setStopped, waiting on a future from the render
# thread - a surface being torn down while the WebView was still booting, with no LUCID frame anywhere in
# the stack. The input that provokes it is this script: open_panel plus up to ten am start retries inside
# panel_front, all while the app was starting. Ten launches in five seconds is not something a person
# does, and a test that provokes the failure it is measuring is measuring itself. One launch, then poll
# the window manager and launch nothing until patience has run out.
LAUNCHES=0
wait_panel() { # polls mCurrentFocus for the panel activity; never launches. $1 = polls of 0.5s
  local n=${1:-20} i=0
  while [ "$i" -lt "$n" ]; do
    if front | grep -q 'ControlPanelActivity'; then PANEL_WAITED=$((i*5/10)); return 0; fi
    sleep 0.5; i=$((i+1))
  done
  return 1
}
open_panel() {
  a shell am start -W -n "$PANEL" --ez aethon_control_panel true >/dev/null 2>&1
  LAUNCHES=$((LAUNCHES+1))
  if wait_panel 24; then note "the panel is up after ${PANEL_WAITED}s"; else note "the panel was not up within 12s of one launch"; fi
}
# The 1.9.85 run kept the app's log, and it shows the bring-forward produced no ActivityTaskManager
# START for the panel at all: the app's own Settings launch raced it and won, so the dump was of
# Settings and the verdict called it the panel. Ask until the window manager agrees, bounded, and say
# so when it never does.
panel_front() { # one bring-forward at most, then patience; the front window must be the panel activity
  if wait_panel 4; then note "the panel was already in front"; return 0; fi
  # The 1.9.86 run made ten of these during a live task and ActivityTaskManager logged no START at all,
  # while the same command after the task produced one, so the answer is kept rather than discarded.
  _out=$(a shell am start -n "$PANEL" --ez aethon_control_panel true 2>&1 | tr -d '\r' | tr '\n' ' ')
  LAUNCHES=$((LAUNCHES+1))
  note "one bring-forward: $_out"
  wait_panel 20
}

# am start is the shell's route, not his. The question that matters is whether a person can get the panel
# back while a task runs, because if the OS refuses that too, Stop does not exist at the moment it is
# needed. One launcher launch, once per run, and the window manager is asked afterwards who is in front.
launcher_route() {
  LAUNCHES=$((LAUNCHES+1))
  _lm=$(a shell monkey -p com.aethon.lucid -c android.intent.category.LAUNCHER 1 2>&1 | tr -d '\r' | tr '\n' ' ')
  note "launcher route: $_lm"
  sleep 1
  note "after the launcher route: $(front)"
}

# The panel is native, so its language comes from the app's own choice or the phone's locale. LOCALE
# sets the phone's locale and restarts the framework so Java sees it, and UI_LANG writes the app's
# stored choice the way the web layer's bridge would - that is "he set LUCID to Arabic on an English
# phone", which the phone's locale cannot produce on its own.
set_locale() {
  [ -n "${LOCALE:-}" ] || return 0
  a root >/dev/null 2>&1
  sleep 2
  a shell "setprop persist.sys.locale $LOCALE" >/dev/null 2>&1
  note "locale asked for: $LOCALE"
  a shell stop >/dev/null 2>&1
  a shell start >/dev/null 2>&1
  for i in $(seq 1 40); do
    [ "$(a shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
    sleep 3
  done
  note "phone locale in force: $(a shell getprop persist.sys.locale 2>/dev/null | tr -d '\r')"
}

write_ui_lang() {
  [ -n "${UI_LANG:-}" ] || return 0
  # root first: without it the shell cannot stat the app's data directory, the uid comes back empty,
  # and the write is skipped while the run still reports a pass (run 48232408652).
  a root >/dev/null 2>&1
  sleep 2
  uid=$(a shell stat -c %u "/data/data/$PKG" 2>/dev/null | tr -d '\r')
  case "$uid" in ''|*[!0-9]*) note "the app's uid was unreadable, so the stored language was not written"; return 0;; esac
  printf "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n    <string name=\"ui_lang\">%s</string>\n</map>\n" "$UI_LANG" > /tmp/lucid_control.xml
  a push /tmp/lucid_control.xml /data/local/tmp/lucid_control.xml >/dev/null 2>&1
  a shell "mkdir -p /data/data/$PKG/shared_prefs" >/dev/null 2>&1
  a shell "cp /data/local/tmp/lucid_control.xml /data/data/$PKG/shared_prefs/lucid_control.xml" >/dev/null 2>&1
  a shell "chown $uid:$uid /data/data/$PKG/shared_prefs/lucid_control.xml" >/dev/null 2>&1
  a shell "chmod 660 /data/data/$PKG/shared_prefs/lucid_control.xml" >/dev/null 2>&1
  note "stored interface language: $(a shell cat /data/data/$PKG/shared_prefs/lucid_control.xml 2>/dev/null | tr -d '\r\n' | sed 's/.*ui_lang.>//;s/<.*//')"
}

note "installing $(basename "$APK")"
a install -r -g "$APK" >/dev/null 2>&1 || { echo "FAIL: the APK did not install"; exit 1; }
a shell settings put secure enabled_accessibility_services "$SVC" >/dev/null 2>&1
a shell settings put secure accessibility_enabled 1 >/dev/null 2>&1
a shell appops set "$PKG" android:access_restricted_settings allow >/dev/null 2>&1
sleep 3
note "image: $(a shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r') / $(a shell getprop ro.build.fingerprint 2>/dev/null | tr -d '\r' | cut -c1-70)"

set_locale
write_ui_lang

# The user runs this on a phone, and the panel has only ever been photographed on the emulator's own
# width (about 412dp). WIDTH_DP sets the screen to that many dp wide before the panel is opened, so a
# frame can say which width it shows instead of implying it covers every phone. 1080px at 480dpi is
# 360dp, which is the width the step list has to survive.
if [ -n "${WIDTH_DP:-}" ]; then
  a shell wm size "$((WIDTH_DP*3))x$((WIDTH_DP*3*16/9))" >/dev/null 2>&1
  a shell wm density 480 >/dev/null 2>&1
  sleep 3
fi

screen_dp() { # "WxHdp", read from the device rather than from the number asked for
  local px dn
  # tail -1, because an override prints a second line ("Physical density: 420" then "Override density:
  # 480"). Reading the whole output made this say "unreadable" on the run that was in fact 360dp wide,
  # and the dp arithmetic downstream silently used the physical density instead of the one in force.
  px=$(a shell wm size 2>/dev/null | tr -d '\r' | sed 's/.*: //' | tail -1 | cut -dx -f1)
  dn=$(a shell wm density 2>/dev/null | tr -d '\r' | sed 's/.*: //' | tail -1)
  case "$px" in ''|*[!0-9]*) echo "unreadable"; return;; esac
  case "$dn" in ''|*[!0-9]*) echo "unreadable"; return;; esac
  echo "$((px*160/dn))dp wide ($(a shell wm size 2>/dev/null | tr -d '\r' | sed 's/.*: //' | tr '\n' ' ') at $(a shell wm density 2>/dev/null | tr -d '\r' | sed 's/.*: //' | tr '\n' ' ')dpi)"
}
note "screen: $(screen_dp)"

# One label per language. The panel now speaks the app's choice, so a run in Arabic has a button that
# says ابدأ المهمة and a Stop that says إيقاف; asking only for the English words made the Arabic run
# report "steps started: 0" and look like a broken panel rather than a harness that could not find the
# button it was told to press.
tap_label() { # dumpname label [label...]
  local name="$1" xy i lbl; shift
  for i in 0 1 2 3 4; do
    dump "$name"
    for lbl in "$@"; do
      xy=$(python3 lucid-android-src/gate/panel-tap.py "$OUT/$name.xml" "$lbl" 2>/dev/null)
      if [ -n "${xy:-}" ]; then a shell input tap $xy; note "tapped '$lbl' at $xy (scroll $i)"; return 0; fi
    done
    a shell input swipe 540 1500 540 700 250 >/dev/null 2>&1
    sleep 1
  done
  note "none of '$*' was ever on screen"
  return 1
}

# Tap a button using the coordinates in a dump already on disk. tap_label dumps again before tapping,
# and run 48235708453 shows what that costs: the panel was up in running-early-2.xml with "إيقاف" on
# it, and the re-dump found LUCID's chat screen instead, so Stop was never pressed and the verdict said
# "Stop was pressed: no" about a panel that had the button. The panel is only in front for a second;
# read it and press it from the same frame.
tap_in() { # dumpname label [label...]
  local name="$1"; shift
  local xy
  xy=$(python3 - "$OUT/$name.xml" "$@" <<'PYEOF'
import sys, re, xml.etree.ElementTree as ET
try: t = ET.parse(sys.argv[1])
except Exception: raise SystemExit
labels = [l for l in sys.argv[2:]]
for n in t.iter('node'):
    if (n.get('text') or '').strip() in labels:
        m = re.match(r'\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', n.get('bounds') or '')
        if m:
            x1, y1, x2, y2 = map(int, m.groups())
            print((x1+x2)//2, (y1+y2)//2); raise SystemExit
PYEOF
)
  if [ -z "${xy:-}" ]; then note "no '$*' in $name.xml"; return 1; fi
  note "tapping '$1' at $xy (read from $name.xml)"
  a shell input tap $xy
}

RUNNING_STATE=no; STOP_OFFERED=unknown; PRESSED=no; ELAPSED=unknown; LASTLINE=unknown; PANEL_FRONT=unknown; BOTTOM_EDGE=; PANEL_ARABIC=

for n in 1 2 3; do
  a logcat -c >/dev/null 2>&1
  a shell svc wifi disable >/dev/null 2>&1
  sleep 3
  open_panel
  dump "before-$n"
  note "before: $(front)"
  tap_label "before-$n" "Start the task" "ابدأ المهمة" || continue
  STARTED_AT=$(date +%s)
  # The Start tap sent the panel to the back, so bring it forward before reading it. This is the step
  # run 48210208144 does not do: it reads the screen the tap left behind, which is Settings.
  # No settle here: on this image the accessibility service unbinds within about five seconds of the
  # tap and the task ends, so the panel is only readable in flight for a couple of seconds. Bring it
  # forward and read at once.
  # Read the panel at the first moment it is up, not after the task has ended: the panel is only
  # readable for a few seconds and the task finishes in under thirty, so a read that waits for the
  # task to settle always misses the running state. One bring-forward, then straight to the dump.
  # No bring-forward before the early read. Run 48237264171 is why: wait_panel did not find the panel,
  # so panel_front launched MainActivity at 05:40:05.770, which put ControlPanelActivity over Settings at
  # 05:40:05.885 - and the engine found the switch at 05:40:06.216 and reported "would not take a press"
  # 13ms later, because the panel the harness wanted was now covering the screen the task was working on.
  # The panel is in front in the second after the tap by itself; read it there, and never bring it forward
  # while a task is running. Covering the app under test is the one thing this harness must not do.
  # Screencap first, dump second, and only one dump: a uiautomator dump attaches its own accessibility
  # client and the system then unbinds every other service on the connection - LUCID's included, for
  # about a second, four to six times per attempt. That is the harness taking the engine's eyes out and
  # then reporting it could not see. screencap touches no accessibility at all, so the picture costs the
  # app nothing; the one dump is for the panel's text.
  shot "panel-running-early-$n"
  note "early read: $(front)"
  dump "running-early-$n"
  launcher_route
  # No second dump mid-task: the picture is enough, and another dump is another second without a service.
  shot "panel-running-$n"
  FRONT_LINE=$(front)
  note "running: $FRONT_LINE"
  note "packages in the early dump: $(pkgs "running-early-$n")"
  # The 1.9.84 photograph is why this exists. That run said the panel had been read while a task was
  # running, and the dump was the Settings screen, because the task had re-opened Settings over the
  # panel. A verdict about the panel has to prove the panel was the front-most window, not assume it.
  # LUCID's package is not the panel: run 48235708453 passed this check while the front window was
  # MainActivity, LUCID's chat screen, because both carry com.aethon.lucid. Ask for the activity.
  if echo "$FRONT_LINE" | grep -q 'ControlPanelActivity'; then
    PANEL_FRONT=yes
  else
    PANEL_FRONT=no; note "the front-most window was not LUCID's panel: $FRONT_LINE"
  fi
  if [ "$(ended_count)" -gt 0 ]; then
    note "the app's log already has 'task ended' - the task finished before the panel could be read (attempt $n)"
    continue
  fi
  RUNNING_STATE=yes
  # Which dump to judge: the early one (1s after the tap) is where the panel was caught, and by the
  # later one Settings has usually taken the screen back. Run 48234995914 reported "Stop: no" while
  # running-early-3 held "إيقاف" - the reader was an English-only grep of the wrong dump, so a panel
  # that offered Stop was called a panel that did not. Read the first dump whose package list is
  # LUCID's, and accept the button in either language.
  PANEL_DUMP=""
  for cand in "running-early-$n" "running-$n"; do
    if pkgs "$cand" | grep -q 'com.aethon.lucid'; then PANEL_DUMP="$cand"; break; fi
  done
  if [ -z "$PANEL_DUMP" ]; then
    STOP_OFFERED=no; note "neither early nor late dump was LUCID's panel, so Stop was not judged"
  elif text "$PANEL_DUMP" | grep -qE 'Stop|إيقاف'; then
    STOP_OFFERED=yes; note "the panel offers Stop while the task runs (read from $PANEL_DUMP)"
    if tap_in "$PANEL_DUMP" "Stop" "إيقاف"; then
      PRESSED=yes; note "pressed Stop from the panel"
      dump "stop-tap"; shot "panel-stop-tap"
    fi
  else
    STOP_OFFERED=no; note "the panel does not offer Stop while the task runs (read from $PANEL_DUMP)"
  fi
  break
done

# The number nobody has: how long from the Start tap to the app's own "task ended", or that it never
# came inside the window. Read from the app's log, not from a guess about how long a task should take.
if [ "${STARTED_AT:-}" != "" ]; then
  END_AT=""
  for i in $(seq 1 "$WAIT_END"); do
    if [ "$(ended_count)" -gt 0 ]; then END_AT=$(date +%s); break; fi
    sleep 1
  done
  if [ -n "$END_AT" ]; then
    ELAPSED=$(( END_AT - STARTED_AT ))
    LASTLINE=$(a logcat -d 2>/dev/null | grep 'LUCID-Control: task ended' | tail -1 | sed 's/.*LUCID-Control: //' | cut -c1-140)
    note "task ended ${ELAPSED}s after the Start tap: $LASTLINE"
  else
    ELAPSED="never within ${WAIT_END}s"
    note "no 'task ended' within ${WAIT_END}s of the Start tap - that is the definition of a task that hangs"
    a logcat -d 2>/dev/null | grep 'LUCID-Control' | tail -8 | cut -c1-160 | tee "$OUT/last-log.txt"
  fi
  sleep 2
  open_panel
  dump stopped; shot panel-stopped
  # The 1.9.86 frame showed the closing paragraph reaching the bottom edge with a line cut mid-height.
  # That is either the scroll position or the bottom inset not taking effect, and one frame cannot tell
  # them apart. Scroll to the end and record whether the last sentence is fully readable and how low the
  # lowest text sits against the display height.
  for _s in 1 2 3 4; do a shell input swipe 540 1500 540 400 250 >/dev/null 2>&1; sleep 1; done
  dump panel-bottom; shot panel-bottom
  note "display: $(a shell wm size 2>/dev/null | tr -d '\r')"
  if text panel-bottom | grep -q 'you turn it back on in Settings'; then
    note "the closing sentence is fully readable after scrolling: yes"
  else
    note "the closing sentence is still not readable after scrolling: no"
  fi
  # Measure the nodes that carry text, not every node. The first version of this took the largest
  # bottom of any node in the dump and printed 1920 - the display height - because the ScrollView
  # itself has no text and fills the screen. That number describes a container, and read as a verdict
  # it would have said the last line touches the bottom edge no matter where the last line was.
  BOTTOM_EDGE=$(python3 - "$OUT/panel-bottom.xml" \
      "$(a shell wm size 2>/dev/null | tr -d '\r' | sed 's/.*: //')" \
      "$(a shell wm density 2>/dev/null | tr -d '\r' | sed 's/.*: //')" <<'PYEOF'
import sys, re, xml.etree.ElementTree as ET
try:
    t = ET.parse(sys.argv[1])
except Exception as e:
    print("the dump could not be parsed, so the bottom edge is unmeasured (%s)" % e); raise SystemExit
def num(s):
    # The last number, not the first: a density override adds a second line, and the first number is
    # the physical density the override replaced.
    m = re.findall(r"(\d+)", s or "")
    return int(m[-1]) if m else 0
disp = num((sys.argv[2] or "").split("x")[-1])
dens = num(sys.argv[3]) or 160
best = None
for n in t.iter("node"):
    txt = (n.get("text") or "").strip()
    m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds") or "")
    if not txt or not m: continue
    bottom = int(m.group(4))
    if best is None or bottom > best[0]: best = (bottom, txt)
if best is None:
    print("no node in the dump carried text, so the bottom edge is unmeasured")
elif disp:
    print("lowest text bottom %d of %d px, leaving %d px (%.0f dp) of screen below it: %r"
          % (best[0], disp, disp - best[0], (disp - best[0]) * 160.0 / dens, best[1][:60]))
else:
    print("lowest text bottom %d px, display height unreadable: %r" % (best[0], best[1][:60]))
PYEOF
)
  note "bottom edge: $BOTTOM_EDGE"
  if [ -n "${LOCALE:-}${UI_LANG:-}" ]; then
    # Not "any Arabic in the dump": the setup block has carried two Arabic instruction lines since
    # 1.9.83, so an English panel already had more than twenty Arabic characters in it and a looser
    # check called that Arabic. These are the words that only the store can produce.
    PANEL_ARABIC=$(python3 - "$OUT/panel-bottom.xml" <<'PYEOF'
import sys, re, xml.etree.ElementTree as ET
try: t = ET.parse(sys.argv[1])
except Exception: print("unmeasured: the dump could not be parsed"); raise SystemExit
txt = " ".join((n.get("text") or "") for n in t.iter("node"))
need = ["التحكم بالهاتف", "ابدأ المهمة", "إيقاف"]
have = [w for w in need if w in txt]
if len(have) == len(need): print("yes: title, start button and Stop are all in Arabic")
else: print("no: %d of %d Arabic panel words found (%s); English panel words: %s"
            % (len(have), len(need), ", ".join(have) or "none",
               ", ".join(w for w in ("Phone control", "Start the task", "Stop") if w in txt) or "none"))
PYEOF
)
    note "the panel is speaking Arabic: $PANEL_ARABIC"
  fi
  note "after: the panel says $(text stopped | tr -s ' ' | cut -c1-200)"
fi

# An ANR is a verdict about the app that no frame can explain on its own, so name it: which process,
# when, and the trace if the image will give it up. Run 48234415544 ended with a Wait dialog on screen
# and nothing in the kept log said which process had stopped answering.
a root >/dev/null 2>&1
# The whole buffer on every run, not only on an ANR: LUCID's own lines say that the service unbound,
# never why. The reason is in the system's lines around that second, and a run that keeps only
# LUCID-Control lines can only describe the churn, not name it.
a logcat -d > "$OUT/full-logcat.txt" 2>/dev/null || true
note "full logcat kept: $(wc -l < "$OUT/full-logcat.txt" 2>/dev/null || echo 0) line(s) in full-logcat.txt"
python3 - "$OUT/full-logcat.txt" > "$OUT/unbind-context.txt" 2>/dev/null <<'PYEOF' || true
import sys, re
try:
    lines = open(sys.argv[1], errors='replace').read().splitlines()
except Exception:
    raise SystemExit
out = []
for i, ln in enumerate(lines):
    if 'LUCID-Control: service unbound' in ln or 'LUCID-Control: service connected' in ln:
        out.append('== ' + ln.strip()[:150])
        for prev in lines[max(0, i-6):i]:
            if 'LUCID-Control' in prev:
                continue
            out.append('   ' + prev.strip()[:170])
print('\n'.join(out))
PYEOF
note "unbind context: $(grep -c . "$OUT/unbind-context.txt" 2>/dev/null || echo 0) line(s) in unbind-context.txt"
ANR=$(a logcat -d 2>/dev/null | grep -E "ANR in |am_anr" | tail -3 | tr '\r\n' '  ')
note "ANR: ${ANR:-none in the log}"
# The service dropping and coming back is the other half of the same story: when the binding goes,
# the engine has nothing to read the screen with, and a step that could not find its target fails.
# Counted from the whole buffer, which is written above this line. The first version read
# full-control.log, which is written further down, so it reported 0 unbinds on a run that had several:
# a number that is zero because the reader is broken, again.
UNBOUND=$(grep -c 'LUCID-Control: service unbound' "$OUT/full-logcat.txt" 2>/dev/null || echo 0)
note "accessibility service unbound/reconnected $UNBOUND time(s) in this run"
if [ -n "${ANR:-}" ]; then
  # The blocked thread and its stack live in the frames nobody kept before 2e639237, which is why the
  # 1.9.90 ANR could only be called "an ANR" and not named.
  a logcat -d -b events 2>/dev/null | grep -E 'am_anr' | tail -5 > "$OUT/anr-events.txt" 2>/dev/null || true
  TR=$(a shell "ls -t /data/anr/ 2>/dev/null | head -1" | tr -d '\r')
  note "the newest ANR trace on the device: ${TR:-none readable}"
  if [ -n "${TR:-}" ]; then
    a shell "cat /data/anr/$TR" 2>/dev/null > "$OUT/anr-trace.txt"
    note "ANR trace kept whole: $(wc -l < "$OUT/anr-trace.txt" 2>/dev/null || echo 0) line(s) in anr-trace.txt"
    python3 - "$OUT/anr-trace.txt" > "$OUT/anr.txt" <<'PYEOF'
import re, sys
lines = open(sys.argv[1], errors='replace').read().splitlines()
out = []
for ln in lines:
    if ln.startswith('Cmd line:') or ln.startswith('Subject:') or ln.startswith('----- pid'):
        out.append(ln)
# The thread header lines: "main" prio=5 tid=1 Blocked
hdr = re.compile(r'^"(?P<name>[^"]+)" (?:daemon )?prio=\d+ tid=\d+ (?P<state>.+)$')
blocks, cur = [], None
for ln in lines:
    m = hdr.match(ln)
    if m:
        cur = [ln]; blocks.append(cur); continue
    if cur is not None:
        if ln.strip() == '' or ln.startswith('-----'):
            cur = None
        else:
            cur.append(ln)
named = []
for b in blocks:
    m = hdr.match(b[0])
    name, state = m.group('name'), m.group('state')
    # main always; any other thread that is blocked or waiting on a monitor it cannot get
    if name == 'main' or 'Blocked' in state or 'waiting to lock' in b[0] or any('waiting to lock' in x or 'held by' in x for x in b):
        named.append(b)
if not named:
    out.append('no main or blocked thread found in the trace')
# Threads first. The pid list runs to dozens of Cmd lines on a full device dump, and the harness only
# prints the first forty lines into the run log, so the stacks landed below the cut and run 48235696340
# read as "the summarizer printed no stacks" when it had printed twenty-two of them.
print('\n'.join(out[:2] + [''] + [l for b in named for l in ([''] + b[:60])] + [''] + out[2:4]))
PYEOF
    note "ANR thread report: $(grep -c . "$OUT/anr.txt" 2>/dev/null || echo 0) line(s) in anr.txt"
    head -40 "$OUT/anr.txt" | cut -c1-180
  fi
fi

# The app's own lines, kept with the frames. Without them a verdict about the panel cannot say which
# code path ran: 1.9.84 and 1.9.85 both produced a Settings dump and the log is what tells them apart.
a logcat -d 2>/dev/null | grep -E 'LUCID-Control|ActivityTaskManager.*aethon.lucid' > "$OUT/full-control.log" || true
note "the app's log: $(wc -l < "$OUT/full-control.log" 2>/dev/null || echo 0) line(s) in full-control.log"

{
  echo "SHOT: panel read while a task was running: $RUNNING_STATE"
  echo "SHOT: the panel was the front-most window mid-task: $PANEL_FRONT"
  echo "SHOT: the panel offered Stop in that state: $STOP_OFFERED"
  echo "SHOT: Stop was pressed from the panel: $PRESSED"
  echo "SHOT: seconds from the Start tap to the app's own 'task ended': $ELAPSED"
  echo "SHOT: the app's own last line: $LASTLINE"
  echo "SHOT: wifi_on at the end: $(a shell settings get global wifi_on 2>/dev/null | tr -d '\r')"
  echo "SHOT: steps started in this run: $(step_count)"
  echo "SHOT: screen $(screen_dp)"
  echo "SHOT: bottom edge: ${BOTTOM_EDGE:-unmeasured}"
  echo "SHOT: the panel is speaking Arabic: ${PANEL_ARABIC:-not asked}"
  echo "SHOT: ANR: ${ANR:-none in the log}"
  echo "SHOT: accessibility service unbind count: ${UNBOUND:-0}"
  echo "SHOT: activity launches by the harness: ${LAUNCHES:-0}"
  echo "SHOT: image $(a shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r') / $(a shell getprop ro.build.fingerprint 2>/dev/null | tr -d '\r' | cut -c1-90)"
  echo "SHOT: apk sha256 ${APK_SHA256:-not given}"
} | tee "$OUT/shot-verdict.txt"
exit 0
