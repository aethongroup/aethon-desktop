#!/usr/bin/env bash
# Inspect a built app package before anyone launches it, and fail when main.js requires a file the
# package does not carry.
#
# The module check in the mac workflow used to run after the launch probe. When a module was missing the
# probe could only report "no window", the step exited 3 (could-not-measure) and the module check never
# got a turn - which is how 1.10.12 shipped a dmg that could not start while every run said "no window".
# This script runs on the asar that ships, before the launch, and names the missing module.
#
# usage: package-requires-guard.sh --dist DIR [--expect NAME ...]
# exit 0 all packages carry what main.js requires; 1 a package is missing something; 3 nothing was measured
set -euo pipefail

dist=""; expect=()
while [ $# -gt 0 ]; do
  case "$1" in
    --dist)   dist="$2"; shift 2 ;;
    --expect) expect+=("$2"); shift 2 ;;
    *) echo "FAIL: unknown argument $1"; exit 1 ;;
  esac
done
[ -n "$dist" ] || { echo "FAIL: nothing was compared: no --dist was given"; exit 1; }

asars="$(find "$dist" -name app.asar -path '*LUCID.app*' 2>/dev/null || true)"
if [ -z "$asars" ]; then
  echo "NOT MEASURED: no app.asar under $dist, so no package was inspected"
  exit 3
fi

rc=0
for a in $asars; do
  echo "package guard on $a"
  work="$(mktemp -d)"
  if ! npx --yes @electron/asar@3 extract "$a" "$work" >/dev/null; then
    echo "FAIL: asar extract failed for $a"; rc=1; rm -rf "$work"; continue
  fi
  if [ ! -f "$work/main.js" ]; then
    echo "FAIL: $a carries no main.js"; rc=1; rm -rf "$work"; continue
  fi
  if ! node "$(dirname "$0")/requires-guard.mjs" --main "$work/main.js" --root "$work"; then
    echo "FAIL: the packaged main.js loads a file that is not in the package ($a)"; rc=1; rm -rf "$work"; continue
  fi
  for name in "${expect[@]:-}"; do
    [ -n "$name" ] || continue
    if [ ! -f "$work/$name" ]; then
      echo "FAIL: $name is not in the package ($a)"; rc=1
    else
      echo "ok   $name is in the package"
    fi
  done
  rm -rf "$work"
done
exit "$rc"
