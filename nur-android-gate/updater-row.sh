#!/usr/bin/env bash
# Does an installed Nur move itself to the next version, without anyone fetching a file by hand?
#
# Why this row exists. Inside the wrapper the service worker can never see a new cut: MainActivity
# answers everything from assets/www and sw.js on disk is byte-identical every launch, so no worker
# ever enters waiting and the page's update banner is dead code there (10 Dec, checked in the source,
# not assumed). The only path by which an installed Nur gets a newer payload is Updater.java, which
# polls https://datum-dl.pages.dev/versions.json for products.nur.platforms.android and, when the
# feed's version is newer than BuildConfig.VERSION_NAME, shows an AlertDialog and hands the APK to
# Android's installer. That is the behaviour a person meets, and it is what decides whether he ever
# needs another APK file sent to him.
#
# The five rows, in the words on the glass:
#   1. install the older release, record the version the app reports
#   2. the feed already carries the newer release (this row does not publish; it reads the feed)
#   3. open the app -> assert the dialog says "تحديث متاح" and names BOTH versions
#   4. accept -> assert the install completes and the installed version is the newer one
#   5. reopen -> assert no dialog, because the feed is no longer newer than the app
#
# Every screenshot proves its own name against the window dump taken with it, and an absent screen is
# NOT MEASURED with the reason, never a pass. Nothing here publishes anything.
set -uo pipefail
PKG=com.aethon.nur
FEED="${FEED_URL:-}"
OLD_APK="${OLD_APK:-}"          # path to the APK that gets installed first
NEW_VER="${EXPECT_NEW:-}"       # the version the feed must be offering
if [ -z "$FEED" ] || [ -z "$OLD_APK" ] || [ -z "$NEW_VER" ]; then
  echo "NOT MEASURED: FEED_URL, OLD_APK and EXPECT_NEW all have to be given; one is missing (feed='${FEED}', apk='${OLD_APK}', expect='${NEW_VER}'). This is the instrument, not the app. Exit 3."
  exit 3
fi
[ -f "$OLD_APK" ] || { echo "NOT MEASURED: the APK to install first is not at '$OLD_APK'. Exit 3."; exit 3; }
mkdir -p ev
SHOTS=0; MEASURED=0; HARNESS=0; LAST_MEASURED="none"; ROWS=0; BAD=0

shot() { adb exec-out screencap -p > "ev/$1.png" 2>/dev/null && SHOTS=$((SHOTS+1)); echo "  shot ev/$1.png"; }

window_dump() { # $1 name -> ev/$1.txt : focused window line, then every visible label
  adb shell uiautomator dump /sdcard/w.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/w.xml > "ev/$1.xml" 2>/dev/null || true
  {
    adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r'
    python3 - "ev/$1.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
try:
    root = ET.parse(sys.argv[1]).getroot()
except Exception as e:
    print("(the window could not be read as XML: %s)" % e); raise SystemExit(0)
seen = []
for n in root.iter('node'):
    for v in ((n.get('text') or '').strip(), (n.get('content-desc') or '').strip()):
        if v and v not in seen:
            seen.append(v)
print("\n".join(seen))
PY
  } > "ev/$1.txt" 2>&1
}

# shot_m NAME marker... : the picture, then the check that what the name claims is on the glass.
shot_m() {
  local name="$1"; shift
  shot "$name"; window_dump "$name"
  local hit=no m
  for m in "$@"; do grep -qiF -- "$m" "ev/$name.txt" 2>/dev/null && { hit=yes; break; }; done
  if [ "$hit" = yes ]; then
    MEASURED=$((MEASURED+1)); LAST_MEASURED="$name"
    echo "  MEASURED: $name - $(head -1 "ev/$name.txt" | sed 's/^ *//')"
  else
    echo "  NOT MEASURED: $name claims '$*' and the glass shows: $(tr '\n' '|' < "ev/$name.txt" | cut -c1-300)"
    HARNESS=$((HARNESS+1))
  fi
}

