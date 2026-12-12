#!/usr/bin/env bash
# lang-shots.sh - the REDLINE title bar in English and in Arabic, from the app's own language control.
#
# Why this exists: REDLINE's UI is the same web surface the desktop app draws, and its language select is
# filled from window.odLangs(), which is only there when the app's own bridge is. A bare browser render
# leaves it empty, so the app in a real WebView is the only place the control works - and a lane that
# needs the title bar measured in both languages cannot get it any other way.
#
# What it does, in this order: installs the APK, launches the app, photographs the title bar in whatever
# language it starts in (English on this image), taps the app's own select, chooses العربية in the native
# popup that a WebView <select> opens, waits for the page to reload, and photographs the title bar again.
# Nothing is injected and nothing is changed in the app: both frames are the app drawing its own UI.
#
#   bash redline-android-gate/lang-shots.sh [APK path]
#
# The viewport is read from the dump as the app's own node bounds, not assumed from the panel: the app
# draws inside that rectangle and a number quoted from the screen size instead would be a different
# rectangle. If the language control cannot be found at 360x640 - a desktop-shaped UI on a small phone -
# the panel is widened to 1280x800 and the run says which size its frames came from.
set -uo pipefail
# Where the script stopped, if it stops without saying why: run 49027207646 died 3.6 s after tapping the
# language chip with no message at all, so the next reader gets the line number and the status.
# LINENO inside an EXIT trap is the trap's own line, which is why the first version of this printed
# "line 1". BASH_COMMAND names the command that was running, which is the fact worth having.
trap 'rc=$?; [ "$rc" -eq 0 ] || echo "=== lang-shots stopped with status $rc; last command: ${BASH_COMMAND:-unknown}"' EXIT
# LANG_SHOTS_TRACE=1 turns on the shell trace, so a run that dies with no message names the command it
# died on. Off by default: the frames are the evidence, and a trace of every adb call buries them.
[ "${LANG_SHOTS_TRACE:-0}" = "1" ] && set -x

APK=${1:-android/app/build/outputs/apk/debug/app-debug.apk}
OUT=${OUT:-ev}
PKG=group.aethon.overdrive
ACT=$PKG/.MainActivity
mkdir -p "$OUT"

