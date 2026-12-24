#!/usr/bin/env bash
# Contract 7's own fixture: the app is in front before anything is measured against it.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
PKG=com.aethon.omniverse
bad=0; cases=0
st_case() { # <want> <description> <line>
  local want=$1 desc=$2 line=$3 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/focus-verdict.py" "$line" "$PKG" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($out)"
  else echo "FAIL: $desc answered $got, wanted $want - $out"; bad=$((bad + 1)); fi
}

st_case 0 "the app's own window is in front" \
  'mCurrentFocus=Window{2b7d3f1 u0 com.aethon.omniverse/com.aethon.omniverse.MainActivity}'
# run 50348429909: painted, then lost the foreground.
st_case 1 "the launcher's window in front is not the app" \
  'mCurrentFocus=Window{a1b2c3d u0 com.google.android.apps.nexuslauncher/com.google.android.apps.nexuslauncher.NexusLauncherActivity}'
# run 50333677740: "Select a Home app" read as a product defect.
st_case 1 "a home chooser in front is a gate fault, and says so" \
  'mCurrentFocus=Window{9f8e7d6 u0 com.android.internal.app.ChooserActivity}'
# the substring trap: a different installation of the same product.
st_case 1 "another installation whose id contains this one is not this app" \
  'mCurrentFocus=Window{c0ffee1 u0 com.aethon.omniverse.full/com.aethon.omniverse.full.MainActivity}'
st_case 3 "a dump with no focus line is could-not-read, not a pass" ''

if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
