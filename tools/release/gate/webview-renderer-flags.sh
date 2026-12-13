#!/usr/bin/env bash
# The renderer's own budget, which is not guest RAM.
#
# "tile memory limits exceeded" is chromium's compositor running out of its tile budget, and that budget is
# derived from the GPU memory the driver reports - a small number on this software renderer. Guest RAM cannot
# buy it back: on 12 December ORION asked for 6144 MB and the guest reported 5925, the host's total, and
# chromium still said tile memory exceeded 27 times inside one measurement window; Nur's gate died the same
# way ("the emulator could not carry the page"). So the flags go to chromium, through the file WebView reads
# its command line from.
#
# The device has to be userdebug for a non-debuggable app to read that file at all, so ro.debuggable is printed
# beside it: a flags file on a device that will not read it is a no-op that looks like a fix. A write that the
# device refused is said in words rather than swallowed.
#
# Called by .github/actions/android-emu before every gate script, main launch and retry, so a gate written
# tomorrow gets the same renderer without knowing this exists.
set -u
FLAGS="--force-gpu-mem-available-mb=2048 --disable-gpu-rasterization --disable-oop-rasterization"
if adb shell "printf '%s\n' $FLAGS > /data/local/tmp/webview-command-line && chmod 644 /data/local/tmp/webview-command-line"; then
  echo "=== webview flags on the guest: $(adb shell 'tr "\n" " " < /data/local/tmp/webview-command-line' 2>/dev/null | tr -d '\r')"
else
  echo "=== webview flags: NOT WRITTEN - this device refused /data/local/tmp/webview-command-line, so nothing here reached chromium"
fi
echo "=== ro.debuggable=$(adb shell getprop ro.debuggable 2>/dev/null | tr -d '\r') (1 means WebView reads that file; 0 means the flags above are inert and any tile-memory reading below is the unfixed renderer)"