say() { printf '%s\n' "$*"; }
shot() { # $1 = label
  adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null
  local s
  s=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0)
  if [ "${s:-0}" -lt 1000 ]; then say "NOT MEASURED: the frame $1 came back $s bytes, so there is no picture of that screen"; return 1; fi
  say "frame $1: $s bytes"
}
dump() { # $1 = label
  # A dump that hangs is a screen the harness cannot read: uiautomator waits for an idle state, and a
  # window that keeps drawing never gives it one. Bounded here so the run says "no dump" instead of
  # dying with nothing in the log.
  timeout 25 adb shell uiautomator dump /sdcard/ui-lang.xml >/dev/null 2>&1 || true
  timeout 15 adb pull /sdcard/ui-lang.xml "$OUT/ui-$1.xml" >/dev/null 2>&1 || true
  [ -s "$OUT/ui-$1.xml" ]
}
app_in_front() {
  local f
  f=$(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
  case "$f" in
    *group.aethon.overdrive*) return 0 ;;
  esac
  say "NOT MEASURED: the app is not the window in front ($f), so nothing here is a picture of it"
  return 1
}
tap_text() { # $1 = dump, $2 = exact text -> taps its centre; says why when it cannot
  local c
  c=$(python3 - "$1" "$2" <<'PY'
import re, sys
xml, want = sys.argv[1], sys.argv[2]
try:
    s = open(xml, encoding='utf-8', errors='replace').read()
except OSError:
    print('nodump 0'); sys.exit(0)
want = want.strip().lower()
for m in re.finditer(r'<node\b[^>]*>', s):
    n = m.group(0)
    t = re.search(r'text="([^"]*)"', n)
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
    if t and b and t.group(1).strip().lower() == want:
        print((int(b.group(1))+int(b.group(3)))//2, (int(b.group(2))+int(b.group(4)))//2); sys.exit(0)
print('notfound', len(re.findall(r'<node\b', s)))
PY
)
  # The wanted text is kept before set -- overwrites the positional parameters. The first version read
  # "$2" and "$3" after that, so it printed the node count as if it were the label and then died on an
  # unbound "$3" under set -u - which is why two runs stopped with no message at exactly this line.
  local want="$2"
  set -- $c
  if [ "${1:-}" = "notfound" ]; then say "  no node on this screen reads \"$want\" (${2:-0} node(s) searched)"; return 1; fi
  if [ "${1:-}" = "nodump" ]; then say "  the dump did not land, so nothing could be tapped"; return 1; fi
  adb shell input tap "$1" "$2" >/dev/null 2>&1
  return 0
}

say "=== REDLINE language frames: $APK"
[ -f "$APK" ] || { say "NOT MEASURED: no APK at $APK, so nothing was installed"; exit 2; }
say "apk: $(stat -c%s "$APK") bytes sha256 $(sha256sum "$APK" | cut -d' ' -f1)"
adb install -r -g "$APK" > "$OUT/install.txt" 2>&1 || { say "NOT MEASURED: the APK would not install: $(tail -2 "$OUT/install.txt" | tr '\n' ' ')"; exit 2; }
say "installed: $(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 versionName) / $(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 versionCode)"
# The shipped build asks for usage access on first launch and hands the person to Settings before it draws
# anything: run 49028122752 ended with mCurrentFocus on Settings$AppUsageAccessSettingsActivity and no frame
# of the app at all. That is the app's own permission request, so it is granted the way a person grants it,
# by setting the appop for the package - not by tapping through a Settings screen this script would have to
# guess at, and not by changing anything in the app.
adb shell appops set "$PKG" android:get_usage_stats allow >/dev/null 2>&1 || true
adb shell appops set "$PKG" android:system_alert_window allow >/dev/null 2>&1 || true
say "granted: usage access and overlay, the two the monitor asks for on first launch"

launch() { adb shell am force-stop "$PKG" >/dev/null 2>&1; adb shell am start -W -n "$ACT" >/dev/null 2>&1; sleep 8; }
# A permission screen that still comes up is dismissed once and the app asked for again: the appop above
# covers the build that asks, and a build that asks differently should still be measurable rather than
# producing no frames at all.
land() {
  local f
  f=$(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
  case "$f" in
    *com.android.settings*) say "  a Settings screen was in front after launch ($f); backing out of it once"; adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1; sleep 2; launch ;;
  esac
  return 0
}

# The app's own language control, found by what it reads: a WebView <select> shows its current value as
# text, and on this image that is "English". Nothing here knows where the title bar puts it.
# The list of languages is labelled in the language the app is showing, so on an English screen Arabic is
# offered as "Arabic" - not as "العربية", which is what a first run looked for and did not find while the
# word was on screen the whole time. Both spellings are accepted, English first because that is the list
# this app draws.
pick_arabic() { # $1 = dump of the open language list
  local t
  for t in "Arabic" "العربية" "عربي" "AR"; do
    if tap_text "$1" "$t" >/dev/null 2>&1; then say "  chose $t in the list"; return 0; fi
  done
  say "  the list carried no node reading Arabic (texts: $(grep -o 'text="[^"]*"' "$1" 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$' | head -20 | tr '\n' '|' | cut -c1-300))"
  return 1
}

find_control() {
  local label="$1"
  dump "$label" || { say "NOT MEASURED: no dump of the app's screen landed, so the language control could not be looked for"; return 1; }
  for t in "English" "EN" "En" "الإنجليزية" "العربية" "عربي"; do
    if tap_text "$OUT/ui-$label.xml" "$t" >/dev/null 2>&1; then say "  tapped the language control (\"$t\")"; return 0; fi
  done
  say "  the screen carries no node reading English, so the language control is not on it"
  say "  texts on the screen: $(grep -o 'text="[^"]*"' "$OUT/ui-$label.xml" 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$' | head -20 | tr '\n' '|' | cut -c1-400)"
  return 1
}

launch
land
app_in_front || exit 2
shot 01-title-en || exit 2
dump 01-title-en >/dev/null 2>&1 || true
EN_LANG=$(grep -o 'text="[^"]*"' "$OUT/ui-01-title-en.xml" 2>/dev/null | sed 's/text="//;s/"$//' | grep -ixE 'english|العربية' | head -1)
say "the control reads \"${EN_LANG:-not found}\" in the first frame"