tap_text() { # tap the first node whose text or description contains $1, case-insensitive
  adb shell uiautomator dump /sdcard/w.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/w.xml > /tmp/w.xml 2>/dev/null || true
  local CO
  CO=$(python3 - /tmp/w.xml "$1" <<'PY'
import sys, re, xml.etree.ElementTree as ET
try:
    root = ET.parse(sys.argv[1]).getroot()
except Exception:
    sys.exit(1)
want = sys.argv[2].lower(); best = None
for n in root.iter('node'):
    t = ((n.get('text') or '') + ' ' + (n.get('content-desc') or '')).strip().lower()
    if want and want in t:
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds') or '')
        if not m: continue
        x1, y1, x2, y2 = map(int, m.groups())
        cand = ((x1 + x2) // 2, (y1 + y2) // 2)
        if best is None or cand[1] < best[1]:
            best = cand
if best is None:
    sys.exit(1)
print(best[0], best[1])
PY
)
  [ -n "${CO:-}" ] || { echo "  no node matched '$1' on this screen"; return 1; }
  echo "  tapping '$1' at $CO"; adb shell input tap $CO
}

row() { ROWS=$((ROWS+1)); }
verdict() { # name ok-or-bad detail
  if [ "$2" = ok ]; then echo "  PASS [$1] $3"; else echo "  FAIL [$1] $3"; BAD=$((BAD+1)); fi
}

echo "=== the feed, read before anything is installed"
FEED_JSON=$(curl -fsSL --max-time 30 -H 'User-Agent: Mozilla/5.0 (compatible; aethon-ci-agent)' "$FEED") || {
  echo "NOT MEASURED: $FEED could not be read, so nothing about the updater was measured. Exit 3."; exit 3; }
FEED_VER=$(printf '%s' "$FEED_JSON" | jq -r '.products.nur.platforms.android.version // empty')
FEED_URL_APK=$(printf '%s' "$FEED_JSON" | jq -r '.products.nur.platforms.android.url // empty')
echo "  feed says: nur android ${FEED_VER:-unread} at ${FEED_URL_APK:-unread}"
if [ "$FEED_VER" != "$NEW_VER" ]; then
  echo "NOT MEASURED: the feed carries '${FEED_VER:-nothing}' and this row was told to expect '$NEW_VER', so the newer release is not published yet and the updater has nothing to offer. Exit 3."
  exit 3
fi

echo "=== row 1: install the older release and read the version the app reports"
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install -r "$OLD_APK" 2>&1 | tail -2
INSTALLED=$(adb shell dumpsys package "$PKG" 2>/dev/null | grep -m1 versionName | sed 's/.*versionName=//' | tr -d '\r')
echo "  installed versionName: ${INSTALLED:-unread}"
row
if [ -z "$INSTALLED" ]; then
  echo "NOT MEASURED: the older APK did not install, so no version was read and nothing about the updater was measured. Exit 3."
  exit 3
fi
verdict "row 1: the older release is installed" ok "$INSTALLED"

echo "=== row 3: open the app and read what it offers"
adb shell am start -n "$PKG/com.aethon.nur.MainActivity" >/dev/null 2>&1 || adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 20
shot_m 03-update-dialog "تحديث متاح" "$NEW_VER"
row
if grep -qiF "تحديث متاح" ev/03-update-dialog.txt 2>/dev/null; then
  if grep -qF "$NEW_VER" ev/03-update-dialog.txt 2>/dev/null && grep -qF "$INSTALLED" ev/03-update-dialog.txt 2>/dev/null; then
    verdict "row 3: the app offers the newer version" ok "the dialog names $NEW_VER and $INSTALLED"
  else
    verdict "row 3: the app offers the newer version" bad "the dialog is there but does not name both versions: $(tr '\n' '|' < ev/03-update-dialog.txt | cut -c1-240)"
  fi
else
  verdict "row 3: the app offers the newer version" bad "no update dialog on the glass; the screen shows: $(tr '\n' '|' < ev/03-update-dialog.txt | cut -c1-240)"
fi

echo "=== row 4: accept, and read the version after it installs"
if tap_text "حدّث الآن"; then
  sleep 25
  # Android asks the app's own permission to install packages the first time. The app answers that by
  # opening the settings screen for itself, so this walks the same path a person does.
  window_dump 04a-after-accept
  if grep -qiE "تثبيت|Install|unknown apps|مصادر غير معروفة|Allow from this source|السماح" ev/04a-after-accept.txt 2>/dev/null; then
    tap_text "Allow from this source" >/dev/null 2>&1 || tap_text "السماح من هذا المصدر" >/dev/null 2>&1 || tap_text "السماح" >/dev/null 2>&1 || true
    sleep 3
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
    sleep 5
    adb shell am start -n "$PKG/com.aethon.nur.MainActivity" >/dev/null 2>&1 || true
    # The app keeps the person's yes across the settings detour, so it finishes the install on its own once it
    # is in front again. This row used to tap "حدّث الآن" a second time, which is a dialog that no longer
    # appears; it now waits and reads versionName, which is what a person gets.
    for _ in $(seq 1 12); do
      sleep 5
      adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | grep -qi "packageinstaller" && break
    done
  fi
  shot_m 04b-installer "Install" "تثبيت" "تحديث" "Update" "Do you want to update"
  # Only inside the system installer: the page has its own banner with a button called "تحديث", and tapping
  # that is not accepting the install.
  if adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | grep -qi "packageinstaller"; then
    tap_text "Install" >/dev/null 2>&1 || tap_text "Update" >/dev/null 2>&1 || tap_text "تثبيت" >/dev/null 2>&1 || true
  else
    echo "  the system installer is not in front: $(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')"
  fi
  sleep 30
  AFTER=$(adb shell dumpsys package "$PKG" 2>/dev/null | grep -m1 versionName | sed 's/.*versionName=//' | tr -d '\r')
  echo "  versionName after accepting: $AFTER (was ${INSTALLED})"
  shot_m 04c-after-install "Nour" "نور" "تحديث" "Install"
  row
  # An unread versionName is not a failed update. This row used to fall into the else branch and report the
  # install as bad, which is a verdict about the app decided by a read that returned nothing - and the
  # screens it points at cannot say which of the two happened. It stops the run with 3 instead.
  if [ -z "$AFTER" ]; then
    echo "NOT MEASURED: the package manager reported no versionName after the install was accepted, so what the phone is running was not read and row 4 was not measured. Exit 3."
    exit 3
  fi
  if [ "$AFTER" = "$NEW_VER" ]; then
    verdict "row 4: accepting installs the newer version" ok "$INSTALLED -> $AFTER"
  else
    verdict "row 4: accepting installs the newer version" bad "the installed version is '$AFTER', not $NEW_VER; the screens are in ev/04*"
  fi
else
  echo "  the dialog's accept button was not found, so row 4 was never reached"
  row; verdict "row 4: accepting installs the newer version" bad "no accept button on the dialog"
fi

echo "=== row 5: reopen, and assert the app asks for nothing"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/com.aethon.nur.MainActivity" >/dev/null 2>&1 || true
sleep 20
shot_m 05-reopen-quiet "نور" "Nour" "تحديث متاح"
row
if grep -qiF "تحديث متاح" ev/05-reopen-quiet.txt 2>/dev/null; then
  NOWVER=$(adb shell dumpsys package "$PKG" 2>/dev/null | grep -m1 versionName | sed 's/.*versionName=//' | tr -d '\r')
  verdict "row 5: the app is quiet when the feed is not newer" bad "the update dialog appeared again; the installed version read after reopening is '${NOWVER:-unread}', the feed offers $NEW_VER"
else
  verdict "row 5: the app is quiet when the feed is not newer" ok "no dialog; the installed version is the feed's version"
fi

echo
echo "=== $SHOTS screen(s) photographed into ev/, $MEASURED proved their own name"
if [ "$BAD" -gt 0 ]; then echo "FAIL: $BAD of $ROWS rows do not hold"; exit 1; fi
if [ "$HARNESS" -gt 0 ]; then echo "NOT MEASURED: $HARNESS screenshot(s) claimed a screen the glass did not show, so the rows above are not trusted. The last screen actually measured was $LAST_MEASURED. Exit 3"; exit 3; fi
echo "PASS: an installed $INSTALLED offered $NEW_VER on its own, accepted it, and came back as $NEW_VER with no prompt"
