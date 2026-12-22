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
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of python3 without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }
ADB=${ADB:-adb}
# One case per refusal below, through this script's own entry point. A refusal that has never fired is the
# same blindness as a reading that cannot look: nobody knows whether it fires, what it prints, or whether it
# would fire for the wrong reason. The stubs are the device and the APK, so the cases need neither.
selftest() {
  local T FIX FAILS=0 CASES=0 name want rc out
  T=$(mktemp -d) || { echo "COULD-NOT-RUN: no temporary directory"; return 3; }
  FIX="$(dirname "${BASH_SOURCE[0]}")/../android/self-update/alhayat/AlHayat-2.5.0-vc16.apk"
  if [ ! -f "$FIX" ]; then
    echo "COULD-NOT-RUN: the fixture APK is not at $FIX, so the two refusals that need a real package name cannot be made to fire"
    rm -rf "$T"; return 3
  fi
  printf 'not an apk\n' > "$T/text.apk"
  cat > "$T/adb" <<'STUB'
#!/usr/bin/env bash
args="$*"
case "$args" in
  "install -r"*) cat "$ADB_INSTALL" 2>/dev/null; exit 0 ;;
  *resolve-activity*) cat "$ADB_ACT" 2>/dev/null; exit 0 ;;
  *dumpsys*) printf 'versionName=1.10.38\r\n'; exit 0 ;;
  *) exit 0 ;;
esac
STUB
  chmod +x "$T/adb"
  case_run() { # name want-phrase install-output activity-output -- <args...>
    name="$1"; want="$2"; local inst="$3" act="$4"; shift 4
    CASES=$((CASES+1))
    printf '%s\n' "$inst" > "$T/install.txt"
    printf '%s\n' "$act" > "$T/act.txt"
    out=$(ADB="$T/adb" ADB_INSTALL="$T/install.txt" ADB_ACT="$T/act.txt" bash "${BASH_SOURCE[0]}" "$@" 2>&1)
    rc=$?
    if [ "$rc" -ne 3 ]; then
      echo "FAIL: $name - exit $rc, wanted 3 (the refusal did not fire)"; printf '%s\n' "$out" | sed 's/^/    /' | tail -4; FAILS=$((FAILS+1)); return
    fi
    case "$out" in
      *"$want"*) echo "PASS: $name (exit 3, said \"$want\")" ;;
      *) echo "FAIL: $name - exit 3 was right and the sentence was not: wanted \"$want\""; printf '%s\n' "$out" | sed 's/^/    /' | tail -4; FAILS=$((FAILS+1)) ;;
    esac
  }
  case_run "no APK at the path given"            "no APK at"                       "" "" --apk "$T/nope.apk" --out "$T/o1"
  case_run "no --out directory"                  "no --out directory"              "" "" --apk "$FIX"
  case_run "an APK whose package cannot be read" "could not read a package name"   "" "" --apk "$T/text.apk" --out "$T/o3"
  case_run "the older build does not install"    "the older build did not install" "Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE]" "" --apk "$FIX" --out "$T/o4"
  case_run "the package resolves no activity"    "resolves no launchable activity" "Success" "" --apk "$FIX" --out "$T/o5"
  rm -rf "$T"
  echo
  if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS of $CASES refusals did not fire as they say they do"; return 1; fi
  echo "PASS: all $CASES refusals fire, each with the sentence it prints"
  return 0
}

APK=""; OUT=""; SETTLE=6; TAPS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    --settle) SETTLE="$2"; shift 2 ;;
    --tap-text) TAPS+=("$2"); shift 2 ;;
    --tap-xy) TAPS+=("xy:$2"); shift 2 ;;
    --tap-key) TAPS+=("key:$2"); shift 2 ;;
    --selftest) selftest; exit $? ;;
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

# Install-unknown-apps, granted here because here is where the package exists. The step script grants it
# before this runs, and on a fresh emulator that grant has nothing to attach to: "Error: No UID for
# com.datum.alhayat in user 0". Run 49069985902 then walked the app's offer correctly - the sheet read "A
# newer version is out: 2.7.5 . 1.3 MB / You have 2.7.4", the download started - and stopped on Android's
# "Allow from this source" screen, whose switch the accessibility tree does not expose, so the run could
# not tell whether it had been flipped. A permission on a throwaway emulator, never on a person's phone,
# and every report that claims a proven update says so in those words.
PERM=$($ADB shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow 2>&1 | tr -d '\r' || true)
if printf '%s' "$PERM" | grep -qi 'error\|exception\|denied'; then
  echo "install permission: the grant after install failed - ${PERM:-no output}; the run will have to reach the Settings switch, and the tree does not expose its state"
