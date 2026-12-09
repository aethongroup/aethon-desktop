#!/usr/bin/env bash
# EON offline launch, on the device, with the worker's own cache as the witness.
#
# Answers, in this order:
#   - what origin the wrapper serves the app from (location.origin over CDP, and
#     the Capacitor config in the APK as the static answer)
#   - whether the app renders offline after a real process kill, not just a
#     status code: rendered children, the EON lockup and heading in innerText,
#     window.__eonAppUpAt and EONApi.painted, and the opening cover gone
#   - whether the cache behind it is the worker's Cache Storage or the WebView
#     HTTP cache: caches.keys() over CDP, plus the on-disk Cache Storage
#     directory, which is only ever written by a registered worker
#   - the control: data cleared, still offline, relaunch, and it must NOT render
# Then the same again for a returning user who updated over the previous build.
set -uo pipefail

OUT=ev
mkdir -p "$OUT"
  # defaulted-input-ok: the package name is fixed for this app; a wrong one finds no process and every later read fails
PKG=${PKG:-com.aethon.eon}
  # defaulted-input-ok: derived from PKG on the line above, and names the activity inside that same package
ACT=${ACT:-.MainActivity}
  # defaulted-input-ok: the previous-build comparison also needs apks/eon-prev.apk, which this job does not download, so false does not skip a comparison that could have run
HAS_PREV=${HAS_PREV:-false}

adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
adb shell input keyevent KEYCODE_WAKEUP || true
adb shell wm dismiss-keyguard || true
command -v magick >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq imagemagick; }

# root is what lets us read the app's own WebView data directory on this image
adb root >/dev/null 2>&1 || true
sleep 3
adb wait-for-device
echo "root: $(adb shell id | tr -d '\r')"

radio_on() {
  adb shell svc wifi enable || true
  adb shell svc data enable || true
  adb shell settings put global airplane_mode_on 0 || true
  adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false >/dev/null 2>&1 || true
  sleep 6
}
radio_off() {
  adb shell svc wifi disable || true
  adb shell svc data disable || true
  adb shell settings put global airplane_mode_on 1 || true
  adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true >/dev/null 2>&1 || true
  sleep 6
  echo "connectivity: $(adb shell dumpsys connectivity | grep -m1 -i 'Active default network' | tr -d '\r')"
}

# The app must be the focused window before anything is captured or asserted:
# a screenshot of the launcher proves nothing about the app, and two identical
# screenshots (offline and control) are exactly what a launcher in front looks
# like.
ensure_front() { # ensure_front <tag>
  local tag="$1" i
  for i in $(seq 1 20); do
    if adb shell dumpsys window | grep -m1 mCurrentFocus | grep -q "$PKG"; then
      echo "  front: $PKG is the focused window"
      return 0
    fi
    sleep 1
  done
  adb shell dumpsys window | grep -m3 -E "mCurrentFocus|mFocusedApp|topResumedActivity" > "$OUT/$tag-not-front.txt" || true
  echo "  NOT IN FRONT at $tag - this pass is not evidence:"
  cat "$OUT/$tag-not-front.txt"
  return 1
}

shot() { # shot <tag>
  adb shell screencap -p "/sdcard/$1.png" || true
  adb pull "/sdcard/$1.png" "$OUT/$1.png" >/dev/null 2>&1 || true
  if [ -f "$OUT/$1.png" ]; then
    echo "  $1: $(magick identify -format 'stddev=%[fx:standard_deviation] mean=%[fx:mean] size=%wx%h' "$OUT/$1.png")"
  fi
}

