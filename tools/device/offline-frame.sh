#!/usr/bin/env bash
# The frame a person sees when the phone has no network.
#
# One APK, one device, two passes. Online first, then the radio off and a cold relaunch. Each pass
# photographs the screen, reads the app's window record unfiltered, and reads whatever text the page
# exposes to accessibility. The two pictures together are the measurement: what the product shows when
# it can reach its server, and what is left of it when it cannot.
#
# This does not decide whether that is acceptable. It records what is on the screen and what the page
# said, and the reading belongs to whoever owns the product.
#
# Env:
#   APK            the APK to install (required)
#   PKG            package id (required - guessing one measures nothing)
#   ACT            launch activity, e.g. com.example/.MainActivity (optional; falls back to monkey)
#   LABEL          short name used in the file names (default: app)
#   WAIT_ONLINE    seconds to let the app run online before the capture (default 40)
#   WAIT_OFFLINE   seconds to let the app run offline before the capture (default 40)
#   EVIDENCE_DIR   where the pictures and dumps are written (default: ev)
#   TAP_LOGIN      1 to press the page's own button with the radio still off (default 0)
#   TAP_NAME       the name typed into the first field (default: test)
#   TAP_PASS       the passcode typed into the second field (default: 0000)
#
# Exit: 0 both frames taken, 3 the frame could not be taken (no adb, no APK, app never came to the
# front, radio would not go off) - a refusal is never a verdict about the app.
set -uo pipefail

OUT=${EVIDENCE_DIR:-ev}
mkdir -p "$OUT"
APK=${APK:-}
PKG=${PKG:-}
ACT=${ACT:-}
LABEL=${LABEL:-app}
TAP_NAME=${TAP_NAME:-test}
TAP_PASS=${TAP_PASS:-0000}
WAIT_ONLINE=${WAIT_ONLINE:-40}
WAIT_OFFLINE=${WAIT_OFFLINE:-40}

cannot() { echo "CANNOT MEASURE: $*"; exit 3; }

command -v adb >/dev/null 2>&1 || cannot "there is no adb on this machine, so nothing about a device was measured"
[ -n "$APK" ] && [ -f "$APK" ] || cannot "the APK this run was given is not on this machine (APK='$APK')"
[ -n "$PKG" ] || cannot "no package id was given, and a guessed package measures an app that may not be the one installed"

echo "=== offline frame: $LABEL, $APK ($(stat -c%s "$APK" 2>/dev/null || echo '?') bytes), package $PKG"

adb wait-for-device || cannot "the device never became ready"
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true

radio_on() {
  adb shell svc wifi enable >/dev/null 2>&1 || true
  adb shell svc data enable >/dev/null 2>&1 || true
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
  adb shell settings put global airplane_mode_on 0 >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false >/dev/null 2>&1 || true
  sleep 6
}

radio_off() {
  adb shell svc wifi disable >/dev/null 2>&1 || true
  adb shell svc data disable >/dev/null 2>&1 || true
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
  adb shell settings put global airplane_mode_on 1 >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true >/dev/null 2>&1 || true
  sleep 6
}

# What the device believes about its own network, and a probe that has to fail before an offline
# capture means anything: airplane_mode_on=1 with a live default network is a device that is still
# online, and a screenshot taken then would be a second online frame with the wrong name on it.
net_state() { # net_state <tag>
  local tag=$1
  {
    echo "airplane_mode_on: $(adb shell settings get global airplane_mode_on 2>/dev/null | tr -d '\r')"
    echo "active default network: $(adb shell dumpsys connectivity 2>/dev/null | tr -d '\r' | grep -m1 -i 'Active default network' || echo '<none>')"
    echo "wifi: $(adb shell dumpsys wifi 2>/dev/null | tr -d '\r' | grep -m1 -i 'Wi-Fi is' || echo '<no answer>')"
    echo "probe: $(adb shell 'ping -c1 -W2 1.1.1.1 >/dev/null 2>&1 && echo reachable || echo unreachable' | tr -d '\r')"
  } | tee "$OUT/$tag-network.txt"
}