else
  echo "install permission: granted REQUEST_INSTALL_PACKAGES to $PKG after the install, on this emulator only - $($ADB shell appops get "$PKG" REQUEST_INSTALL_PACKAGES 2>/dev/null | tr -d '\r')"
fi

# The notification the app posts after an update needs POST_NOTIFICATIONS, and the app asks for it on first
# launch - which, in this harness, is a launch of the OLD build, before the ask existed. So the grant is made
# here the way a person makes it, and on this emulator only, exactly as REQUEST_INSTALL_PACKAGES is above.
# Without it the receiver fires and the notice is dropped by the platform, which is what run 49426097896 showed:
# "Start proc ... AfterUpdateReceiver" then "Abort background activity starts", and no notice in the shade.
NOTIF=$($ADB shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS 2>&1 | tr -d '\r' || true)
case "$NOTIF" in
  *Error*|*Exception*|*denied*) echo "notification permission: the grant did not take - ${NOTIF:-no output}; the post-update notice cannot be measured in this run" ;;
  *) echo "notification permission: granted POST_NOTIFICATIONS to $PKG, on this emulator only - $($ADB shell dumpsys package "$PKG" 2>/dev/null | grep -m1 -o 'android.permission.POST_NOTIFICATIONS: granted=[a-z]*' | tr -d '\r')" ;;
esac