assert_cdp() { # assert_cdp <tag>
  local tag="$1"
  adb shell "cat /proc/net/unix" | grep -o 'webview_devtools_remote_[0-9]*' | head -1 > "$OUT/$tag-devtools.txt"
  local sock
  sock=$(cat "$OUT/$tag-devtools.txt")
  if [ -z "$sock" ]; then
    echo "  $tag: no WebView devtools socket (release build) - JS assertions unavailable"
    echo "no-devtools" > "$OUT/$tag-cdp-status.txt"
    return 1
  fi
  adb forward --remove-all >/dev/null 2>&1 || true
  adb forward tcp:9222 "localabstract:$sock" >/dev/null 2>&1 || { echo "cdp-forward-failed" > "$OUT/$tag-cdp-status.txt"; echo "  $tag: adb forward to $sock failed"; return 1; }
  if ! python3 tools/splash/cdp-assert.py 9222 "$OUT/$tag-cdp.json" > "$OUT/$tag-cdp.log" 2>&1; then
    echo "cdp-failed" > "$OUT/$tag-cdp-status.txt"
    echo "  $tag: CDP client failed against $sock:"
    tail -10 "$OUT/$tag-cdp.log"
    return 1
  fi
  echo "cdp-ok" > "$OUT/$tag-cdp-status.txt"
  adb forward --remove tcp:9222 >/dev/null 2>&1 || true
  return 0
}

cache_storage_on_disk() { # cache_storage_on_disk <tag>
  local tag="$1"
  adb shell "find /data/data/$PKG -maxdepth 4 -type d -iname '*CacheStorage*' 2>/dev/null" > "$OUT/$tag-cachestorage-dirs.txt"
  adb shell "ls -la '/data/data/$PKG/app_webview/Service Worker/CacheStorage' 2>/dev/null" > "$OUT/$tag-cachestorage-list.txt"
  adb shell "find '/data/data/$PKG/app_webview/Service Worker' -maxdepth 3 2>/dev/null | head -40" > "$OUT/$tag-serviceworker-tree.txt"
  adb shell "ls -la /data/data/$PKG/cache/webview 2>/dev/null" > "$OUT/$tag-httpcache-list.txt"
  echo "--- $tag cache storage dirs"; cat "$OUT/$tag-cachestorage-dirs.txt"
  echo "--- $tag cache storage"; head -20 "$OUT/$tag-cachestorage-list.txt"
  echo "--- $tag http cache"; head -10 "$OUT/$tag-httpcache-list.txt"
}

online_pass() { # online_pass <tag>
  local tag="$1"
  radio_on
  adb shell am force-stop "$PKG"
  sleep 2
  adb shell am start -W -n "$PKG/$ACT" > "$OUT/$tag-start-online.txt" 2>&1
  grep -E 'Status|TotalTime' "$OUT/$tag-start-online.txt" || true
  sleep 25
  ensure_front "$tag-online" || true
  shot "$tag-online"
  cache_storage_on_disk "$tag-online"
  adb logcat -d -v time | grep -i -E "serviceworker|sw\.js|eon|chromium.*cache" | tail -80 > "$OUT/$tag-logcat-online.txt" || true
  assert_cdp "$tag-online" || true
}

offline_pass() { # offline_pass <tag>
  local tag="$1"
  radio_off
  adb shell am force-stop "$PKG"
  sleep 3
  adb shell am start -W -n "$PKG/$ACT" > "$OUT/$tag-start-offline.txt" 2>&1
  grep -E 'Status|TotalTime' "$OUT/$tag-start-offline.txt" || true
  sleep 20
  ensure_front "$tag-offline" || true
  shot "$tag-offline"
  adb logcat -d -v time | grep -i -E "serviceworker|sw\.js|eon|ERR_|net::" | tail -120 > "$OUT/$tag-logcat-offline.txt" || true
  assert_cdp "$tag-offline" || true
  adb shell dumpsys window | grep -m3 -i "mCurrentFocus\|mFocusedApp" > "$OUT/$tag-focus.txt" || true
  cat "$OUT/$tag-focus.txt"
}

verdict() { # verdict <tag>
  local tag="$1"
  local cdp="$OUT/$tag-cdp.json"
  {
    echo "== $tag"
    if [ -f "$cdp" ]; then
      python3 - "$cdp" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]))
