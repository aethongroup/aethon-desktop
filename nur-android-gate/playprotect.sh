#!/usr/bin/env bash
# What a person sees when they install one of our APKs on an Android 14 phone, photographed.
#
# Why: the store lane proved the page and the download from a desktop browser wearing a phone user
# agent, and no desktop can produce the Play Protect dialog. Four documentation sources disagree
# about its button order, so the page must not be written from any of them. This drives the phone
# the way a person does - a browser, a download, a tap on the file - and photographs every screen
# with the exact words and buttons on it.
#
# What it will not do: it never guesses. If a screen does not appear, that is reported as absent
# with the screen that appeared instead. A run on an image with no signed-in Google account may
# never show Play Protect's scanning dialog at all, and saying so is the point.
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

shot() { adb exec-out screencap -p > "ev/$1.png" 2>/dev/null && SHOTS=$((SHOTS+1)); echo "  shot ev/$1.png"; }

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

echo "=== 1. the download, in a browser, from the address the page hands out"
echo "  url: $URL"
adb shell am start -a android.intent.action.VIEW -d "$URL" \
  -n com.android.chrome/com.google.android.apps.chrome.Main >/dev/null 2>&1 || \
  adb shell am start -a android.intent.action.VIEW -d "$URL" >/dev/null 2>&1 || true
sleep 12
shot 01-browser
screen 01-browser

# A browser that has never been opened puts its own first-run screens in front of the page: on this
# image that was "Welcome to Chrome" with "Add account to device" and "Use without an account", and
# the first attempt at this capture stalled there and photographed nothing else. These are tapped
# through by their own words, and the page is then asked for again.
for w in "Use without an account" "Accept & continue" "No thanks" "Got it" "Continue"; do
  if tap_text "$w"; then
    sleep 5
    shot "01a-after-$(echo "$w" | tr ' ' '-')"
    screen "01a-after-$(echo "$w" | tr ' ' '-')"
  fi
done
echo "=== 1b. the page, asked for again once the browser is past its own screens"
adb shell am start -a android.intent.action.VIEW -d "$URL" \
  -n com.android.chrome/com.google.android.apps.chrome.Main >/dev/null 2>&1 || true
sleep 15
shot 01b-browser-loaded
screen 01b-browser-loaded

echo "=== 2. the browser's own warning about the file"
# Chrome asks before keeping an APK. The words differ by version, so try each and photograph first.
shot 02-browser-warning
screen 02-browser-warning
for w in "Download anyway" "Download" "Keep" "OK"; do
  if tap_text "$w"; then break; fi
done
sleep 8
shot 03-after-download
screen 03-after-download

echo "=== 3. the downloaded file, opened the way a person opens it"
adb shell am start -a android.intent.action.VIEW_DOWNLOADS >/dev/null 2>&1 || true
sleep 5
shot 04-downloads-list
screen 04-downloads-list
for w in "Nour.apk" "Nour" "apk"; do
  if tap_text "$w"; then break; fi
done
sleep 6
shot 05-installer-first-screen
screen 05-installer-first-screen

echo "=== 4. the unknown-sources gate, if this image has one"
for w in "Settings" "Allow" "Install unknown apps" "Continue"; do
  tap_text "$w" >/dev/null 2>&1 || true
  sleep 4
done
shot 06-unknown-sources
screen 06-unknown-sources

echo "=== 5. the installer and anything Play Protect puts in front of it"
for w in "Allow from this source" "Install" "Install anyway" "Update"; do
  tap_text "$w" >/dev/null 2>&1 || true
  sleep 5
  shot "07-after-$(echo "$w" | tr ' ' '-')"
  screen "07-after-$(echo "$w" | tr ' ' '-')"
done

echo "=== 6. did it end up installed, and what is on the glass now"
adb shell pm list packages 2>/dev/null | grep -q "$PKG" && echo "  installed: $PKG is in the package list" || echo "  not installed: $PKG is absent from the package list"
adb shell dumpsys package "$PKG" 2>/dev/null | grep -E "versionName|versionCode" | head -2 | sed 's/^/  /'
shot 08-final
screen 08-final
echo "=== $SHOTS screen(s) photographed into ev/"
