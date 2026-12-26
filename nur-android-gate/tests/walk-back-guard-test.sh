#!/usr/bin/env bash
# Does the walk runner refuse a BACK straight after a type, and name the file and the line?
#
# The room's behaviours run 51929977085 (2026-12-26) pressed back to put the keyboard away after typing.
# In a WebView with nothing open, back leaves the app: the launcher came to the front and five steps after
# it reported "no control" about a screen they were not on. A walk file is data, so this runner is the only
# place that can refuse the pair. This test drives the real walk_run out of screens.sh with a stubbed adb.
#
# Four cases, and the point of them is that each one can fail: with the refusal removed, case 1 goes red.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
GATE="$(cd "$HERE/.." && pwd)/screens.sh"
[ -s "$GATE" ] || { echo "FAIL: no screens.sh next to this test ($GATE)"; exit 1; }
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

awk '/^walk_run\(\) \{/{f=1} f{print} f && /^\}$/{exit}' "$GATE" > "$TMP/walk.sh"
grep -q 'REFUSED' "$TMP/walk.sh" || { echo "FAIL: walk_run carries no refusal, so there is nothing to test"; exit 1; }

cat > "$TMP/adb" <<'STUB'
#!/usr/bin/env bash
echo "$*" >> "$KB_CALLS"
exit 0
STUB
chmod +x "$TMP/adb"
export PATH="$TMP:$PATH" KB_CALLS="$TMP/calls"

WALK_FAILED=0; WALK_MISS=""; WALK=""
tap_text() { :; }
shot_keep() { :; }

FAILS=0
ok() { echo "  PASS: $1"; }
bad() { echo "  FAIL: $1"; FAILS=$((FAILS+1)); }

run_walk() { # $1 = name, rest = the lines of the walk
  local name="$1"; shift
  printf '%s\n' "$@" > "$TMP/$name.walk"
  rm -f "$KB_CALLS"
  WALK_FAILED=0; WALK_MISS=""
  . "$TMP/walk.sh"
  walk_run "$TMP/$name.walk" > "$TMP/out.txt" 2>&1
  OUT=$(cat "$TMP/out.txt")
  CALLS=$(cat "$KB_CALLS" 2>/dev/null || true)
}

echo "1. a walk that types and then presses BACK"
run_walk back_after_type "type hello" "key BACK"
[ "$WALK_FAILED" = 1 ] && ok "the walk is failed, not carried on" || bad "the walk was not failed"
case "$OUT" in *REFUSED*) ok "it refuses the step" ;; *) bad "it did not refuse: $OUT" ;; esac
case "$OUT" in *"line 2 of $TMP/back_after_type.walk"*) ok "it names the line and the file" ;; *) bad "it did not name the line and the file: $OUT" ;; esac
case "$CALLS" in *keyevent*BACK*|*keyevent*4*) bad "the back key still reached the device" ;; *) ok "the back key never reached the device" ;; esac

echo "2. the same walk, saying allow-after-type"
run_walk allowed "type hello" "key BACK allow-after-type"
[ "$WALK_FAILED" = 0 ] && ok "the walk is not failed" || bad "the walk was failed although the file asked for it"
case "$OUT" in *ALLOWED*) ok "it says the choice was the file's" ;; *) bad "it did not say the step was allowed on purpose: $OUT" ;; esac
case "$CALLS" in *keyevent*BACK*|*keyevent*4*) ok "the key reached the device" ;; *) bad "the key was not sent although the file asked for it" ;; esac

echo "3. a walk that types, does something else, then presses BACK"
run_walk not_adjacent "type hello" "sleep 1" "key BACK"
[ "$WALK_FAILED" = 0 ] && ok "not refused: the back is not straight after the type" || bad "it refused a back that was not straight after a type"

echo "4. a walk that presses BACK with nothing typed"
run_walk no_type "key BACK"
[ "$WALK_FAILED" = 0 ] && ok "not refused" || bad "it refused a back with no type before it"

echo
if [ "$FAILS" = 0 ]; then echo "PASS: the walk runner refuses BACK after a type and names the line"; exit 0; fi
echo "FAIL: $FAILS check(s) did not hold - the refusal is not fit to be relied on"; exit 1
