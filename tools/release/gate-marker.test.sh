#!/usr/bin/env bash
# THE MARKER NAMES BYTES, OR IT IS NOT WRITTEN.
#
# The defect these cases exist for: a device gate that installs one APK and a publish that ships another, with
# "the gate passed" standing in for "these are the bytes it passed". An APK here embeds its own run id, so the
# two files are never equal - which is exactly why the marker has to name the file the gate had.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
pass=0; fail=0
ok() { echo "  ok   $1"; pass=$((pass+1)); }
bad() { echo "  FAIL $1"; fail=$((fail+1)); }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
printf 'not really an apk, but it has bytes\n' > "$work/Nour.apk"
REAL=$(sha256sum "$work/Nour.apk" | cut -d' ' -f1)
BYTES=$(stat -c%s "$work/Nour.apk")
run() { bash "$here/gate-marker.sh" "$@" 2>&1; }

out=$(run --asset "$work/Nour.apk" --sha "$REAL" --tag nur-android-v1.0.24 --run-id 123 --outcome success --out "$work/m.json"); rc=$?
if [ "$rc" -eq 0 ] && [ -s "$work/m.json" ]; then ok "a marker is written for the file the gate measured"; else bad "write wanted 0 and a file, got $rc: $out"; fi
case "$(cat "$work/m.json" 2>/dev/null)" in
  *'"asset":"Nour.apk"'*) ok "the marker names the file" ;; *) bad "the marker does not name the file" ;;
esac
case "$(cat "$work/m.json" 2>/dev/null)" in
  *"\"bytes\":$BYTES"*) ok "the marker carries the byte size it measured" ;; *) bad "the marker does not carry the byte size" ;;
esac
case "$(cat "$work/m.json" 2>/dev/null)" in
  *"\"sha256\":\"$REAL\""*) ok "the marker carries the file's own sha256" ;; *) bad "the marker does not carry the measured sha256" ;;
esac

out=$(run --asset "$work/Nour.apk" --sha 0000000000000000000000000000000000000000000000000000000000000000 --tag t --run-id 1 --outcome success --out "$work/bad.json"); rc=$?
if [ "$rc" -eq 1 ] && [ ! -f "$work/bad.json" ]; then ok "a sha that is not the file's is refused and nothing is written"; else bad "wrong sha wanted 1 and no file, got $rc"; fi

out=$(run --asset "$work/missing.apk" --sha "$REAL" --tag t --run-id 1 --outcome success --out "$work/x.json"); rc=$?
if [ "$rc" -eq 1 ]; then ok "a marker for a file that is not there is refused"; else bad "missing file wanted 1, got $rc"; fi

out=$(run --asset "$work/Nour.apk" --sha "" --tag t --run-id 1 --outcome success --out "$work/y.json"); rc=$?
if [ "$rc" -eq 1 ]; then ok "an empty sha is refused - a marker that does not say which bytes is not a marker"; else bad "empty sha wanted 1, got $rc"; fi

out=$(run --asset "$work/Nour.apk" --sha "$REAL" --tag t); rc=$?
if [ "$rc" -eq 3 ]; then ok "no --out is a usage error, not a silent pass"; else bad "missing --out wanted 3, got $rc"; fi

echo "gate-marker: $pass passed, $fail failed"
[ "$fail" -eq 0 ] || exit 1