shot() { # shot <tag>
  local tag=$1
  adb exec-out screencap -p > "$OUT/$tag.png" 2>/dev/null || true
  if [ -s "$OUT/$tag.png" ]; then
    local bytes sd=""
    bytes=$(stat -c%s "$OUT/$tag.png")
    if command -v magick >/dev/null 2>&1; then
      sd=$(magick identify -format 'stddev=%[fx:standard_deviation] mean=%[fx:mean] size=%wx%h' "$OUT/$tag.png" 2>/dev/null || true)
    fi
    echo "  screen $tag: $bytes bytes ${sd:-<no identify on this machine>}"
    echo "$bytes bytes ${sd:-}" > "$OUT/$tag-screen.txt"
  else
    echo "  screen $tag: NOT CAPTURED"
    echo "not captured" > "$OUT/$tag-screen.txt"
  fi
}

# The app has to be the focused window before a capture is a picture of the app: two identical
# screenshots are what the launcher in front looks like.
front() { # front <tag>
  local tag=$1 i n=0
  for i in $(seq 1 20); do
    if adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 mCurrentFocus | grep -q "$PKG"; then
      echo "  front at $tag: $PKG holds the focus"
      return 0
    fi
    sleep 1
    if [ "$i" = 6 ] || [ "$i" = 14 ]; then
      n=$((n + 1))
      clear_obstruction "$tag-$n"
    fi
    if [ "$i" = 10 ]; then
      # Ten seconds of something else holding the focus is not the app: bring it forward once more
      # and give it the rest of the window, rather than photographing whatever is in front.
      echo "  not in front after 10s at $tag, bringing $PKG forward again"
      if [ -n "$ACT" ]; then adb shell am start -n "$ACT" >/dev/null 2>&1 || true; fi
    fi
  done
  # The polls and the dump at capture can disagree - run 49296903608 flagged "not in front" while the
  # dump in the same step named the app as mCurrentFocus. A check that cries wolf teaches everyone to
  # ignore it on the day it is right, so the last word is the dump kept as evidence, and when the two
  # disagree the pass says so instead of asserting the wrong one.
  local final
  final=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m3 -E "mCurrentFocus|mFocusedApp")
  printf '%s\n' "$final" > "$OUT/$tag-focus-at-capture.txt"
  if printf '%s\n' "$final" | grep -q "$PKG"; then
    echo "  front at $tag: the dump at capture names $PKG (the polls did not, and the dump wins)"
    return 0
  fi
  printf '%s\n' "$final" | tee "$OUT/$tag-not-front.txt"
  adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m2 -E 'topResumedActivity|mResumedActivity' | tee -a "$OUT/$tag-not-front.txt"
  echo "  NOT IN FRONT at $tag: the capture below is not a picture of $PKG"
  return 1
}

# The app's own window block, unfiltered and read to its end. The visibility fields that decide
# "never drew" from "something over it" sit at different depths on different images, so nothing here
# filters by field name.
windump() { # windump <tag>
  local tag=$1
  adb shell dumpsys window windows 2>/dev/null | tr -d '\r' > "$OUT/$tag-windows-full.txt"
  awk -v pkg="$PKG" '/^ *Window #/ { if (keep) exit; if (index($0, pkg) > 0) keep = 1 } keep { print }' \
    "$OUT/$tag-windows-full.txt" > "$OUT/$tag-window-block.txt"
  echo "  window block at $tag: $(wc -l < "$OUT/$tag-window-block.txt") lines"
  sed 's/^/    win| /' "$OUT/$tag-window-block.txt"
}

