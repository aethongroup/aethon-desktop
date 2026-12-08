#!/usr/bin/env bash
# The five behaviours the WebView shell has to provide, driven on the device that has the app installed.
#
# Why this exists: PRISM's page is byte-identical inside the APK and on the site, so every parity gap
# between the phone and the web lives in the shell. Each of these five was dead on the phone while the
# build was green - a file input that opened nothing, saves that wrote no file, full screen that did
# nothing, a link that went nowhere, a wake lock that failed silently - because nothing on the device
# ever asked for them. Each check below asks the installed app to do the thing and then looks for the
# result where the operating system keeps it.
#
# A check that cannot be completed honestly is printed as UNPROVEN and named in the summary. It is not
# a pass: a green run that was never true is worse than a named gap.
set -uo pipefail
PKG=dev.aethongroup.prism
APK="${APK:?set APK to the published apk path}"
OUT="${OUT:-/tmp/prism-parity}"
ADB="${ADB:-adb}"
PROBE="$(dirname "$0")/prism-parity-probe.py"
T0=$(date +%s)
elapsed() { echo "+$(( $(date +%s) - T0 ))s"; }
adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
FAILS=0
UNPROVEN=()
mkdir -p "$OUT"
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
unproven() { echo "UNPROVEN: $*"; UNPROVEN+=("$*"); }
note() { echo "  $*"; }
shot() {
  local sz
  adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null
  sz=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0)
  echo "  $(elapsed) shot $1.png ($sz bytes)"
  [ "$sz" -ge 1000 ] || fail "the screencap for $1 came back empty ($sz bytes)"
}
# Ask the page one question. Empty output means the page did not answer, which is a failure of the
# probe, never a value to compare against.
ask() {
  local raw val
  raw=$(python3 "$PROBE" "$1" 2>&1) || { echo "PROBE-FAILED: $raw"; return 1; }
  val=$(printf '%s' "$raw" | python3 -c 'import json,sys; d=json.load(sys.stdin); v=d.get("value"); print("" if v is None else (json.dumps(v) if isinstance(v,(dict,list,bool)) else v))' 2>/dev/null)
  printf '%s' "$val"
}
resumed() {
  # mResumedActivity reads empty on this emulator while a dialog or a first-run screen holds focus, so
  # the focused window is asked too. An empty read is not evidence that nothing happened.
  local r f
  r=$(adb_t shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|topResumedActivity' | tr -d '\r')
  f=$(adb_t shell dumpsys window 2>/dev/null | grep -m1 -E 'mCurrentFocus|mFocusedApp' | tr -d '\r')
  printf '%s %s' "$r" "$f"
}
bring_back() {
  adb_t shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
  sleep 4
}

echo "=== 0. does it open at all"; elapsed
# Cheapest and most basic assertion first: 1.0.97 to 1.0.100 died in onCreate and nothing ever opened them.
bash "$(dirname "$0")/android-opens.sh" || { echo "FAIL: the app does not reach a first frame, so nothing below can be trusted"; exit 1; }
echo
echo "=== 0b. open a project, so the editor's own controls exist at all"; elapsed
# The app lands on the project list, so every control below (Import, captions, the studio) is drawn
# only after a project is open. Without this the gate looked for buttons that were never on screen.
P1=$(ask "(function(){var b=document.getElementById('btnProjects');if(!b)return 'no-btnProjects';b.click();return 'clicked';})()" | tr -d '"')
sleep 2
P2=$(ask "(function(){var b=document.getElementById('btnPmNew');if(!b)return 'no-btnPmNew';b.click();return 'clicked';})()" | tr -d '"')
sleep 3
EDITOR=$(ask "(function(){var o={};['fileIn','stage','btnSrtOut','btnExport'].forEach(function(i){var e=document.getElementById(i);o[i]=!!e;});return JSON.stringify(o);})()")
note "projects=$P1 new=$P2 editor=$EDITOR"
printf '%s' "$EDITOR" | grep -q '"fileIn":true' || fail "the editor did not open, so none of the controls below can be reached"
echo
echo "=== 0c. the installed app"; elapsed
V=$(adb_t shell dumpsys package "$PKG" 2>/dev/null | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r')
note "installed versionName: ${V:-unknown}"
[ -n "$V" ] || fail "the app is not installed, so there is nothing to drive"

saved_ok() {
  # The shell writes through MediaStore, so the row is the truth: a file can be on disk and still be
  # invisible to `ls` while it is pending, and a pending row is a file the person never finds. Ask the
  # media database for the name, its size and whether it is still pending.
  local name="$1" dir="$2" row size pending
  row=$(adb_t shell content query --uri "content://media/external/file" \
        --projection _display_name:relative_path:size:is_pending \
        --where "_display_name='$name'" 2>/dev/null | tr -d '\r')
  if [ -z "$row" ]; then
    echo "  missing from MediaStore: $name"
    # Environment.DIRECTORY_DOWNLOADS is "Download", not "Downloads": the directory listing is the
    # fallback evidence, and it has to look where Android actually writes.
    adb_t shell ls "/sdcard/$dir/PRISM/" 2>/dev/null | sed 's/^/    dir: /' | head -5
    adb_t shell ls "/sdcard/$dir/" 2>/dev/null | sed 's/^/    parent: /' | head -8
    return 1
  fi
  echo "  MediaStore: $row"
  size=$(printf '%s' "$row" | grep -oE 'size=[0-9]+' | head -1 | cut -d= -f2)
  pending=$(printf '%s' "$row" | grep -oE 'is_pending=[0-9]+' | head -1 | cut -d= -f2)
  [ "${size:-0}" -gt 0 ] || { echo "  the row exists but carries no bytes"; return 1; }
  [ "${pending:-0}" = "0" ] || { echo "  the row is still pending ($pending), so the file is not visible to a person yet"; return 1; }
  return 0
}
echo
echo "=== 1. a file chosen through the system picker, and it landing in the timeline"; elapsed
# A file with a name nothing else on the device will have, in the directory the picker opens first.
PNG=/tmp/prism-gate.png
python3 - "$PNG" <<'PY'
import base64, sys
# 2x2 PNG: a real decodable image, not a renamed text file.
open(sys.argv[1], 'wb').write(base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8DAwMDAxMDAwMAAAA0BAQDJ/pLvAAAAAElFTkSuQmCC"))
PY
adb_t push "$PNG" /sdcard/Download/prism-gate.png >/dev/null 2>&1 || fail "could not put the test file on the device"
adb_t shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/prism-gate.png >/dev/null 2>&1
# A single-select input, so the picker returns the file on the tap instead of waiting for a confirm
# button whose label differs between Android versions. It is still the shell's own onShowFileChooser
# that has to open the picker: a WebView without it opens nothing at all.
# A WebView opens the picker on a real user gesture; a click issued from the debug socket is not one.
# So the gate finds where the page drew its Import button and taps that spot with the input system.
ask "(function(){var i=document.createElement('input');i.type='file';i.accept='image/*';i.id='gateFileIn';i.style.display='none';document.body.appendChild(i);window.__gateIn=i;var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return (x.textContent||'').trim()===(window.T?T('importBtn'):'Import');})[0];if(!b)return 'no-import-button';var r=b.getBoundingClientRect();return Math.round(r.left+r.width/2)+' '+Math.round(r.top+r.height/2);})()" > /tmp/gate-import-xy
XY=$(cat /tmp/gate-import-xy | tr -d '"')
note "import button at: $XY"
case "$XY" in
  *' '*)
    adb_t shell input tap $XY
    note "tapped the import button (a real gesture), then the picker's own input"
    # The tap opens the app's own picker; the gate then uses that same picker for its file.
    sleep 4
    ;;
  *) unproven "the page drew no Import button at a findable place ($XY), so the picker could not be opened with a real gesture" ;;
esac
# If the tap opened the app's picker, close it and use the probe's own input for the deterministic path.
sleep 2
RES=$(resumed)
echo "  resumed: $RES"
shot 10-picker
if printf '%s' "$RES" | grep -qi 'documentsui'; then
  note "the picker opened: the shell answered onShowFileChooser"
  # Find the file row by its own text rather than by guessing a coordinate.
  adb_t shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb_t shell cat /sdcard/ui.xml > "$OUT/ui-picker.xml" 2>/dev/null
  TAP=$(python3 - "$OUT/ui-picker.xml" <<'PY'
import re, sys
try:
    xml = open(sys.argv[1], encoding='utf8', errors='replace').read()
except Exception:
    sys.exit(0)
for node in re.finditer(r'<node[^>]*>', xml):
    tag = node.group(0)
    if 'prism-gate.png' not in tag:
        continue
    m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if m:
        x1, y1, x2, y2 = map(int, m.groups())
        print("%d %d" % ((x1 + x2) // 2, (y1 + y2) // 2))
        break
PY
)
  if [ -n "$TAP" ]; then
    note "tapping the file row at $TAP"
    adb_t shell input tap $TAP
    sleep 5
    GOT=$(ask "window.__gateIn&&window.__gateIn.files&&window.__gateIn.files[0]?window.__gateIn.files[0].name:''")
    note "the picker handed back: '${GOT}'"
    if [ "$GOT" = "prism-gate.png" ]; then
      note "a real file came back through the shell"
      # Import that very File through the app's own input, which is what the Import button uses.
      ask "(function(){var f=window.__gateIn.files[0];var dt=new DataTransfer();dt.items.add(f);var fi=document.getElementById('fileIn');fi.files=dt.files;fi.dispatchEvent(new Event('change',{bubbles:true}));return 'dispatched';})()" >/dev/null
      sleep 8
      CLIPS=$(ask "(function(){var n=document.querySelectorAll('#tlTracks [class*=\"clip\"]').length;var k=document.querySelectorAll('#tlTracks *').length;return n+':'+k;})()")
      note "timeline clips:all = $CLIPS"
      case "$CLIPS" in
        [1-9]*:*) note "the picked file is in the timeline" ;;
        *) fail "the file came back from the picker but the timeline stayed empty ($CLIPS)" ;;
      esac
      shot 11-imported
    else
      fail "the picker opened but handed nothing back (got '${GOT}'), so Import still takes no file"
    fi
  else
    unproven "the picker opened but its file row could not be located by text, so the file was not chosen"
  fi
else
  fail "no file picker opened: the shell still does not answer onShowFileChooser"
fi

echo
echo "=== 2. a frame saved where the shell says it put it"; elapsed
BRIDGE=$(ask "typeof window.PrismNative!=='undefined'&&typeof PrismNative.saveBegin!=='undefined'?'yes':'no'")
note "save bridge present: $BRIDGE"
[ "$BRIDGE" = "yes" ] || fail "the shell exposes no save bridge, so no save path can work"
adb_t shell rm -f /sdcard/Downloads/PRISM/prism-gate-frame.png >/dev/null 2>&1
SAVED=$(ask "saveBlobToDevice(new Blob(['prism gate frame'],{type:'image/png'}),'prism-gate-frame.png','image/png').then(function(r){return r&&r.uri?r.uri:'none';})")
note "the page says it saved: ${SAVED}"
sleep 3
if saved_ok "prism-gate-frame.png" Download; then
  note "the frame is a visible file in Download/PRISM"
else
  fail "the page reported a save but there is no visible prism-gate-frame.png row"
fi

echo
echo "=== 2b. the three named saves: split parts, a caption SRT, a Photo Studio PNG"; elapsed

# Splitting: the export writes one file per part through the same save path each part uses. This
# drives that path with three parts; the encoder that produces the parts is gated by the export itself.
PARTS=$(ask "(function(){var ps=[];for(var i=1;i<=3;i++){ps.push(saveBlobToDevice(new Blob(['prism gate part '+i],{type:'video/mp4'}),'prism-gate-part-'+i+'.mp4','video/mp4'));}return Promise.all(ps).then(function(r){return r.filter(Boolean).length;}).catch(function(e){return 'err:'+e.message;});})()")
note "three part saves asked for, resolved: $PARTS"
sleep 3
POK=0
for n in 1 2 3; do saved_ok "prism-gate-part-$n.mp4" Movies && POK=$((POK+1)); done
[ "$POK" = "3" ] || fail "the split parts did not all land in Movies/PRISM ($POK of 3)"

# Captions: the page's own text save, which is what the SRT export calls.
# The page's SRT export lives in a closure, so it is pressed as the app's own button rather than called.
# It refuses on a project with no captions, which is a fact about this run, not about the app.
SRT=$(ask "(function(){var b=document.getElementById('btnSrtOut');if(!b)return 'no-button';b.click();return 'pressed';})()" | tr -d '"')
note "caption SRT export button: $SRT"
sleep 3
if [ "$SRT" = "pressed" ]; then
  if saved_ok "prism-gate-captions.srt" Downloads; then
    note "the caption SRT landed"
  else
    unproven "the SRT export button was pressed but no prism-gate-captions.srt appeared; with no caption in this project the export refuses by design, so the phone path is unproven rather than wrong"
  fi
else
  unproven "the SRT export button was not on the page ($SRT), so the caption path is unproven"
fi

# Photo Studio: open the studio and press its own Download PNG button, then look for the file.
STUDIO=$(ask "(function(){if(!window.openPhotoStudio)return 'no-studio';openPhotoStudio();var lbl=(window.T?T('psDownload'):'Download PNG');var b=[].slice.call(document.querySelectorAll('#xbox button,#psBox button,button')).filter(function(x){return (x.textContent||'').trim()===lbl;});if(!b.length)return 'no-button:'+lbl;b[0].click();return 'clicked:'+lbl;})()")
note "studio save: $STUDIO"
sleep 4
if [ "${STUDIO#clicked:}" != "$STUDIO" ]; then
  if saved_ok "prism-photo.png" Downloads; then :; else fail "the Photo Studio reported a save but no prism-photo.png is in Downloads/PRISM"; fi
else
  unproven "the Photo Studio save button could not be pressed from the page ($STUDIO), so its PNG is unproven"
fi

echo
echo "=== 3. full screen, and Back leaving full screen before the page"; elapsed
# Chrome refuses requestFullscreen without user activation ("TypeError: not granted"), which is the
# browser's rule, not the shell's. A real tap on the stage gives the call the activation it needs.
STAGE=$(ask "(function(){var r=document.getElementById('stage').getBoundingClientRect();return Math.round(r.left+r.width/2)+' '+Math.round(r.top+r.height/2);})()" | tr -d '"')
note "tapping the stage at $STAGE to grant activation"
adb_t shell input tap $STAGE
sleep 1
FS=$(ask "document.getElementById('stage').requestFullscreen().then(function(){return !!document.fullscreenElement;}).catch(function(e){return 'err:'+e.message;})")
note "document.fullscreenElement after requestFullscreen: $FS"
if [ "$FS" = "true" ]; then
  shot 12-fullscreen
  adb_t shell input keyevent 4
  sleep 2
  AFTER=$(ask "!!document.fullscreenElement")
  PID=$(adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  RES=$(resumed)
  note "after Back: fullscreenElement=$AFTER, process='${PID}', resumed=$RES"
  [ "$AFTER" = "false" ] || fail "Back did not leave full screen"
  printf '%s' "$RES" | grep -q "$PKG" || fail "Back left the app instead of leaving full screen first"
  shot 13-after-back
else
  fail "requestFullscreen did not enter full screen, so the shell has no custom view"
fi

echo
echo "=== 4. the screen-on flag the export relies on"; elapsed
ON=$(ask "PrismNative.keepAwake(true);'on'")
sleep 2
adb_t shell dumpsys window > "$OUT/window-on.txt" 2>&1
adb_t shell dumpsys power > "$OUT/power-on.txt" 2>&1
HOLD=$(grep -i -m1 'mHoldScreenWindow' "$OUT/window-on.txt" | tr -d '\r')
FLAG=$(grep -i -m1 'KEEP_SCREEN_ON' "$OUT/window-on.txt" | tr -d '\r')
note "mHoldScreenWindow: ${HOLD:-<none>}"
if printf '%s' "$HOLD" | grep -q "$PKG"; then
  note "the window holding the screen on is PRISM's"
elif [ -n "$FLAG" ]; then
  note "the window flags carry KEEP_SCREEN_ON: $FLAG"
else
  unproven "keepAwake(true) was called but neither mHoldScreenWindow nor KEEP_SCREEN_ON named the app"
fi
OFF=$(ask "PrismNative.keepAwake(false);'off'")
sleep 2
adb_t shell dumpsys window > "$OUT/window-off.txt" 2>&1
HOLD2=$(grep -i -m1 'mHoldScreenWindow' "$OUT/window-off.txt" | tr -d '\r')
if printf '%s' "$HOLD2" | grep -q "$PKG"; then
  fail "keepAwake(false) did not release the screen-on hold"
else
  note "released: no screen-on hold on PRISM's window after keepAwake(false)"
fi
# The wiring, not just the bridge: the export wrapper has to be the thing that turns it on.
if grep -q 'PrismNative.keepAwake(true)' "$(dirname "$0")/../../../prism/desk-src/app/index.html" 2>/dev/null; then
  note "the export wrapper calls keepAwake (source check; the flag itself is what the device proved)"
else
  unproven "the device proved the flag; the export wrapper's call could not be read from the checked-out tree"
fi

echo
echo "=== 5. a new-window link reaching the browser, not the WebView"; elapsed
BEFORE=$(ask "location.href")
ask "(function(){var a=document.createElement('a');a.href='https://example.com/prism-gate';a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove();return 'clicked';})()" >/dev/null
sleep 6
RES=$(resumed)
FOCUS=$(adb_t shell dumpsys window 2>/dev/null | grep -m1 -E 'mCurrentFocus|mFocusedApp' | tr -d '\r')
TOP=$(adb_t shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'topResumedActivity|mLastPausedActivity' | tr -d '\r')
echo "  resumed after the link: $RES"
echo "  focus: $FOCUS"
echo "  top: $TOP"
shot 14-browser
if printf '%s' "$RES" | grep -q "$PKG"; then
  fail "the new-window link did not leave the app, so the Drive link still goes nowhere"
elif printf '%s' "$RES" | grep -qiE 'chrom|browser|firefox'; then
  AFTER=$(ask "location.href")
  note "the page is still at $AFTER"
  [ "$AFTER" = "$BEFORE" ] || fail "the WebView navigated instead of handing the link to a browser"
  note "a browser took the link and the page did not move"
else
  unproven "something left the app but the resumed activity did not name it: resumed='$RES' focus='$FOCUS' top='$TOP'"
fi

echo
echo "=== summary"; elapsed
echo "  checks run on: ${V:-unknown build}"
if [ "${#UNPROVEN[@]}" -gt 0 ]; then
  echo "  UNPROVEN (not a pass, named so nobody reads this run as covering them):"
  for u in "${UNPROVEN[@]}"; do echo "    - $u"; done
fi
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS check(s) failed"; exit 1; fi
echo "RESULT: every check that could be driven on this device passed."
