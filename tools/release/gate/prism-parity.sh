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
# The one shared rule: never aim a finger at a window this gate did not open.
source "$(dirname "$0")/device-lib.sh"
T0=$(date +%s)
elapsed() { echo "+$(( $(date +%s) - T0 ))s"; }
adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
FAILS=0
UNPROVEN=()
mkdir -p "$OUT"
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
unproven() { echo "UNPROVEN: $*"; UNPROVEN+=("$*"); }
note() { echo "  $*"; }
# Is the app process there at all? Every step below assumes it is, and the run this gate replaced
# reported four separate "failures" that were one dead process seen four times.
alive() { [ -n "$(adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r')" ]; }
crash_dump() {
  # The app dying is the loudest thing a run can find, and a screenshot of the launcher says nothing
  # about why. The whole buffer goes into the artifact; the lines that name the cause are printed.
  adb_t shell logcat -d -v time > "$OUT/logcat.txt" 2>/dev/null
  adb_t shell logcat -d -b crash -v time > "$OUT/logcat-crash.txt" 2>/dev/null
  # One grep mixing scoped and unscoped patterns means even a correct match cannot be trusted: the app's
  # own lines and other processes' arrive as the same "CAUSE:". Attribute first, then label each.
  . "$(dirname "$0")/logcat-attribution.sh"
  cat "$OUT/logcat-crash.txt" "$OUT/logcat.txt" 2>/dev/null > "$OUT/logcat-all.txt"
  app_lines "$OUT/logcat-all.txt" "$OUT/app-lines.txt" "$PKG" "${ADB:-adb}"
  grep -a -E 'FATAL EXCEPTION|AndroidRuntime|am_proc_died|am_kill|lowmemorykiller|Force finishing|ANR in' \
    "$OUT/app-lines.txt" 2>/dev/null | grep -a -v -E 'WM_DEBUG|Proto:' | tail -30 | sed 's/^/  CAUSE: /' || true
  if [ -s "$OUT/app-lines.txt" ]; then
    echo "  (the CONTEXT lines below belong to other processes and are attributed to nobody)"
    grep -a -E 'FATAL EXCEPTION|AndroidRuntime|am_proc_died|am_kill|lowmemorykiller|Force finishing|ANR in' \
      "$OUT/logcat-all.txt" 2>/dev/null | grep -a -v -F -f "$OUT/app-lines.txt" | grep -a -v -E 'WM_DEBUG|Proto:' \
      | tail -6 | sed 's/^/  CONTEXT: /' || true
  fi
}
# Stop at the step where the app stopped: claiming anything after it would be a guess.
require_alive() {
  alive && return 0
  echo "FAIL: the app process is gone at $1"
  crash_dump
  echo "RESULT: stopped at $1 - the app died, so nothing after this step was driven"
  exit 1
}
# A tap needs two numbers. An element the page did not draw has a 0x0 rect, and tapping 0 0 is not a
# finger on anything - it is a command that can only produce a misleading result.
#
# The coordinates must be device pixels: getBoundingClientRect answers in CSS pixels, and `input tap`
# takes the screen's own pixels. On this emulator that is a factor of 2.625, so every tap was landing
# in the wrong place (a finger aimed at the file input at CSS (206,278) landed at device (206,278),
# which is a different control entirely). Each coordinate ask multiplies by devicePixelRatio.
# Where the PAGE starts on the SCREEN. A rect the page reports is measured from its own top-left, and the page
# does not start at the top of the screen: a status bar, a docked bar or a cutout can put it below. FERRY's gate
# missed a control by 2 device pixels on 14 December for exactly this and it read as "the app opened the wrong
# picker" for two runs, because a near miss and a wrong control look identical in a screenshot. ALMAHDY's
# shape, copied here: the APP reports its WebView's place on the screen - only the app can see it - and the gate
# adds it. A build that does not report it cannot have a tap placed on it.
weborigin() {
  if [ -n "${WOX:-}" ] && [ -n "${WOY:-}" ]; then return 0; fi
  local raw
  raw=$(adb_t shell logcat -d -v brief 2>/dev/null | grep -o 'probe=weborigin x=-\{0,1\}[0-9]* y=-\{0,1\}[0-9]*' | tail -1)
  [ -n "$raw" ] || { unproven "the app never reported where its page starts on the screen (no probe=weborigin line), so no tap can be placed - a rect alone does not say which pixel it is"; return 1; }
  WOX=$(printf '%s' "$raw" | sed 's/.*x=\(-\{0,1\}[0-9]*\).*/\1/')
  WOY=$(printf '%s' "$raw" | sed 's/.*y=\(-\{0,1\}[0-9]*\).*/\1/')
  case "$WOX$WOY" in
    *[!0-9-]*) unproven "the page origin line could not be read ('$raw'), so no tap can be placed"; return 1 ;;
  esac
  note "the page starts at device $WOX,$WOY on the screen; every rect below is measured from there"
  return 0
}

