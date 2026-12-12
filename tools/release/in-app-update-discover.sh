#!/usr/bin/env bash
# What the app's own updater looks like on the glass, so the proof can be written against it.
#
# An in-app update is not an adb install: the app has to notice the newer release, offer it, download it,
# check the digest, and hand it to the installer. Every one of those is a screen with a control on it, and a
# proof that taps guessed coordinates measures the guess. So this installs the older build, opens it, and at
# each stage dumps the accessibility tree and a screenshot with the nodes' text and bounds printed.
#
# usage: in-app-update-discover.sh --apk FILE --out DIR [--settle SECONDS] [--tap-text TEXT] [--tap-xy X,Y] [--tap-key KEYCODE]...
# Exit 0 if the app was installed, launched and the tree was read at least once; 3 if it could not be.
set -uo pipefail
ADB=${ADB:-adb}
APK=""; OUT=""; SETTLE=6; TAPS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    --settle) SETTLE="$2"; shift 2 ;;
    --tap-text) TAPS+=("$2"); shift 2 ;;
    --tap-xy) TAPS+=("xy:$2"); shift 2 ;;
    --tap-key) TAPS+=("key:$2"); shift 2 ;;
    *) echo "unknown argument: $1"; exit 3 ;;
  esac
done
cannot() { echo "COULD-NOT-RUN: $*"; exit 3; }
[ -f "$APK" ] || cannot "no APK at $APK"
[ -n "$OUT" ] || cannot "no --out directory, so there would be nowhere to keep what was read"
mkdir -p "$OUT"

PKG=$(python3 "$(dirname "${BASH_SOURCE[0]}")/apk-manifest.py" "$APK" 2>/dev/null | awk '$1=="package"{print $2}')
[ -n "$PKG" ] || cannot "could not read a package name out of $APK"
echo "package: $PKG"

$ADB shell pm path "$PKG" >/dev/null 2>&1 && $ADB uninstall "$PKG" >/dev/null 2>&1
OUT_I=$($ADB install -r "$APK" 2>&1); echo "$OUT_I" | tail -2
echo "$OUT_I" | grep -q Success || cannot "the older build did not install: $(echo "$OUT_I" | tail -1)"

ver() { $ADB shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | awk -F= '/versionName=/{print $2; exit}'; }
echo "installed versionName: $(ver)"

ACT=$($ADB shell cmd package resolve-activity --brief "$PKG" 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || cannot "the device resolves no launchable activity for $PKG"
$ADB shell am start -W -n "$ACT" >/dev/null 2>&1
sleep "$SETTLE"

stage=0
snap() {  # <label>
  local label="$1"
  stage=$((stage+1))
  local n="$(printf '%02d' "$stage")-$label"
  $ADB shell uiautomator dump "/sdcard/ui-$n.xml" >/dev/null 2>&1
  $ADB pull "/sdcard/ui-$n.xml" "$OUT/$n.xml" >/dev/null 2>&1 || true
  $ADB exec-out screencap -p > "$OUT/$n.png" 2>/dev/null || true
  echo "--- $n"
  if [ -s "$OUT/$n.xml" ]; then
    python3 - "$OUT/$n.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
for node in root.iter("node"):
    t = (node.get("text") or "").strip()
    d = (node.get("content-desc") or "").strip()
    if not (t or d):
        continue
    b = node.get("bounds", "")
    print(f"    [{node.get('class','').split('.')[-1]}] {b} text={t!r} desc={d!r} clickable={node.get('clickable')}")
PY
  else
    echo "    the accessibility tree could not be read at this stage"
  fi
}

snap "opened"

# Tap by visible text, one stage at a time, re-reading the tree after each: this is discovery, not a proof,
# so it prints what happened rather than asserting an outcome.
for want in "${TAPS[@]:-}"; do
  [ -n "$want" ] || continue
  # A WebView exposes one opaque node and no text (Al-Hayat's tree is a single android.webkit.WebView with
  # NAF=true), so a text tap cannot work there at all. The coordinates then come from the screenshot, and
  # they are given in device pixels - the screenshot is scaled, the tap is not.
  case "$want" in
    key:*)
      # A key event, because some screens cannot be left by tapping: Android's "Install unknown apps" page
      # is a Settings activity sitting over the app, and after the switch is flipped the install intent does
      # not re-fire on its own. Run 48980994287 granted the permission there and then tapped "Install" on the
      # Settings page, which hit nothing - the frame after it still shows the Settings screen with the switch
      # on. Back returns to the app, where the sheet is still open and its button can be pressed again.
      KEY="${want#key:}"
      case "$KEY" in ''|*[!a-zA-Z0-9_]*) echo "--- key '$KEY': not a key name, refusing"; snap "bad-key"; continue ;; esac
      echo "--- key $KEY"
      $ADB shell input keyevent "$KEY"
      sleep "$SETTLE"
      snap "after-key-$KEY"
      continue ;;
    xy:*)
      coords="${want#xy:}"
      # `input tap` takes two arguments, not one: "537,315" is a single argument the shell hands over as
      # text, and adb rejects it silently - which is what the first corrected attempt did, tapping nothing.
      X="${coords%%,*}"; Y="${coords##*,}"
      case "$X$Y" in *[!0-9]*) echo "--- tap at device coordinates $coords: not two numbers, refusing"; snap "bad-coords"; continue ;; esac
      echo "--- tap at device coordinates $X $Y"
      # The frame at the instant of the tap, kept beside the result: a tap that missed and a control that
      # refused look identical afterwards, and only the frame before and after tells them apart.
      $ADB exec-out screencap -p > "$OUT/tap-$(echo "$coords" | tr ',' '-')-before.png" 2>/dev/null || true
      $ADB shell input tap "$X" "$Y"
      sleep "$SETTLE"
      snap "after-xy-$(echo "$coords" | tr ',' '-')"
      continue ;;
  esac
  $ADB shell uiautomator dump /sdcard/ui-cur.xml >/dev/null 2>&1
  $ADB pull /sdcard/ui-cur.xml "$OUT/_cur.xml" >/dev/null 2>&1 || true
  BOUNDS=$(python3 - "$OUT/_cur.xml" "$want" <<'PY'
import sys, re, xml.etree.ElementTree as ET
path, want = sys.argv[1], sys.argv[2]
try:
    root = ET.parse(path).getroot()
except Exception:
    sys.exit(0)
for node in root.iter("node"):
    hay = (node.get("text") or "") + " " + (node.get("content-desc") or "")
    if want in hay:
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if m:
            x1, y1, x2, y2 = map(int, m.groups())
            print(f"{(x1+x2)//2} {(y1+y2)//2}")
            break
PY
)
  if [ -z "$BOUNDS" ]; then
    echo "--- tap '$want': no node on screen carries that text"
    snap "after-missing-$(echo "$want" | tr -c 'a-zA-Z0-9' '-')"
    continue
  fi
  echo "--- tap '$want' at $BOUNDS"
  $ADB shell input tap $BOUNDS
  sleep "$SETTLE"
  snap "after-$(echo "$want" | tr -c 'a-zA-Z0-9' '-')"
done

echo "installed versionName at the end: $(ver)"
echo "wrote $(ls -1 "$OUT" | wc -l) file(s) to $OUT"