ok_app = d.get("appChildElementCount",-1) >= 3
ok_text = d.get("hasLockup") and d.get("textLength",0) > 40
ok_up = d.get("upAt") is not None and d.get("painted") is True
ok_cover = d.get("coverGone") is True
keys = d.get("cacheKeys") or []
ok_cache_name = any(k.startswith("eon-") and len(k.split("-")[-1])==8 for k in keys)
ok_cache_body = d.get("cacheEntries",0) >= 5 and d.get("hasEonJsInCache") is True
print(f"origin={d.get('origin')} online={d.get('online')} swController={d.get('swController')}")
print(f"1 rendered home: {'PASS' if ok_app and ok_text else 'FAIL'} (children={d.get('appChildElementCount')}, lockup={d.get('hasLockup')}, textLen={d.get('textLength')})")
print(f"2 app up-marker: {'PASS' if ok_up and ok_cover else 'FAIL'} (upAt={d.get('upAt')}, painted={d.get('painted')}, coverGone={d.get('coverGone')})")
print(f"3 worker cache:  {'PASS' if ok_cache_name and ok_cache_body else 'FAIL'} (keys={keys}, entries={d.get('cacheEntries')}, eonJsInCache={d.get('hasEonJsInCache')})")
PY
    else
      echo "origin/cache: no JS evidence (no devtools socket); see $tag-cachestorage-* and screenshots"
    fi
    if [ -f "$OUT/$tag.png" ]; then
      echo "screenshot: stddev=$(magick identify -format '%[fx:standard_deviation]' "$OUT/$tag.png")"
    fi
  } | tee "$OUT/$tag-verdict.txt"
}

echo "########## build under test"
adb install -r -g apks/eon-new.apk > "$OUT/install-new.txt" 2>&1 || { echo "INSTALL FAILED"; cat "$OUT/install-new.txt"; }
cat "$OUT/install-new.txt"
adb shell dumpsys package "$PKG" | grep -m2 -E "versionName|versionCode" > "$OUT/installed-version.txt" || true
cat "$OUT/installed-version.txt"
online_pass fresh
offline_pass fresh
verdict fresh-offline

echo "########## control: data cleared, still offline - must NOT render"
radio_off
adb shell pm clear "$PKG" > "$OUT/control-clear.txt" 2>&1 || true
cat "$OUT/control-clear.txt"
adb shell am start -W -n "$PKG/$ACT" > "$OUT/control-start.txt" 2>&1 || true
grep -E 'Status|TotalTime' "$OUT/control-start.txt" || true
sleep 18
ensure_front control-offline || true
shot control-offline
assert_cdp control-offline || true
verdict control-offline
if [ -f "$OUT/control-offline.png" ] && [ -f "$OUT/fresh-offline.png" ]; then
  echo "control vs offline similarity: $(magick compare -metric RMSE "$OUT/control-offline.png" "$OUT/fresh-offline.png" null: 2>&1 || true)"
fi

echo "########## returning user: update over the previous build"
if [ "$HAS_PREV" = "true" ] && [ -f apks/eon-prev.apk ]; then
  radio_on
  adb shell pm clear "$PKG" >/dev/null 2>&1 || true
  adb install -r -g apks/eon-prev.apk > "$OUT/install-prev.txt" 2>&1 || true
  cat "$OUT/install-prev.txt"
  adb shell am start -W -n "$PKG/$ACT" >/dev/null 2>&1
  sleep 25
  shot prev-online
  cache_storage_on_disk prev-online
  adb install -r -g apks/eon-new.apk > "$OUT/install-update.txt" 2>&1 || true
  cat "$OUT/install-update.txt"
  adb shell dumpsys package "$PKG" | grep -m2 -E "versionName|versionCode" > "$OUT/updated-version.txt" || true
  cat "$OUT/updated-version.txt"
  adb shell am start -W -n "$PKG/$ACT" >/dev/null 2>&1
  sleep 20
  offline_pass updated
  verdict updated-offline
else
  echo "no previous APK supplied - returning-user case not run"
fi

radio_on
echo "== done"
ls -l "$OUT" | head -60
