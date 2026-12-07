#!/usr/bin/env bash
# Splash handover: what a cold start actually shows, frame by frame.
#
# For each packaged app it records the screen while the app is launched cold,
# then reads every frame of that recording: an image per frame, and one
# ImageMagick pass over them for each frame's standard deviation and mean.
#
#   - a flat frame (near-zero standard deviation) is a fill: the system's
#     native starting window, or a blank frame
#   - the first frame that is not flat is the first frame painted by the app
#   - a run of flat frames between the starting window and that first painted
#     frame is a blank frame, and the summary says how long it lasts
#
# Plus the platform's own cold-start numbers (am start -W, three runs, all
# three printed) which is what a cold-start delta between two builds is
# measured from.
#
# Everything is written under ev/ and uploaded as an artifact.
set -uo pipefail

OUT=ev
mkdir -p "$OUT"
APKS=${APKS:-apks}

# name|package|activity|apk file
APPS=${APPS:-"cortex|com.aethon.omniverse|com.aethon.omniverse.MainActivity|CORTEX-Android-5.16.5-release.apk
orion|com.aethon.orion|com.aethon.orion.MainActivity|ORION-Android-0.4.11-release.apk
redline|group.aethon.overdrive|group.aethon.overdrive.MainActivity|REDLINE-android.apk
forge|dev.aethongroup.forge|dev.aethongroup.forge.MainActivity|FORGE-Android-1.0.9-release.apk"}

adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
adb shell input keyevent KEYCODE_WAKEUP || true
adb shell wm dismiss-keyguard || true
sleep 2

echo "== device"; adb shell getprop ro.build.version.release; adb shell wm size
command -v magick >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq imagemagick; }

analyse() { # analyse <name> <mp4>
  local name="$1" mp4="$2"
  local dir="$OUT/$name-frames"
  rm -rf "$dir"; mkdir -p "$dir"
  ffmpeg -hide_banner -loglevel error -i "$mp4" -vsync 0 "$dir/f%05d.png" || true
  ffprobe -v error -select_streams v -show_entries frame=best_effort_timestamp_time -of csv=p=0 "$mp4" > "$dir/times.txt" 2>/dev/null || true
  local n
  n=$(ls "$dir"/f*.png 2>/dev/null | wc -l)
  echo "  frames: $n"
  if [ "$n" -eq 0 ]; then echo "  FAIL: no frames read from $mp4"; return 1; fi
  magick "$dir"/f*.png -format "%f %[fx:standard_deviation] %[fx:mean]\n" info: > "$dir/stats.txt" 2>/dev/null || true
  python3 "$(dirname "$0")/frame-timeline.py" "$dir" "$name" "$OUT" || return 1
  local marks k=1 idx f
  marks=$(grep -oE '(launch begins at frame|first non-starting-window frame:|first content frame:) [0-9]+' "$OUT/$name-summary.txt" | grep -oE '[0-9]+$' | tr '\n' ' ')
  for idx in $marks; do
    f=$(printf "%s/f%05d.png" "$dir" "$((idx+1))")
    if [ -f "$f" ]; then cp "$f" "$OUT/$name-frame$k-$idx.png"; k=$((k+1)); fi
  done
  ls -l "$OUT"/"$name"-frame*.png 2>/dev/null | head -5 || true
}

mapfile -t SPECS < <(printf '%s\n' "$APPS")
for spec in "${SPECS[@]}"; do
  [ -z "$spec" ] && continue
  IFS='|' read -r name pkg act apk <<< "$spec"
  echo "================ $name ($pkg)"
  path="$APKS/$apk"
  if [ ! -f "$path" ]; then echo "MISSING $path"; continue; fi
  adb install -r -g "$path" > "$OUT/$name-install.txt" 2>&1 || { echo "INSTALL FAILED"; cat "$OUT/$name-install.txt"; continue; }
  adb shell cmd package resolve-activity --brief "$pkg" | tail -1 > "$OUT/$name-resolve.txt" || true

  # cold-start timing, three runs, from a stopped process each time
  : > "$OUT/$name-start.txt"
  for n in 1 2 3; do
    adb shell am force-stop "$pkg"
    adb shell input keyevent KEYCODE_HOME
    sleep 2
    adb shell am start -W -n "$pkg/$act" >> "$OUT/$name-start.txt" 2>&1
    sleep 2
  done
  grep -E 'TotalTime|WaitTime|Status' "$OUT/$name-start.txt" | tee "$OUT/$name-start-summary.txt" || true

  # recorded launch
  adb shell am force-stop "$pkg"
  adb shell input keyevent KEYCODE_HOME
  sleep 2
  adb shell rm -f "/sdcard/$name.mp4" || true
  # A lower capture resolution is what buys frame rate: at the device's own
  # resolution this emulator wrote about one frame a second, which cannot
  # resolve a handover that lasts a few hundred milliseconds.
  adb shell screenrecord --time-limit 10 --size 540x1200 --bit-rate 8000000 "/sdcard/$name.mp4" < /dev/null &
  REC=$!
  sleep 2
  adb shell am start -W -n "$pkg/$act" > "$OUT/$name-start-recorded.txt" 2>&1
  wait "$REC" || true
  adb pull "/sdcard/$name.mp4" "$OUT/$name.mp4" > /dev/null 2>&1 || echo "pull failed"
  ls -l "$OUT/$name.mp4" || true
  analyse "$name" "$OUT/$name.mp4"

  adb shell screencap -p "/sdcard/$name-settled.png" || true
  adb pull "/sdcard/$name-settled.png" "$OUT/$name-settled.png" >/dev/null 2>&1 || true
  adb shell am force-stop "$pkg"
  adb uninstall "$pkg" >/dev/null 2>&1 || true
done

echo "== done"
ls -l "$OUT" | head -40
