#!/usr/bin/env bash
# What a person sees when he installs one of our APKs on an Android 14 phone, photographed.
#
# Why: the store lane proved the page and the download from a desktop browser wearing a phone user
# agent, and no desktop can produce the Play Protect dialog. Four documentation sources disagree
# about its button order, so the page must not be written from any of them. This drives the phone
# the way a person does - Chrome, our own download address, Chrome's own Downloads list, a tap on
# the file - and photographs every screen with the exact words and buttons on it.
#
# Two rules this file learned the hard way, both the same rule:
#
# 1. Every screenshot proves its own name. Run 48504559130 concluded success with fourteen screens
#    whose names described taps that never landed: 05-installer-first-screen, 07-after-Install and
#    08-final were the same unchanged "MTP Host" dialog. A name is a claim about the glass, so each
#    shot_m checks the marker its name claims against the window dump taken with it, and a marker
#    that is not there reads NOT MEASURED, never green.
# 2. The installer is reached the way he reaches it: Chrome downloads the file and Chrome's own
#    Downloads list opens it. The APK is never pushed by adb and REQUEST_INSTALL_PACKAGES is never
#    pre-granted to Chrome - adb push makes the source "MTP Host", a source no person's install comes
#    from, and a pre-granted permission deletes the very dialog this run exists to photograph.
#
# The verdict comes from the last screen that was actually measured, never from the job conclusion.
set -uo pipefail
PKG=com.aethon.nur
# Absence is loud. This used to default to the live download host, which meant a run with no input
# silently exercised production and photographed whatever it served - a real answer to a question
# nobody asked. No default stands in for an input: without one, the run says so and stops.
URL="${CAPTURE_URL:-}"
if [ -z "$URL" ]; then
  echo "NOT MEASURED: CAPTURE_URL was not given, so there was no download to install and no host was exercised. This is the instrument, not the app. Exit 3."
  exit 3
fi
mkdir -p ev
SHOTS=0
MEASURED=0
HARNESS=0
LAST_MEASURED="none"

shot() { adb exec-out screencap -p > "ev/$1.png" 2>/dev/null && SHOTS=$((SHOTS+1)); echo "  shot ev/$1.png"; }

# The window in front and every label on it, written beside the PNG so the picture and the claim can
# be read together. Line 1 is the focused window from dumpsys (the same field the gate judges), then
# one visible label per line.
window_dump() { # $1 name
  adb shell uiautomator dump /sdcard/w.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/w.xml > "ev/$1.xml" 2>/dev/null || true
  {
    adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r'
    python3 - "ev/$1.xml" <<'PY'
import sys, re, xml.etree.ElementTree as ET
try:
    root = ET.parse(sys.argv[1]).getroot()
except Exception as e:
    print("(the window could not be read as XML: %s)" % e); raise SystemExit(0)
seen = []
for n in root.iter('node'):
    for v in ((n.get('text') or '').strip(), (n.get('content-desc') or '').strip()):
        if v and v not in seen:
            seen.append(v)
for v in seen:
    print(v)
PY
  } > "ev/$1.txt" 2>&1
}

# shot_m NAME marker... - take the picture, then check that what the name claims is on the glass.
shot_m() { # name marker...
  local name="$1"; shift
  shot "$name"
  window_dump "$name"
  local hit=no m
  for m in "$@"; do
    if grep -qiF -- "$m" "ev/$name.txt" 2>/dev/null; then hit=yes; break; fi
  done
  local focus
  focus=$(head -1 "ev/$name.txt" | sed 's/^ *//')
  if [ "$hit" = yes ]; then
    MEASURED=$((MEASURED+1)); LAST_MEASURED="$name"
    echo "  MEASURED: $name - $focus"
  else
    echo "  NOT MEASURED: $name claims '$*' and the glass shows: $(tr '\n' '|' < "ev/$name.txt" | cut -c1-400)"
    echo "    focus: $focus"
    HARNESS=$((HARNESS+1))
  fi
}

