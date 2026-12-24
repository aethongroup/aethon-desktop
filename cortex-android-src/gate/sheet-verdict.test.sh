#!/usr/bin/env bash
# Contract 12's own fixture: Android's sheet, the app's own screen, and a dump that could not be read.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
st_case() { # <want> <description> <file>
  local want=$1 desc=$2 f=$3 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/sheet-verdict.py" "$f" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($out)"
  else echo "FAIL: $desc answered $got, wanted $want - $out"; bad=$((bad + 1)); fi
}
printf '  Window{1 u0 com.google.android.permissioncontroller/com.android.permissioncontroller.permission.ui.GrantPermissionsActivity}\n' > "$T/sheet.txt"
printf '  Window{1 u0 com.aethon.omniverse/com.aethon.omniverse.MainActivity}\n  TextView text="Permissions"\n' > "$T/appscreen.txt"
: > "$T/empty.txt"

st_case 0 "the permission controller's sheet is a system sheet"                  "$T/sheet.txt"
st_case 1 "the app's own screen with a Permissions heading is NOT the sheet"     "$T/appscreen.txt"
st_case 3 "an empty dump is not measured, not 'no sheet'"                        "$T/empty.txt"
st_case 3 "a dump that is not there is not measured, not 'no sheet'"             "$T/missing.txt"
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
