#!/usr/bin/env bash
# HISTORICAL ONE-OFF, NOT A GATE. This script was written to drive one run by hand and is kept for the record.
# It greps the whole logcat buffer for "FATAL EXCEPTION" and exits 1 on a match, which attributes another
# process's crash to the app: the rule for anything that still runs is in tools/release/gate/
# logcat-attribution.sh (the app's own pid, or a line that names the package). Do not copy this pattern.
# The pre-Android-12 launch path, on an API 30 device.
#
# Why this exists: on Android 12+ the system draws its own splash from the theme's windowSplashScreen*
# items, so a fault in the pre-12 path - a <drawable class="..."> whose class the inflater cannot
# instantiate, for one - is invisible to a gate that only runs a modern device. A class without the
# no-argument constructor the inflater calls throws NoSuchMethodException when the theme is inflated,
# which is a crash on launch, so it is checked on the device that takes that path.
set -euo pipefail
mkdir -p ev

pkg=dev.aethongroup.prism

echo "== install"
adb install -r -g apk/*.apk | tee ev/install-legacy.txt
adb shell settings put global hide_error_dialogs 1

echo "== SDK $(adb shell getprop ro.build.version.sdk | tr -d '\r')"
adb shell getprop ro.build.version.sdk | tr -d '\r' > ev/sdk.txt

echo "== launch and take the frames the person actually sees"
adb logcat -c || true
adb shell am force-stop "$pkg" || true
sleep 1
adb shell am start -n "$pkg/.MainActivity" | tee ev/start-legacy.txt
for i in $(seq 1 12); do adb exec-out screencap -p > "ev/legacy-$(printf '%02d' "$i").png"; done
sleep 6
adb exec-out screencap -p > ev/legacy-app.png
adb logcat -d > ev/legacy-logcat.txt || true
adb shell dumpsys activity activities | grep -i "$pkg" > ev/legacy-activity.txt || true

echo "== did the theme inflate?"
# Scoped to this app on purpose. Run 47734776093 failed this job on a false positive: three
# "NoSuchMethodException: sun.misc.Unsafe.copyMemory" warnings from UnsafeUtil, which is Google Play
# services falling back to safer methods on API 30 and has nothing to do with the theme. A gate that
# fails on a benign line is the same defect as one that passes a broken build, so the check is for
# these exceptions naming THIS package or THIS drawable - which is exactly how the real failure on
# 1.0.71 read ("Class not found dev.aethongroup.prism.SplashMarkDrawable").
hits=$(grep -nE 'InflateException|ClassNotFoundException|NoSuchMethodException|FATAL EXCEPTION' ev/legacy-logcat.txt \
        | grep -iE 'aethongroup|prism|SplashMarkDrawable' || true)
if [ -n "$hits" ]; then
  echo "$hits" | head -5
  echo "VERDICT FAIL [legacy]: the pre-12 launch path threw"
  exit 1
fi
if ! grep -qi "$pkg" ev/legacy-activity.txt; then
  echo "VERDICT FAIL [legacy]: PRISM is not the activity on screen"
  exit 1
fi
echo "VERDICT PASS [legacy]: SDK $(cat ev/sdk.txt), no inflate exception, PRISM resumed"