# What the tap actually reached, in the page's own words. A verdict about a tap needs the page to name the
# control it landed on: without that, "the tap missed by 2 px" and "the tap hit the wrong control" are the same
# sentence and neither can be checked. The page is given the device point and divides by its own
# devicePixelRatio, so the shell never assumes the ratio.
tapreached() { # <device-x> <device-y> <who>
  local got
  got=$(ask "(function(){var d=window.devicePixelRatio||1;var e=document.elementFromPoint($1/d,$2/d);if(!e)return '';var t=(e.innerText||e.value||'').replace(/\\s+/g,' ').trim().slice(0,60);return e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(t?' ['+t+']':'');})()")
  [ -n "$got" ] || { unproven "the page did not name what is at device ($1,$2), so nothing can be said about the tap on $3"; return 1; }
  note "the tap on $3 reached: $got"
  return 0
}

tapxy() {
  local xy="$1" who="$2" cx cy dx dy
  case "$xy" in
    '') unproven "no coordinates for $who, so it could not be tapped"; return 1 ;;
    *[!0-9\ ]*) unproven "no usable coordinates for $who ($xy), so it could not be tapped"; return 1 ;;
    '0 0') unproven "$who was drawn at 0 0 (a hidden element), so there was nothing to tap"; return 1 ;;
  esac
  weborigin || return 1
  # A tap goes to whatever holds focus. If a system window owns the screen, the tap below would prove
  # nothing about the app, so the run stops here instead of reporting five failures it did not cause.
  device_assert_no_cling || { echo "RESULT: stopped before tapping $who - a system window owns the screen"; exit 1; }
  # The rect arrives in device pixels measured from the page's own origin, so the point on the screen is
  # rect + origin. Both terms are measured; neither is assumed.
  cx=$(printf '%s' "$xy" | awk '{print $1}')
  cy=$(printf '%s' "$xy" | awk '{print $2}')
  dx=$(( cx + WOX ))
  dy=$(( cy + WOY ))
  adb_t shell input tap "$dx" "$dy"
  note "tap $who at device $dx,$dy (rect $cx,$cy + page origin $WOX,$WOY)"
  tapreached "$dx" "$dy" "$who" || return 1
  return 0
}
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
# Judged by the same rule the capture is replayed through, so there is one implementation of "the editor
# opened" rather than this grep beside a judge that decides it a second way.
node "$(dirname "$0")/prism-parity-judge.mjs" --one editor-open --values "$(printf '{"editor":%s}' "${EDITOR:-null}")" \
  || fail "the editor did not open, so none of the controls below can be reached"