# Every text the screen is showing, with the centre of each node, so a tap is aimed at a word and
# not at a coordinate somebody remembered.
screen() { # $1 name
  adb shell uiautomator dump /sdcard/w.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/w.xml > "ev/$1.xml" 2>/dev/null || true
  python3 - "ev/$1.xml" "$1" <<'PY'
import sys, re, xml.etree.ElementTree as ET
path, name = sys.argv[1], sys.argv[2]
try:
    root = ET.parse(path).getroot()
except Exception as e:
    print("  %s: the window could not be read as XML (%s)" % (name, e)); sys.exit(0)
rows = []
for n in root.iter('node'):
    t = (n.get('text') or '').strip()
    d = (n.get('content-desc') or '').strip()
    cls = (n.get('class') or '').split('.')[-1]
    b = n.get('bounds') or ''
    m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', b)
    if not m or not (t or d):
        continue
    x1, y1, x2, y2 = map(int, m.groups())
    rows.append((cls, t or d, (x1+x2)//2, (y1+y2)//2, n.get('clickable') == 'true'))
if not rows:
    print("  %s: the screen shows no text at all" % name)
for cls, t, cx, cy, click in rows:
    print("  %s | %-16s | %-52s | tap %d %d%s" % (name, cls, t[:52], cx, cy, "  (clickable)" if click else ""))
PY
}

# Tap the first node whose text or description contains $1 (case-insensitive), and say whether it
# found one. A miss is printed, never silently skipped.
tap_text() {
  adb shell uiautomator dump /sdcard/w.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/w.xml > /tmp/w.xml 2>/dev/null || true
  CO=$(python3 - /tmp/w.xml "$1" <<'PY'
import sys, re, xml.etree.ElementTree as ET
path, want = sys.argv[1], sys.argv[2].lower()
try:
    root = ET.parse(path).getroot()
except Exception:
    sys.exit(1)
best = None
for n in root.iter('node'):
    t = ((n.get('text') or '') + ' ' + (n.get('content-desc') or '')).strip().lower()
    if want and want in t:
        b = n.get('bounds') or ''
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', b)
        if not m:
            continue
        x1, y1, x2, y2 = map(int, m.groups())
        cand = ((x1+x2)//2, (y1+y2)//2)
        if best is None or cand[1] < best[1]:
            best = cand
if best is None:
    sys.exit(1)
print(best[0], best[1])
PY
)
  if [ -z "${CO:-}" ]; then
    echo "  no node matched '$1' on this screen"
    return 1
  fi
  echo "  tapping '$1' at $CO"
  adb shell input tap $CO
  return 0
}

echo "=== the machine this was photographed on"
adb shell getprop ro.build.version.release 2>/dev/null | sed 's/^/  Android /'
adb shell getprop ro.build.version.sdk 2>/dev/null | sed 's/^/  API /'
adb shell getprop ro.product.name 2>/dev/null | sed 's/^/  image /'
GSF=$(adb shell pm list packages 2>/dev/null | grep -c 'com.google.android.gms' || true)
VEND=$(adb shell pm list packages 2>/dev/null | grep -c 'com.android.vending' || true)
echo "  Play services present: $GSF; Play Store present: $VEND"
ACC=$(adb shell dumpsys account 2>/dev/null | grep -c 'Account {' || true)
echo "  Google accounts signed in: $ACC"
if [ "${ACC:-0}" -eq 0 ]; then
  echo "  NOTE: no Google account is signed in on this image. Play Protect's scan runs against the"
  echo "        account's app reputation, so its dialog may not appear at all. Whatever does appear"
  echo "        is what is photographed below, and the absence is reported rather than filled in."
fi
# The app must not already be here, or the installer screens are the update path and the dialog a
# first install shows is never seen. The harness owns the wipe; this row says which case it is in.
if adb shell pm list packages 2>/dev/null | grep -q "^package:$PKG$"; then
  echo "  NOTE: $PKG is already installed on this image, so this run photographs the update path."
fi

echo "=== 1. Chrome, at the address the page hands out"
echo "  url: $URL"
adb shell am start -a android.intent.action.VIEW -d "$URL" \
  -n com.android.chrome/com.google.android.apps.chrome.Main >/dev/null 2>&1 || \
  adb shell am start -a android.intent.action.VIEW -d "$URL" >/dev/null 2>&1 || true
sleep 12
shot 01-browser
screen 01-browser

# A browser that has never been opened puts its own first-run screens in front of the page: on this
# image that was "Welcome to Chrome" with "Add account to device" and "Use without an account", and
# the first attempt at this capture stalled there. These are tapped through by their own words.
for w in "Use without an account" "Accept & continue" "No thanks" "Got it" "Continue"; do
  if tap_text "$w"; then
    sleep 5
    shot_m "01a-after-$(echo "$w" | tr ' ' '-')" "Nour" "nur" "Download" "Downloads" "Chrome"
  fi
done
echo "=== 1b. the page, asked for again once the browser is past its own screens"
adb shell am start -a android.intent.action.VIEW -d "$URL" \
  -n com.android.chrome/com.google.android.apps.chrome.Main >/dev/null 2>&1 || true
sleep 15
shot_m 01b-browser-loaded "Nour" "nur" "Download" "aethon-dl"

echo "=== 2. the browser's own warning about the file, then the download"
shot 02-browser-warning
screen 02-browser-warning
for w in "Download anyway" "Download" "Keep" "OK"; do
  if tap_text "$w"; then break; fi
done
sleep 10
shot_m 03-after-download "Nour.apk" "downloaded" "Download" "Nour"

echo "=== 3. the downloaded file, opened from Chrome's own Downloads list"
# Chrome's menu, then Downloads. This is the path his installs take: the source Android names in the
# unknown-sources dialog is then Chrome, not the MTP host that adb push produces.
tap_text "Customize and control Google Chrome" >/dev/null 2>&1 || tap_text "More options" >/dev/null 2>&1 || true
sleep 4
tap_text "Downloads" >/dev/null 2>&1 || true
sleep 6
shot_m 04-chrome-downloads "Nour.apk" "Downloads" "Nour"
OPENED=no
for w in "Nour.apk" "Nour"; do
  if tap_text "$w"; then OPENED=yes; break; fi
done
[ "$OPENED" = yes ] || echo "  the downloaded file was not in Chrome's Downloads list, so the installer was never opened from the browser"
sleep 6
shot_m 05-installer-first-screen "Install" "Do you want to install" "unknown apps" "Nour" "Update"

echo "=== 4. the unknown-sources gate, if this image has one"
# Chrome has not been granted REQUEST_INSTALL_PACKAGES on purpose: the dialog is the evidence.
tap_text "Settings" >/dev/null 2>&1 || true
sleep 6
shot_m 06-unknown-sources "Allow from this source" "unknown apps" "Install unknown apps" "Not allowed"
tap_text "Allow from this source" >/dev/null 2>&1 || true
sleep 3
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
sleep 4
tap_text "Install" >/dev/null 2>&1 || true

echo "=== 5. the installer and anything Play Protect puts in front of it"
for w in "Update" "Install" "Install anyway" "Open"; do
  if tap_text "$w"; then
    sleep 8
    shot_m "07-after-$(echo "$w" | tr ' ' '-')" "Installing" "Installed" "Open" "Play Protect" "scan" "Nour" "Update"
  fi
done

echo "=== 6. did it end up installed, and what is on the glass now"
INSTALLED=no
adb shell pm list packages 2>/dev/null | grep -q "^package:$PKG$" && INSTALLED=yes
if [ "$INSTALLED" = yes ]; then echo "  installed: $PKG is in the package list"; else echo "  not installed: $PKG is absent from the package list"; fi
adb shell dumpsys package "$PKG" 2>/dev/null | grep -E "versionName|versionCode" | head -2 | sed 's/^/  /'
shot_m 08-final "Nour" "Open" "Installed" "installed" "Home" "Search" "Play Protect"

echo
echo "=== the Play Protect question, answered from the screens themselves"
PP=$(grep -ilE "play protect|scan(ned|ning)? (this )?app|harmful|unsafe|send .* for scanning|install anyway" ev/*.txt 2>/dev/null | head -5)
if [ -n "$PP" ]; then
  echo "MEASURED: a Play Protect screen appeared. The screens that carry it:"
  for f in $PP; do echo "  $f"; grep -iE "play protect|harmful|unsafe|scan|install anyway" "$f" | head -6 | sed 's/^/    /'; done
elif [ "$INSTALLED" = yes ]; then
  echo "MEASURED: the app installed and no Play Protect screen appeared on any of the $MEASURED measured screen(s). The last measured screen was $LAST_MEASURED. Absence on an image with $ACC signed-in Google account(s) is the finding, and it is reported rather than filled in."
elif [ "$HARNESS" -gt 0 ]; then
  echo "NOT MEASURED: $HARNESS screenshot(s) claimed a screen the glass did not show, so the capture did not reach the install and the Play Protect question is still open. The last screen actually measured was $LAST_MEASURED."
  echo "=== $SHOTS screen(s) photographed into ev/; exit 3"
  exit 3
else
  echo "NOT MEASURED: the app was never installed and no Play Protect screen was reached. The last screen actually measured was $LAST_MEASURED, so the question 'what does Play Protect show' is still open."
  echo "=== $SHOTS screen(s) photographed into ev/; exit 3"
  exit 3
fi
echo "=== $SHOTS screen(s) photographed into ev/, $MEASURED measured"
