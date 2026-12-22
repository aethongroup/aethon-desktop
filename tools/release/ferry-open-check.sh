#!/usr/bin/env bash
# The file a person downloads, installed and opened. Not a rebuild of it.
#
# ferry-android-gate.yml builds from the tree, installs that build and photographs it - a statement about
# the sources. This is the other statement, the one a person makes when they tap the link: these bytes, the
# ones the release serves, install on a phone and come up. FERRY's build is not byte-reproducible (three
# builds of one commit and version gave three sha256), so the two are not the same claim and only this one
# can be handed to somebody with a link.
#
# The verdict is a function of the facts this script measures, so the endings can be proved without an
# emulator:
#   0 it installed, opened, loaded its page, the engine listened and it is the window in front
#   1 one of those is false, and the line names which
#   3 the instrument could not see it - no readable version, no screenshot - which is not a verdict
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }

verdict() {  # <installed> <version> <frame> <started> <page> <laid out> <port> <in front>
  local installed="$1" version="$2" frame="$3" started="$4" page="$5" laid_out="$6" port="$7" front="$8"
  if [ "$installed" != "yes" ]; then
    echo "FAIL: the published APK did not install: $version"
    return 1
  fi
  if [ -z "$version" ]; then
    echo "COULD-NOT-RUN: it installed but its versionName could not be read, so what it carries was not measured"
    return 3
  fi
  if [ "$frame" != "yes" ]; then
    echo "COULD-NOT-RUN: the screen could not be photographed, so what is on the glass was not measured"
    return 3
  fi
  if [ "$started" != "yes" ]; then
    echo "FAIL: MainActivity did not start, so the app that installed never came up"
    return 1
  fi
  if [ "$page" != "finished" ]; then
    echo "FAIL: the window opened but the WebView never reported the page finished, so it is a window with nothing in it"
    return 1
  fi
  if [ "$laid_out" != "yes" ]; then
    echo "FAIL: the page finished but never reported its layout, so what is on the glass is the splash and not the app"
    return 1
  fi
  if [ -z "$port" ]; then
    echo "FAIL: the page finished but the engine never announced a port, so nothing could connect to it"
    return 1
  fi
  if [ "$front" != "yes" ]; then
    echo "FAIL: it loaded but FERRY is not the window in front"
    return 1
  fi
  echo "PASS: the published APK installed, opened, its page finished, the engine listened on $port, and FERRY is the window in front"
  return 0
}

self_test() {
  local ok=0 total=0
  case_run() {  # <name> <want> <installed> <version> <frame> <started> <page> <laid out> <port> <front>
    local name="$1" want="$2" got
    verdict "$3" "$4" "$5" "$6" "$7" "$8" "$9" "${10}" >/dev/null 2>&1
    got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS self-test: $name (exit $got)"
    else echo "FAIL self-test: $name: exit $got, wanted $want"; fi
  }
  case_run "installed, opened, loaded, listening and in front"   0 yes 0.1.5 yes yes finished yes 8099 yes
  case_run "did not install"                                     1 no  ""    yes no  ""       no  ""   no
  case_run "installed but the version could not be read"         3 yes ""    yes yes finished yes 8099 yes
  case_run "the screen could not be photographed"                3 yes 0.1.5 no  yes finished yes 8099 yes
  case_run "MainActivity did not start"                          1 yes 0.1.5 yes no  finished yes 8099 yes
  case_run "the WebView never reported the page finished"        1 yes 0.1.5 yes yes ""       no  8099 yes
  case_run "the page finished but never laid itself out"         1 yes 0.1.5 yes yes finished no  8099 yes
  case_run "the engine never announced a port"                   1 yes 0.1.5 yes yes finished yes ""   yes
  case_run "loaded but not the window in front"                  1 yes 0.1.5 yes yes finished yes 8099 no
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

APK=${APK:-FERRY.apk}
PKG=${PKG:-app.ferry}
EV=${EV:-$PWD/ev}
mkdir -p "$EV"

[ -f "$APK" ] || { echo "COULD-NOT-RUN: no $APK in this workspace, so there is nothing to open"; exit 3; }
echo "installing $(sha256sum "$APK" | cut -d' ' -f1) $(stat -c%s "$APK") bytes from $APK"

OUT=$(adb install -r "$APK" 2>&1); echo "$OUT" | tail -2
if echo "$OUT" | grep -q Success; then INSTALLED=yes; else INSTALLED=no; fi

GOT=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | awk -F= '/versionName=/{print $2; exit}')
GOT_CODE=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | awk -F= '/versionCode=/{print $2; exit}' | awk '{print $1}')
echo "installed versionName: ${GOT:-unread}, versionCode: ${GOT_CODE:-unread}"

STARTED=no
if [ "$INSTALLED" = yes ]; then
  adb logcat -c || true
  adb shell am start -W -n app.ferry/.MainActivity > "$EV/start.txt" 2>&1 || true
  tail -3 "$EV/start.txt"
  grep -q "Status: ok" "$EV/start.txt" && STARTED=yes
  # The page is the app. The WebView says when it has finished, and the engine says which port it is on;
  # a window that is up with nothing in it is exactly the failure the first FERRY build shipped with.
  for i in $(seq 1 40); do
    if adb logcat -d -s FERRY:I 2>/dev/null | grep -q "page finished"; then echo "page finished after ${i}s"; break; fi
    sleep 1
  done
  # The page reports its own layout a moment later, and the glass needs a moment after that: the first
  # version of this script photographed a FERRY splash screen, said PASS, and would have handed over a
  # frame of the app not being drawn. So: wait for the layout, then give the compositor time.
  for i in $(seq 1 20); do
    if adb logcat -d -s FERRY:I 2>/dev/null | grep -q "MARK {"; then echo "page laid itself out after ${i}s"; break; fi
    sleep 1
  done
  sleep 3
  adb logcat -d -s FERRY:I > "$EV/logcat-ferry.txt" 2>/dev/null || true
  adb shell dumpsys window | grep -a mCurrentFocus > "$EV/focus.txt" 2>&1 || true
fi
PAGE=""
grep -q "page finished" "$EV/logcat-ferry.txt" 2>/dev/null && PAGE=finished
LAID=no
grep -q "MARK {" "$EV/logcat-ferry.txt" 2>/dev/null && LAID=yes
PORT=$(grep -o "engine listening on [0-9]*" "$EV/logcat-ferry.txt" 2>/dev/null | tail -1 | grep -o "[0-9]*$" || true)
FRONT=no
grep -q "$PKG" "$EV/focus.txt" 2>/dev/null && FRONT=yes

FRAME=no
if [ "$INSTALLED" = yes ]; then
  if adb shell screencap -p /sdcard/frame.png >/dev/null 2>&1 && adb pull /sdcard/frame.png "$EV/frame.png" >/dev/null 2>&1; then
    FRAME=yes
    echo "frame: $EV/frame.png ($(stat -c%s "$EV/frame.png") bytes)"
  fi
fi

verdict "$INSTALLED" "$GOT" "$FRAME" "$STARTED" "$PAGE" "$LAID" "$PORT" "$FRONT"
