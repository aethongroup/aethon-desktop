#!/usr/bin/env bash
# The discovery pass for the AppGallery sets: install each listing's own build, open it, and write down
# what is actually on the glass - in English and again with the device in Arabic.
#
# Nothing here is a listing asset. No picture from this pass is submitted: it exists so that a walk file
# can be written from what the app really shows instead of from what the spec hopes it shows. A screen
# the app does not have is a screen the walk will not contain, and the report will say so.
#
# Every reading is off the device: the sha256 of the APK as installed (pulled back off the device, not
# the file we downloaded), the versionName the package manager reports, and the labels in the window
# dump. No DEX is read and no version string is taken from a file we did not pull from the device.
set -uo pipefail
OUT=${OUT:-ev/discover}
APKDIR=${APKDIR:-apk}
# defaulted-input-ok: the manifest is a file in this repository at a fixed path, not a value read off
# anything - a caller overriding it is the exception, and this is the only path it has ever had.
MANIFEST=${MANIFEST:-nur-android-gate/store-manifest.txt}
mkdir -p "$OUT"
say(){ echo "[$(date -u +%H:%M:%S)] $*"; }

boot_wait(){
  adb wait-for-device
  local i
  for i in $(seq 1 90); do
    [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
    sleep 2
  done
  sleep 6
  adb shell input keyevent 82 >/dev/null 2>&1 || true
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
  sleep 2
}

shot(){ adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null
  if [ -s "$OUT/$1.png" ]; then echo "  frame $1: $(stat -c%s "$OUT/$1.png") bytes sha256 $(sha256sum "$OUT/$1.png" | cut -c1-16)"
  else echo "  frame $1: NOT MEASURED (screencap produced nothing)"; fi; }

dump(){ # dump <tag> : the focused window, then every label a person could read, then a script check
  adb shell uiautomator dump /sdcard/w.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/w.xml > "$OUT/$1.xml" 2>/dev/null || true
  {
    adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r'
    python3 - "$OUT/$1.xml" <<'PY'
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
  } > "$OUT/$1.txt" 2>&1
  local n ar
  n=$(python3 - "$OUT/$1.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
try: root = ET.parse(sys.argv[1]).getroot()
except Exception: print(0); raise SystemExit(0)
import re
n = 0
for e in root.iter('node'):
    if not ((e.get('text') or '').strip() or (e.get('content-desc') or '').strip()):
        continue
    m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', e.get('bounds') or '')
    if not m:
        continue
    x1, y1, x2, y2 = (int(v) for v in m.groups())
    if (y2 - y1) >= 24 and (x2 - x1) >= 1:
        n += 1
print(n)
PY
)
  ar=$(python3 - "$OUT/$1.txt" <<'PY'
import sys, re
t = open(sys.argv[1], encoding='utf-8', errors='replace').read()
print(sum(1 for c in t if '\u0600' <= c <= '\u06ff'))
PY
)
  echo "  $1: $n labelled node(s) drawn on the glass, $ar Arabic character(s) in them"
}

wait_drawn(){ # wait_drawn <tag> <pkg> [looks]
  local tag=$1 pkg=$2 looks=${3:-6} i=1 n=0
  while [ "$i" -le "$looks" ]; do
    dump "$tag"
    n=$(grep -c . "$OUT/$tag.txt" 2>/dev/null || echo 0)
    # A dump is only about this app if the focused window belongs to it. On 10 Dec the English LUCID dump
    # came back holding PRISM's labels while the frame beside it was LUCID's own screen: uiautomator answered
    # for the window that still had focus, and a walk that proved a shot against that dump would keep a
    # picture of one app under another app's name.
    if ! head -1 "$OUT/$tag.txt" | grep -q "$pkg"; then
      echo "    look $i of $looks: the focused window is not $pkg - $(head -1 "$OUT/$tag.txt" | sed 's/^ *//' | cut -c1-120)"
      sleep 3; i=$((i+1)); continue
    fi
    [ "$n" -ge 4 ] && return 0
    sleep 3; i=$((i+1))
  done
  return 1
}

launch(){ # launch <pkg>
  adb shell am force-stop "$1" >/dev/null 2>&1 || true
  sleep 1
  adb shell monkey -p "$1" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || \
    adb shell am start -n "$1/.MainActivity" >/dev/null 2>&1 || true
  sleep 10
}

set_locale(){ # set_locale <locale> : the framework is restarted, so every app is reopened cold after
  adb root >/dev/null 2>&1 || true
  sleep 2
  adb shell "setprop persist.sys.locale $1" >/dev/null 2>&1 || true
  adb shell stop >/dev/null 2>&1 || true
  sleep 2
  adb shell start >/dev/null 2>&1 || true
  sleep 20
  boot_wait
  echo "  locale now: $(adb shell getprop persist.sys.locale | tr -d '\r') / $(adb shell am get-config 2>/dev/null | tr -d '\r' | head -2 | tr '\n' ' ')"
}

boot_wait
say "booted: android $(adb shell getprop ro.build.version.release | tr -d '\r') api $(adb shell getprop ro.build.version.sdk | tr -d '\r') on $(adb shell getprop ro.product.cpu.abi | tr -d '\r')"

# The manifest is opened on fd 3, not on stdin: on 10 Dec the first pass of this file installed IDENT and
# then stopped, because a command in the loop body (adb) read the rest of the manifest off stdin. The loop
# still read the same file, it just read an empty one after the first line, and three apps went unmeasured
# while the run reported success.
WANT=$(grep -vc '^#' "$MANIFEST")
SEEN=0
echo "  the manifest names $WANT app(s)"
say "=== 1. install each build, and hash it again off the device"
while IFS='|' read -r app pkg tag asset sha <&3; do
  case "$app" in ''|\#*) continue ;; esac
  F="$APKDIR/$asset"
  SEEN=$((SEEN+1))
  echo "--- $app ($pkg) from $tag"
  if [ ! -f "$F" ]; then echo "  NOT MEASURED: $F is not here, so $app was not installed"; continue; fi
  GOT=$(sha256sum "$F" | cut -d' ' -f1)
  echo "  file: $(stat -c%s "$F") bytes sha256 $GOT"
  if [ "$GOT" != "$sha" ]; then echo "  NOT MEASURED: the file is $GOT and the listing's table says $sha. Nothing installed for $app."; continue; fi
  echo "  the file is the build the listing ships"
  adb uninstall "$pkg" >/dev/null 2>&1 || true
  adb install -r "$F" 2>&1 | tail -1
  # The install dialog, if the image draws one, belongs to whoever writes about the wrapper; here it is
  # only evidence that it did or did not appear on this image.
  sleep 3; shot "00-$app-after-install"
  P=$(adb shell pm path "$pkg" 2>/dev/null | sed 's/^package://' | tr -d '\r' | head -1)
  if [ -n "$P" ]; then
    adb pull "$P" "$OUT/$app-installed.apk" >/dev/null 2>&1 || true
    if [ -s "$OUT/$app-installed.apk" ]; then
      D=$(sha256sum "$OUT/$app-installed.apk" | cut -d' ' -f1)
      echo "  installed copy pulled from $P: $(stat -c%s "$OUT/$app-installed.apk") bytes sha256 $D"
      [ "$D" = "$sha" ] && echo "  PASS: the bytes on the device are the listing's build" || echo "  DIFFERS: the installed copy is $D, not $sha"
    else echo "  NOT MEASURED: the installed copy could not be pulled"; fi
  else echo "  NOT MEASURED: pm path returned nothing for $pkg"; fi
  echo "  versionName $(adb shell dumpsys package "$pkg" | grep -m1 versionName | sed 's/.*versionName=//' | tr -d '\r') / versionCode $(adb shell dumpsys package "$pkg" | grep -m1 versionCode | sed 's/.*versionCode=//' | tr -d '\r')"
done 3< "$MANIFEST"

say "=== 2. each app opened, English device"
while IFS='|' read -r app pkg tag asset sha <&3; do
  case "$app" in ''|\#*) continue ;; esac
  adb shell pm list packages "$pkg" 2>/dev/null | grep -q "$pkg" || { echo "--- $app: not installed, skipped"; continue; }
  echo "--- $app"
  launch "$pkg"
  if wait_drawn "en-$app-launch" "$pkg"; then echo "  drew"; else echo "  the page never drew in 6 looks over 18 s"; fi
  shot "en-$app-launch"
  echo "  focus: $(head -1 "$OUT/en-$app-launch.txt" | sed 's/^ *//')"
  echo "  labels: $(tail -n +2 "$OUT/en-$app-launch.txt" | tr '\n' '|' | cut -c1-500)"
done 3< "$MANIFEST"

say "=== 3. the same apps with the device in Arabic, to see which of them render it at all"
set_locale ar-EG
while IFS='|' read -r app pkg tag asset sha <&3; do
  case "$app" in ''|\#*) continue ;; esac
  adb shell pm list packages "$pkg" 2>/dev/null | grep -q "$pkg" || continue
  echo "--- $app"
  launch "$pkg"
  wait_drawn "ar-$app-launch" "$pkg" || echo "  the page never drew in 6 looks over 18 s"
  shot "ar-$app-launch"
  echo "  labels: $(tail -n +2 "$OUT/ar-$app-launch.txt" | tr '\n' '|' | cut -c1-500)"
done 3< "$MANIFEST"

say "=== 4. the device is put back to English, so a later run starts where this one did"
set_locale en-US
say "done: $(ls -1 "$OUT"/*.png 2>/dev/null | wc -l) frame(s) and $(ls -1 "$OUT"/*.txt 2>/dev/null | wc -l) window dump(s) in $OUT"

# The check the 10 Dec pass needed and did not have: the manifest named four apps, the loop processed one,
# and the run was green because nothing compared the two numbers. A pass that skips an app is not a pass.
if [ "$SEEN" -ne "$WANT" ]; then
  echo "FAIL: the manifest names $WANT app(s) and this pass reached $SEEN of them - the loop stopped early."
  echo "NOT MEASURED: the apps it never reached have no frame and no window dump, and this run proves nothing about them. Exit 3."
  exit 3
fi
echo "PASS: every app the manifest names was reached ($SEEN of $WANT)"
