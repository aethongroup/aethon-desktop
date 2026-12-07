#!/usr/bin/env bash
# Splash handover: what a cold start actually shows, frame by frame.
#
# For each packaged app it records the screen while the app is launched cold,
# then reads every frame's luma average and inter-frame difference straight out
# of the recording (ffprobe signalstats). That gives, per app:
#
#   - the native starting window: frames of one flat colour, which is the
#     window the system paints before any of our code runs
#   - the first frame the WebView paints: the first frame that is no longer
#     that flat colour
#   - whether a blank (uniform) frame sits between the two, and for how long
#   - the first frame the app itself paints content into (first frame after
#     the WebView's first paint whose content keeps changing, i.e. not a
#     single flat fill)
#
# Plus the platform's own cold-start numbers (am start -W, three runs, median),
# which is what the ORION cold-start delta is measured from.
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

# analyse <name> <mp4>
# Writes ev/<name>-frames.tsv and ev/<name>-summary.txt, and extracts the
# decisive frames as PNGs.
analyse() {
  local name="$1" mp4="$2"
  local tsv="$OUT/$name-frames.tsv"
  # YAVG is the frame's average luma (0-255); YDIF is how much it moved from
  # the previous frame. A flat fill has YAVG at one value and YDIF ~0.
  : > "$tsv.raw"
  for field in pkt_pts_time pts_time best_effort_timestamp_time; do
    if ffprobe -v error -f lavfi "movie=$mp4,signalstats" \
         -show_entries frame=$field:frame_tags=lavfi.signalstats.YAVG,lavfi.signalstats.YDIF \
         -of csv=p=0 > "$tsv.raw" 2>/dev/null && [ -s "$tsv.raw" ]; then
      echo "ffprobe time field: $field"
      break
    fi
  done
  # normalise to: idx time yavg ydif
  awk -F, 'NF>=3 {printf "%d %.3f %.1f %.1f\n", NR-1, $1, $2, $3}' "$tsv.raw" > "$tsv"

  python3 - "$tsv" "$name" "$OUT" <<'PY'
import sys
tsv, name, out = sys.argv[1], sys.argv[2], sys.argv[3]
rows=[]
for line in open(tsv):
    p=line.split()
    if len(p)<4: continue
    rows.append((int(p[0]), float(p[1]), float(p[2]), float(p[3])))
if not rows:
    print(f"{name}: no frames read"); sys.exit(1)

# A frame is "flat" when it barely moved from the previous one AND its luma
# sits at a single fill level. The first frames of a recording are the screen
# before the app was started, which is also flat, so the launch is located as
# the first sustained run of a *new* flat level.
def flat(r):
    idx,t,y,d = r
    return d < 1.5

levels=[]
for r in rows:
    levels.append(round(r[2]))

# locate launch: first frame whose level differs from the initial level by >6
init = levels[0]
launch = None
for i,lv in enumerate(levels):
    if abs(lv-init) > 6:
        launch = i; break
if launch is None:
    launch = 0

# starting window: from launch, the run of flat frames at a stable level
i = launch
start_level = levels[i]
while i < len(rows) and flat(rows[i]) and abs(levels[i]-start_level) <= 6:
    i += 1
start_end = i  # first frame that is not the starting window

# first paint: that frame
first_paint = start_end if start_end < len(rows) else None

# blank gap: uniform frames (very low YDIF) after first_paint, before content
j = first_paint or 0
blank_start = None
while j < len(rows) and rows[j][3] < 1.5:
    if blank_start is None: blank_start = j
    j += 1
blank_end = j
content = j if j < len(rows) else None

def t(i):
    return f"{rows[i][1]:.3f}s" if i is not None and i < len(rows) else "n/a"

lines=[]
lines.append(f"app: {name}")
lines.append(f"frames read: {len(rows)}")
lines.append(f"launch begins at frame {launch} ({t(launch)}), luma {levels[launch]}")
lines.append(f"native starting window: frames {launch}..{start_end-1}, flat at luma {start_level}, {t(launch)} -> {t(start_end)}")
lines.append(f"first non-starting-window frame: {first_paint} ({t(first_paint)})")
if blank_start is not None and content is not None and blank_end > blank_start:
    lines.append(f"BLANK GAP: frames {blank_start}..{blank_end-1} uniform for {rows[blank_end-1][1]-rows[blank_start][1]:.3f}s before content")
else:
    lines.append("blank gap: none - the first frame after the starting window already carries content")
lines.append(f"first content frame: {content} ({t(content)})")
lines.append(f"starting window -> content: {(rows[content][1]-rows[launch][1]):.3f}s" if content is not None else "content: not reached")
open(f"{out}/{name}-summary.txt","w").write("\n".join(lines)+"\n")
print("\n".join(lines))
for i in (launch, first_paint, content):
    if i is not None and i < len(rows):
        print(f"FRAME {i} {rows[i][1]:.3f}")
PY

  # decisive frames as images, for the eye
  local marks
  marks=$(awk 'NR>0' "$OUT/$name-summary.txt" >/dev/null 2>&1; echo)
  local launch first content
  launch=$(grep -o 'launch begins at frame [0-9]*' "$OUT/$name-summary.txt" | grep -o '[0-9]*$')
  first=$(grep -o 'first non-starting-window frame: [0-9]*' "$OUT/$name-summary.txt" | grep -o '[0-9]*$')
  content=$(grep -o 'first content frame: [0-9]*' "$OUT/$name-summary.txt" | grep -o '[0-9]*$')
  local times
  times=$(awk -v a="$launch" -v b="$first" -v c="$content" 'NR-1==a||NR-1==b||NR-1==c {print $2}' "$tsv")
  local k=0
  for tt in $times; do
    k=$((k+1))
    ffmpeg -v error -ss "$tt" -i "$mp4" -frames:v 1 -y "$OUT/$name-frame$k-$tt.png" || true
  done
  ls -l "$OUT"/"$name"-frame*.png 2>/dev/null || true
}

while IFS='|' read -r name pkg act apk; do
  [ -z "${name:-}" ] && continue
  echo "================ $name"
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
  adb shell screenrecord --time-limit 10 --bit-rate 24000000 "/sdcard/$name.mp4" &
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
done <<< "$APPS"

echo "== done"
ls -l "$OUT" | head -40
