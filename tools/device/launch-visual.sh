#!/usr/bin/env bash
# When does the opening screen actually leave the screen?
#
# Not with a burst. Thirty-five screencaps in a row starve the renderer, so the capture lags the
# compositor and a stale frame is indistinguishable from a late hide - measured: the same build read
# 1.4 s and 10.5 s on two runs, purely from load. This takes ONE capture per launch, at a known offset,
# and anchors the offset to the compositor's own first presented frame for the app's layer, so the
# number does not depend on how the machine felt that minute.
set -euo pipefail
mkdir -p ev

pkg=dev.aethongroup.prism
activity=$pkg/.MainActivity

layer=$(adb shell dumpsys SurfaceFlinger --list | tr -d '\r' | grep -F "$pkg" | grep -v Background | head -1)
echo "layer: $layer" | tee ev/visual-layer.txt

for off in 800 1300 2000; do
  adb shell dumpsys SurfaceFlinger --latency-clear >/dev/null 2>&1 || true
  adb shell am force-stop "$pkg" || true
  sleep 2
  adb shell am start -n "$activity" >/dev/null
  sleep "$(awk "BEGIN{printf \"%.3f\", $off/1000}")"
  t_before=$(adb shell date +%s%3N | tr -d '\r')
  adb exec-out screencap -p > "ev/visual-$off.png"
  t_after=$(adb shell date +%s%3N | tr -d '\r')
  adb shell dumpsys SurfaceFlinger --latency "$layer" | tr -d '\r' > "ev/latency-$off.txt" || true
  first=$(awk 'NF==3 && $2!="0" {print $2; exit}' "ev/latency-$off.txt" 2>/dev/null || true)
  echo "$off $t_before $t_after ${first:-none}" >> ev/visual-times.txt
  echo "offset ${off}ms  capture window $t_before..$t_after  first presented ${first:-none}"
done

python3 tools/device/mark_present.py ev/visual-times.txt ev