ACT=$($ADB shell cmd package resolve-activity --brief "$PKG" 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || cannot "the device resolves no launchable activity for $PKG"
# Android's immersive-mode cling covers the app on the first launch that goes full screen: run 49349580768
# opened 1.10.38 and the dump read "Viewing full screen / To exit, swipe down from the top. / GOT IT" - the
# system's own dialog, with the app's page behind it. A tap aimed at the app then lands on the cling, and the
# harness reports that the updater was never driven, which is true but is about the instrument. The device
# setup the control gate already uses marks the confirmation as done, so the cling never appears here either.
$ADB shell settings put secure immersive_mode_confirmations confirmed >/dev/null 2>&1 || true
$ADB shell am start -W -n "$ACT" >/dev/null 2>&1
sleep "$SETTLE"

# Reading the tree, with the reason kept. uiautomator dump fails on this app's menu sheet often enough that
# a single attempt turns "the read failed" into "the row is not there": run 49069229664 tapped 'App update'
# against a tree that had just printed the row as [42,711][1042,847] 'App update \u00b7 1.3 MB', got an
# empty file, and reported "no node on screen carries that text". Three attempts, each to a fresh file, and
# the dump's own error printed when all three fail.
dump_tree() {  # <remote> <local> -> 0 if a parseable tree was written
  local remote="$1" local_="$2" err="" attempt
  $ADB shell rm -f "$remote" >/dev/null 2>&1 || true
  for attempt in 1 2 3; do
    err=$($ADB shell uiautomator dump "$remote" 2>&1 | tr -d '\r' || true)
    $ADB pull "$remote" "$local_" >/dev/null 2>&1 || true
    if [ -s "$local_" ] && python3 -c 'import sys,xml.etree.ElementTree as ET; ET.parse(sys.argv[1])' "$local_" 2>/dev/null; then
      [ "$attempt" -gt 1 ] && echo "    tree read on attempt $attempt"
      return 0
    fi
    sleep 2
  done
  echo "    the tree could not be read after 3 attempts: ${err:-uiautomator said nothing}"
  return 1
}

stage=0
snap() {  # <label>
  local label="$1"
  stage=$((stage+1))
  local n="$(printf '%02d' "$stage")-$label"
  $ADB exec-out screencap -p > "$OUT/$n.png" 2>/dev/null || true
  echo "--- $n"
  if dump_tree "/sdcard/ui-$n.xml" "$OUT/$n.xml"; then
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
  # A fresh read first. If it will not come, the most recent tree that did is used and named, because the
  # screen did not change between that snap and this tap and a bounds list from two seconds ago is still the
  # screen's. Tapping from a tree of unknown age is worse than not tapping, so nothing older than the last
  # snap is ever used, and the file is printed so a wrong tap can be traced to the reading it came from.
  FROM=""
  if dump_tree /sdcard/ui-cur.xml "$OUT/_cur.xml"; then
    FROM="$OUT/_cur.xml"
  else
    FROM=$(ls -1t "$OUT"/*.xml 2>/dev/null | grep -v '/_cur\.xml$' | while read -r f; do [ -s "$f" ] && { echo "$f"; break; }; done)
    if [ -n "$FROM" ]; then
      echo "--- tap '$want': the fresh read failed, so the bounds come from $(basename "$FROM")"
    else
      echo "--- tap '$want': no tree has been read yet, so the tap was not attempted"
      snap "after-unreadable-$(echo "$want" | tr -c 'a-zA-Z0-9' '-')"
      continue
    fi
  fi
  BOUNDS=$(python3 - "$FROM" "$want" <<'PY'
import sys, re, xml.etree.ElementTree as ET
path, want = sys.argv[1], sys.argv[2]
try:
    root = ET.parse(path).getroot()
except Exception:
    sys.exit(0)
# Case-insensitive, and a control before a sentence. Android draws its own dialog buttons in capitals -
# the package installer's is 'UPDATE', not 'Update' - so a case-sensitive match reported "no node on
# screen carries that text" for a screen that was showing the button, which is how run 49070809048 ended
# one tap short of the install. Matching without case alone would then pick the sentence "Do you want to
# update this app?" because it comes first and also contains the word, so the candidates are ordered:
# a clickable node first, then the shortest text, which is the control rather than the prose about it.
hits = []
for node in root.iter("node"):
    hay = ((node.get("text") or "") + " " + (node.get("content-desc") or "")).strip()
    if want.lower() in hay.lower():
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if not m:
            continue
        x1, y1, x2, y2 = map(int, m.groups())
        if x2 <= x1 or y2 <= y1:
            continue
        hits.append((0 if node.get("clickable") == "true" else 1, len(hay), (x1+x2)//2, (y1+y2)//2, hay))
hits.sort()
if hits:
    print(f"{hits[0][2]} {hits[0][3]}")
    if len(hits) > 1:
        print(f"    {len(hits)} node(s) matched '{want}'; tapped the {'control' if hits[0][0]==0 else 'first text'}: {hits[0][4][:60]!r}", file=sys.stderr)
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
# The page's own log, kept because the screen cannot say why it changed. On 14 December the update card was
# on the tree with an Update button on it, and four seconds later the tap found nothing and the next dump was
# the splash screen: something reloaded the page, and a screenshot cannot name it. The app writes every OTA
# event through console.log (otaNote), which the WebView forwards to logcat under the chromium tag, so the
# console lines are pulled out here and kept beside the frames.
# Whether the notice actually reached the shade, asked of the system rather than inferred from a log line:
# the update proof exists to show that a person is told, and "no line in logcat" is not the same answer as
# "not in the shade".
$ADB shell dumpsys notification --noredact 2>/dev/null | grep -iE 'pkg=com.aethon.lucid|android.title=|android.text=' > "$OUT/notifications.txt" 2>/dev/null || true
if [ -s "$OUT/notifications.txt" ]; then
  echo "notifications: the app has $(grep -ci 'pkg=com.aethon.lucid' "$OUT/notifications.txt") notification record(s) in the shade"
  grep -iE 'android.title=|android.text=' "$OUT/notifications.txt" | head -4 | sed 's/^/  /'
else
  echo "notifications: no notification record for the app was found in the shade"
fi
$ADB logcat -d -t 6000 > "$OUT/logcat.txt" 2>/dev/null || true
if [ -s "$OUT/logcat.txt" ]; then
  grep -iE 'chromium|console' "$OUT/logcat.txt" > "$OUT/console.txt" 2>/dev/null || true
  echo "console: $(wc -l < "$OUT/console.txt" 2>/dev/null || echo 0) line(s) kept in console.txt"
  grep -oiE 'ota[A-Za-z]*[^"]{0,120}' "$OUT/console.txt" 2>/dev/null | head -12 | sed 's/^/  /' || true
else
  echo "console: logcat could not be read, so nothing about what the page did is kept"
fi
echo "wrote $(ls -1 "$OUT" | wc -l) file(s) to $OUT"