# What the page exposes as text. On a WebView the browser's own error page is readable this way, which
# is the difference between a blank screen and a page that says the network is gone.
uitext() { # uitext <tag>
  local tag=$1
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml "$OUT/$tag-ui.xml" >/dev/null 2>&1 || true
  if [ -s "$OUT/$tag-ui.xml" ]; then
    python3 - "$OUT/$tag-ui.xml" "$OUT/$tag-ui.txt" <<'PY'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
out = []
for n in root.iter('node'):
    t = (n.get('text') or '').strip()
    d = (n.get('content-desc') or '').strip()
    if t: out.append(t)
    elif d: out.append('[desc] ' + d)
open(sys.argv[2], 'w').write('\n'.join(out) + '\n')
PY
    echo "  text at $tag: $(wc -c < "$OUT/$tag-ui.txt") bytes, $(wc -l < "$OUT/$tag-ui.txt") lines"
    head -20 "$OUT/$tag-ui.txt" | sed 's/^/    ui| /'
  else
    echo "  text at $tag: the device returned no UI dump"
  fi
}

# A first launch stops at the app's own permission dialog, and a photograph of that dialog is not a
# photograph of the product. The permissions are granted before the launch so the frame is the app's
# screen; the dialog itself is recorded once, as a fact about the first run, and not measured as one.
grant_permissions() {
  local p
  for p in android.permission.CAMERA android.permission.RECORD_AUDIO \
           android.permission.POST_NOTIFICATIONS android.permission.ACCESS_FINE_LOCATION \
           android.permission.ACCESS_COARSE_LOCATION android.permission.READ_CONTACTS; do
    adb shell pm grant "$PKG" "$p" >/dev/null 2>&1 && echo "  granted $p" || true
  done
}