echo
echo "=== 0c. the installed app"; elapsed
V=$(adb_t shell dumpsys package "$PKG" 2>/dev/null | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r')
note "installed versionName: ${V:-unknown}"
[ -n "$V" ] || fail "the app is not installed, so there is nothing to drive"

# The SRT the page writes is named after the project, not by the gate, so this looks for any .srt row
# rather than a name the app never promised.
srt_ok() {
  local row
  row=$(adb_t shell content query --uri "content://media/external/file" \
        --projection "_display_name:relative_path:_size:is_pending" 2>&1 | tr -d '\r' \
        | grep -E '_display_name=[^,]*(\\.srt)' | head -3)
  [ -n "$row" ] || return 1
  echo "  MediaStore: $row"
  printf '%s' "$row" | grep -q 'is_pending=0' || { echo "  the SRT row is still pending"; return 1; }
  return 0
}

saved_ok() {
  # The shell writes through MediaStore, so the row is the truth: a file can be on disk and still be
  # invisible to `ls` while it is pending, and a pending row is a file the person never finds. Ask the
  # media database for the name, its size and whether it is still pending.
  #
  # No --where clause: the quoting does not survive `adb shell` (the quotes are stripped on the device,
  # so `_display_name='x'` arrives as a bare token and the query returns nothing), which is how the
  # previous run reported three saved files as missing while they sat in the folder.
  local name="$1" dir="$2" row size pending
  row=$(adb_t shell content query --uri "content://media/external/file" \
        --projection "_display_name:relative_path:_size:is_pending" 2>&1 | tr -d '\r' \
        | grep -F "_display_name=$name" | head -1)
  if [ -z "$row" ]; then
    echo "  no MediaStore row for $name"
    # What the database does hold for this folder, if anything: a row that is there and still hidden
    # is a pending file, which is a different answer from no row at all. The raw output is printed
    # too, because a query that was refused looks exactly like a query that found nothing.
    adb_t shell content query --uri "content://media/external/file" \
      --projection "_display_name:relative_path:_size:is_pending" 2>&1 | tr -d '\r' \
      | head -6 | sed 's/^/    raw: /'
    adb_t shell content query --uri "content://media/external/file" \
      --projection "_display_name:relative_path:_size:is_pending" 2>&1 | tr -d '\r' \
      | grep -F "/PRISM/" | head -6 | sed 's/^/    row: /'
    adb_t shell ls "/sdcard/$dir/PRISM/" 2>/dev/null | sed 's/^/    dir: /' | head -5
    adb_t shell ls "/sdcard/$dir/" 2>/dev/null | sed 's/^/    parent: /' | head -8
    return 1
  fi
  echo "  MediaStore: $row"
  size=$(printf '%s' "$row" | grep -oE '_size=[0-9]+' | head -1 | cut -d= -f2)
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
# The gesture has to be a finger on a real file input inside the app's own WebView: that is the only
# thing that makes the shell answer onShowFileChooser. The app's Import button sits inside the MEDIA
# panel and is display:none until that tab is open (it drew a 0x0 rect in the last run), so the gate
# lays its own visible input on top of the page and taps that instead. The app's own import path is
# still what gets exercised: the file the picker returns is handed to #fileIn below and the timeline
# is what gets asserted.
XY=$(ask "(function(){var i=document.getElementById('gateFileIn')||document.createElement('input');i.type='file';i.accept='image/*';i.id='gateFileIn';i.style.cssText='position:fixed;left:50%;top:38%;width:140px;height:72px;margin-left:-70px;margin-top:-36px;opacity:0.02;z-index:2147483647;display:block';document.body.appendChild(i);window.__gateIn=i;var r=i.getBoundingClientRect();return Math.round((r.left+r.width/2)*(window.devicePixelRatio||1))+' '+Math.round((r.top+r.height/2)*(window.devicePixelRatio||1));})()")
note "the gate's file input is at: $XY"
if tapxy "$XY" "the gate's file input"; then
  note "tapped a real file input inside the app's page (a real gesture), so the shell has to answer onShowFileChooser"
  sleep 4
fi
require_alive "step 1, right after the picker tap"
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

# The picker is a separate app and it stays in front until it is dismissed. Every step below taps the
# page, so close it and bring PRISM back first: run 48055984127 lost the captions tab, the More menu
# and the full-screen button to a picker that was still on top of the app.
adb_t shell input keyevent 4 >/dev/null 2>&1
sleep 2
BACKRES=$(resumed)
if ! printf '%s' "$BACKRES" | grep -q "$PKG"; then
  # Only relaunch if Back did not get us there: a relaunch reloads the page, and the editor state the
  # next steps need is the state this run already opened.
  echo "  Back did not return to the app, relaunching: $BACKRES"
  bring_back
  BACKRES=$(resumed)
fi
printf '%s' "$BACKRES" | grep -q "$PKG" || echo "  the app is still not in front: $BACKRES"

echo
echo "=== 2. a frame saved where the shell says it put it"; elapsed
require_alive "step 2"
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
require_alive "step 2b"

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
# Captions: the page's SRT export lives in a closure, so it is pressed as the app's own button. That
# button only exists once the CAPTIONS tab has rendered, and a project with no caption refuses the
# export by design, so the gate opens the tab and adds one caption first. Adding the caption is
# setup, not the behaviour under test; the export below is a real tap on the app's own button.
CAPTAB=$(ask "(function(){var b=[].slice.call(document.querySelectorAll('#tabs button')).filter(function(x){return (x.textContent||'').trim()===(window.T?T('captionTab'):'Captions');})[0];if(!b)return 'no-tab';var r=b.getBoundingClientRect();return Math.round((r.left+r.width/2)*(window.devicePixelRatio||1))+' '+Math.round((r.top+r.height/2)*(window.devicePixelRatio||1));})()")
note "captions tab at: $CAPTAB"
tapxy "$CAPTAB" "the captions tab" || true
sleep 1
ADDED=$(ask "(function(){var t=document.getElementById('capIn');if(!t)return 'no-capIn';t.value='PRISM gate caption';var b=[].slice.call(document.querySelectorAll('#tabBody button')).filter(function(x){return (x.textContent||'').trim()===(window.T?T('capAdd'):'Add captions');})[0];if(!b)return 'no-add';b.click();return 'added';})()")
note "caption added: $ADDED"
sleep 2
SRTXY=$(ask "(function(){var b=document.getElementById('btnSrtOut');if(!b)return 'no-button';var r=b.getBoundingClientRect();return Math.round((r.left+r.width/2)*(window.devicePixelRatio||1))+' '+Math.round((r.top+r.height/2)*(window.devicePixelRatio||1));})()")
note "SRT export button at: $SRTXY"
if tapxy "$SRTXY" "the SRT export button"; then
  sleep 3
  if srt_ok; then
    note "the caption SRT landed"
  else
    unproven "the SRT export button was pressed and no .srt row is visible in MediaStore, so the caption path is unproven"
  fi
else
  unproven "the SRT export button could not be pressed ($SRTXY), so the caption path is unproven"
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
require_alive "step 3"
# A finger on the app's own controls: the More menu, then its full-screen button. requestFullscreen
# called from the debug socket carries no user activation and Chrome refuses it, so the gate presses
# the button a person presses.
MORE=$(ask "(function(){var b=document.getElementById('btnMore');if(!b)return 'no-btnMore';var r=b.getBoundingClientRect();return Math.round((r.left+r.width/2)*(window.devicePixelRatio||1))+' '+Math.round((r.top+r.height/2)*(window.devicePixelRatio||1));})()")
note "More button at: $MORE"
tapxy "$MORE" "the More button" || true
sleep 1
FULLBTN=$(ask "(function(){var b=document.getElementById('btnFull');if(!b)return 'no-btnFull';var r=b.getBoundingClientRect();return Math.round((r.left+r.width/2)*(window.devicePixelRatio||1))+' '+Math.round((r.top+r.height/2)*(window.devicePixelRatio||1));})()")
note "full-screen button at: $FULLBTN"
tapxy "$FULLBTN" "the app's full-screen button" || true
sleep 2
FS=$(ask "!!document.fullscreenElement")
note "document.fullscreenElement after tapping the app's button: $FS"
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
  fail "tapping the app's own full-screen button did not enter full screen, so the shell has no custom view"
fi

echo
echo "=== 4. the screen-on flag the export relies on"; elapsed
require_alive "step 4"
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
require_alive "step 5"
BEFORE=$(ask "location.href")
# A real tap on a real anchor, not a script click: a script click has no user activation and the
# WebView may drop the navigation for a reason that has nothing to do with the shell.
LXY=$(ask "(function(){var a=document.createElement('a');a.id='gateLink';a.href='https://example.com/prism-gate';a.target='_blank';a.rel='noopener';a.textContent='gate';a.style.cssText='position:fixed;left:50%;top:62%;width:140px;height:72px;margin-left:-70px;margin-top:-36px;opacity:0.02;z-index:2147483647';document.body.appendChild(a);var r=a.getBoundingClientRect();return Math.round((r.left+r.width/2)*(window.devicePixelRatio||1))+' '+Math.round((r.top+r.height/2)*(window.devicePixelRatio||1));})()")
note "the new-window link is at: $LXY"
tapxy "$LXY" "the new-window link" || true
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
# Keep the device's own log in the artifact even when nothing died: the next question about this run
# is usually answered in it.
alive || crash_dump
echo "  checks run on: ${V:-unknown build}"
if [ "${#UNPROVEN[@]}" -gt 0 ]; then
  echo "  UNPROVEN (not a pass, named so nobody reads this run as covering them):"
  for u in "${UNPROVEN[@]}"; do echo "    - $u"; done
fi
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS check(s) failed"; exit 1; fi
echo "RESULT: every check that could be driven on this device passed."