REACHED=no
if find_control 02-lang-popup; then
  say "  the control was tapped; reading the list it opened"
  sleep 2
  dump 02-lang-popup-open
  if pick_arabic "$OUT/ui-02-lang-popup-open.xml"; then
    say "  chose العربية in the popup"
    sleep 10
    if app_in_front && shot 03-title-ar; then REACHED=yes; fi
  else
    say "  the popup carried no node reading العربية (texts: $(grep -o 'text="[^"]*"' "$OUT/ui-02-lang-popup-open.xml" 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$' | head -15 | tr '\n' '|' | cut -c1-300))"
  fi
fi

# A desktop-shaped UI on a small phone is its own finding, and the answer is a wider panel rather than a
# different measurement: the same app, the same control, a screen it fits on.
if [ "$REACHED" != yes ]; then
  say "=== the language control was not reachable at this panel ($(adb shell wm size | tr -d '\r' | tail -1)); widening to 1280x800 at 160dpi and asking again"
  adb shell wm size 1280x800 >/dev/null 2>&1; adb shell wm density 160 >/dev/null 2>&1
  say "=== panel now: $(adb shell wm size | tr -d '\r' | tail -1) / $(adb shell wm density | tr -d '\r' | tail -1)"
  launch
  land
  app_in_front || exit 2
  shot 04-title-en-wide || exit 2
  if find_control 05-lang-popup-wide; then
    say "  the control was tapped at the wider panel; reading the list it opened"
    sleep 2
    dump 05-lang-popup-open-wide
    if pick_arabic "$OUT/ui-05-lang-popup-open-wide.xml"; then
      say "  chose العربية in the popup"
      sleep 10
      if app_in_front && shot 06-title-ar-wide; then REACHED=yes; fi
    else
      say "  the popup carried no node reading العربية (texts: $(grep -o 'text="[^"]*"' "$OUT/ui-05-lang-popup-open-wide.xml" 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$' | head -15 | tr '\n' '|' | cut -c1-300))"
    fi
  fi
fi

# The viewport is what the app draws in, read from the dump rather than computed from the panel: REDLINE's
# Android app is native Kotlin, so the rectangle that matters is its own largest node, not a WebView's. A
# WebView node is still reported when one exists, because a page drawn in one has its own viewport.
VB=$(python3 - "$OUT" "$PKG" <<'VBVY'
import glob, re, sys
out, pkg = sys.argv[1], sys.argv[2]
best = None; web = None
for f in sorted(glob.glob(out + '/ui-*.xml')):
    try:
        s = open(f, encoding='utf-8', errors='replace').read()
    except OSError:
        continue
    for m in re.finditer(r'<node\b[^>]*>', s):
        n = m.group(0)
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if not b:
            continue
        x1, y1, x2, y2 = (int(g) for g in b.groups())
        area = (x2 - x1) * (y2 - y1)
        if 'class="android.webkit.WebView"' in n and (web is None or area > web[2]):
            web = (x2 - x1, y2 - y1, area, f.split('/')[-1])
        p = re.search(r'package="([^"]*)"', n)
        if p and p.group(1) == pkg and (best is None or area > best[2]):
            best = (x2 - x1, y2 - y1, area, f.split('/')[-1])
parts = []
if best:
    parts.append('app content %dx%d px in %s' % (best[0], best[1], best[3]))
if web:
    parts.append('WebView %dx%d px in %s' % (web[0], web[1], web[3]))
print('; '.join(parts) if parts else 'no node of the app in any dump')
VBVY
)
say "=== viewport: $VB"
say "=== panel: $(adb shell wm size | tr -d '\r' | tail -1) / $(adb shell wm density | tr -d '\r' | tail -1)"
say "=== version: $(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 versionName) $(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 versionCode)"
say "=== build id the app shows: $(cat "$OUT"/ui-0*.xml 2>/dev/null | grep -o 'text="[^"]*"' | sed 's/text="//;s/"$//' | grep -iE 'build|v[0-9]+\.[0-9]+' | head -3 | tr '\n' '|' | cut -c1-200)"
say "=== language frames: english and arabic reached = $REACHED"
# Exit 2 is NOT MEASURED, not a red against the app: a run that photographed nothing must not be green, and
# must not read as a product failure either.
[ "$REACHED" = yes ] || exit 2