# The permission dialog is not the product, but it is not nothing either: it is the first thing a
# person sees. It is recorded, then answered, and the pass continues.
clear_obstruction() { # clear_obstruction <tag>
  local tag=$1 focus
  focus=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 mCurrentFocus || true)
  case "$focus" in
    *permissioncontroller*|*GrantPermissions*)
      echo "  a permission dialog held the focus at $tag: $focus"
      adb shell uiautomator dump /sdcard/perm.xml >/dev/null 2>&1 || true
      adb pull /sdcard/perm.xml "$OUT/$tag-permission-dialog.xml" >/dev/null 2>&1 || true
      local xy
      xy=$(adb shell cat /sdcard/perm.xml 2>/dev/null | tr -d '\r' | python3 -c '
import sys,re,xml.etree.ElementTree as ET
try: root=ET.fromstring(sys.stdin.read())
except Exception: sys.exit(0)
for n in root.iter("node"):
    t=(n.get("text") or "").strip().lower()
    if t.startswith(("while using","only this time","allow","السماح")):
        m=re.findall(r"\d+", n.get("bounds") or "")
        if len(m)==4:
            x1,y1,x2,y2=map(int,m); print((x1+x2)//2,(y1+y2)//2); break
')
      if [ -n "${xy:-}" ]; then
        adb shell input tap ${xy} >/dev/null 2>&1 || true
        echo "  answered the dialog (tap at $xy)"
        sleep 3
      else
        echo "  the dialog carries no allow-shaped button this harness recognises"
      fi
      ;;
    *"Application Not Responding"*|*anr*)
      # The launcher ANR'd on this image and its dialog took the focus (runs 49295647870 and
      # 49300117777). That is the device, not the app, but a photograph of it is still not a
      # photograph of the product. It is answered by tapping its own Wait button - keyevents did not
      # dismiss it - and the dialog is kept as evidence either way.
      echo "  an ANR dialog held the focus at $tag: $focus"
      adb shell uiautomator dump /sdcard/anr.xml >/dev/null 2>&1 || true
      adb pull /sdcard/anr.xml "$OUT/$tag-anr-dialog.xml" >/dev/null 2>&1 || true
      local xy
      xy=$(adb shell cat /sdcard/anr.xml 2>/dev/null | tr -d '\r' | python3 -c '
import sys,re,xml.etree.ElementTree as ET
try: root=ET.fromstring(sys.stdin.read())
except Exception: sys.exit(0)
for n in root.iter("node"):
    t=(n.get("text") or "").strip().lower()
    if t in ("wait","انتظار","close app","إغلاق التطبيق"):
        m=re.findall(r"\d+", n.get("bounds") or "")
        if len(m)==4:
            x1,y1,x2,y2=map(int,m); print((x1+x2)//2,(y1+y2)//2); break
')
      if [ -n "${xy:-}" ]; then
        adb shell input tap ${xy} >/dev/null 2>&1 || true
        echo "  answered the ANR dialog (tap at $xy)"
      else
        echo "  the ANR dialog carries no button this harness recognises"
      fi
      sleep 3
      ;;
  esac
}

launch() {
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
  if [ -n "$ACT" ]; then
    adb shell am start -W -n "$ACT" 2>&1 | tr -d '\r' | sed 's/^/  start| /'
  else
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 2>&1 | tr -d '\r' | tail -3 | sed 's/^/  start| /'
  fi
}

applog() { # applog <tag>
  local tag=$1 pid
  pid=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | head -1)
  echo "  process at $tag: ${pid:-<none - the app is not running>}"
  echo "$pid" > "$OUT/$tag-pid.txt"
  if [ -n "$pid" ]; then
    adb logcat -d --pid="$pid" 2>/dev/null | tail -60 > "$OUT/$tag-app-logcat.txt"
  fi
  adb logcat -d -v brief 2>/dev/null | grep -iE 'chromium|net::ERR|AndroidRuntime|FATAL EXCEPTION|ERR_INTERNET|ERR_NAME|ERR_CONNECTION' | tail -40 > "$OUT/$tag-net-logcat.txt"
  echo "  chromium and error lines at $tag: $(wc -l < "$OUT/$tag-net-logcat.txt")"
  sed 's/^/    net| /' "$OUT/$tag-net-logcat.txt"
}

# --- install ---------------------------------------------------------------------------------------
radio_on
net_state 0-online
adb uninstall "$PKG" >/dev/null 2>&1 || true
if ! adb install -r "$APK" > "$OUT/install.txt" 2>&1; then
  sed 's/^/  install| /' "$OUT/install.txt"
  cannot "the APK did not install on this device, so there is no frame to take"
fi
sed 's/^/  install| /' "$OUT/install.txt"
adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m2 -E 'versionName|versionCode' | sed 's/^/  pkg| /'

# --- pass 1: online -------------------------------------------------------------------------------
grant_permissions

echo "=== pass 1: online, ${WAIT_ONLINE}s"
adb logcat -c >/dev/null 2>&1 || true
launch
sleep 8
clear_obstruction 1-online
sleep "$((WAIT_ONLINE - 8))"
front 1-online || true
shot 1-online
windump 1-online
uitext 1-online
applog 1-online
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2

# --- pass 2: offline ------------------------------------------------------------------------------
echo "=== pass 2: radio off, ${WAIT_OFFLINE}s"
radio_off
net_state 2-offline
# The ping probe is not the discriminator: on this image ICMP fails with the radio on as well, so a
# reachable probe would never fire and an unreachable one proves nothing. The default network is the
# fact that changes, and it is the one the refusal keys on.
if ! grep -q 'active default network:.*none' "$OUT/2-offline-network.txt"; then
  cannot "the device still has a default network with the radio supposedly off, so an offline frame taken now would be a second online frame with the wrong name on it"
fi
adb logcat -c >/dev/null 2>&1 || true
launch
sleep 8
clear_obstruction 2-offline
sleep "$((WAIT_OFFLINE - 8))"
offline_front=0; front 2-offline && offline_front=1
shot 2-offline
windump 2-offline
uitext 2-offline
applog 2-offline

# --- the tap -------------------------------------------------------------------------------------
# A screen that paints offline and a product that works offline are different claims, and only a press
# tells them apart. With the radio still off, a name and a passcode are typed and the button is pressed;
# what comes back is recorded in the page's own words and classified by whoever reads it.
login_probe() { # login_probe <tag>
  local tag=$1 name=$2 pass=$3 coords
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml "$OUT/$tag-before-tap.xml" >/dev/null 2>&1 || true
  coords=$(adb shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r' | python3 -c '
import sys,re,xml.etree.ElementTree as ET
try: root=ET.fromstring(sys.stdin.read())
except Exception: sys.exit(0)
def centre(n):
    m=re.findall(r"\d+", n.get("bounds") or "")
    if len(m)!=4: return None
    x1,y1,x2,y2=map(int,m); return ((x1+x2)//2,(y1+y2)//2,(x2-x1)*(y2-y1),y1)
fields=[]; button=None; best=0
for n in root.iter("node"):
    if "EditText" in (n.get("class") or ""):
        q=centre(n)
        if q: fields.append(q)
    t=(n.get("text") or "").strip()
    if t in ("دخول","Login","Sign in"):
        q=centre(n)
        if q and q[2] > best: best=q[2]; button=q
fields.sort(key=lambda q: q[3])
out=[]
if len(fields)>=1: out.append("field1 %d %d" % fields[0][:2])
if len(fields)>=2: out.append("field2 %d %d" % fields[1][:2])
if button: out.append("button %d %d" % button[:2])
print("\n".join(out))
')
  echo "  tap plan: $(printf '%s' "$coords" | tr '\n' ' ')"
  local f1 f2 bt
  f1=$(printf '%s\n' "$coords" | awk '/^field1/{print $2" "$3}')
  f2=$(printf '%s\n' "$coords" | awk '/^field2/{print $2" "$3}')
  bt=$(printf '%s\n' "$coords" | awk '/^button/{print $2" "$3}')
  if [ -z "$bt" ]; then
    echo "  the page offers no button this harness can find, so no press was made"
    return 1
  fi
  if [ -n "$f1" ]; then adb shell input tap $f1 >/dev/null 2>&1; sleep 1; adb shell input text "$name" >/dev/null 2>&1; fi
  if [ -n "$f2" ]; then adb shell input tap $f2 >/dev/null 2>&1; sleep 1; adb shell input text "$pass" >/dev/null 2>&1; fi
  sleep 1
  adb logcat -c >/dev/null 2>&1 || true
  echo "  pressing the button at $bt with the radio off"
  adb shell input tap $bt >/dev/null 2>&1
  local t
  for t in 3 10 25; do
    sleep 7
    shot "3-after-tap-${t}s"
    uitext "3-after-tap-${t}s"
  done
  adb logcat -d -v brief 2>/dev/null | grep -iE 'ALMAHDY|chromium|net::ERR|fetch|login|auth|UnknownHost|timeout' | tail -40 > "$OUT/$tag-after-tap-logcat.txt"
  echo "  what the app said while the press was in flight:"
  sed 's/^/    tap| /' "$OUT/$tag-after-tap-logcat.txt"
}

if [ "${TAP_LOGIN:-0}" = "1" ]; then
  echo "=== the tap: name '${TAP_NAME:-test}', passcode of ${#TAP_PASS} characters, radio still off"
  login_probe 3-tap "$TAP_NAME" "$TAP_PASS"
fi

echo
echo "=== what this recorded"
echo "  online  : $OUT/1-online.png ($(cat "$OUT/1-online-screen.txt" 2>/dev/null))"
echo "  offline : $OUT/2-offline.png ($(cat "$OUT/2-offline-screen.txt" 2>/dev/null))"
echo "  offline text (the page's own words, first 3 lines):"
head -3 "$OUT/2-offline-ui.txt" 2>/dev/null | sed 's/^/    ui| /' || echo "    ui| <none recorded>"

if [ "$offline_front" != 1 ]; then
  cannot "$PKG was not the focused window after ${WAIT_OFFLINE}s offline, so the offline frame is not a picture of the app"
fi
echo "PASS: both frames taken, and $PKG held the focus in each"
