#!/usr/bin/env bash
# Proves the capture helper in stash-android-gate/run.sh, with a stubbed adb and no device.
#
# The 9 Dec run photographed a screen from a dump that had not been taken: uiautomator left the
# previous /sdcard/ui.xml behind, every capture from the sheet onward was the same 5359 bytes, and
# the harness read that file as the screen after the back press. These cases are that failure and
# the two ways it can come back.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
RUN="$HERE/../run.sh"
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/ev" "$WORK/bin"
FAILS=0
ok()   { echo "PASS: $1"; }
bad()  { echo "FAIL: $1"; FAILS=$((FAILS+1)); }

# --- the functions under test, lifted from run.sh so the test cannot drift from it -------------
{
  echo 'FAILS=0; UNMEASURED=0; UNREADABLE=0'
  echo "LAST_DUMP_SHA=''; LAST_DUMP_FILE=''; PREV_DUMP_FILE=''; UI_SEQ=0; UI_LAST_SHA=''; UI_LAST_LABEL=''"
  # The counters ui() touches, and the state it reads. UNREADABLE joined them on 2026-12-14, when a capture
  # name used twice became a harness fault rather than a failure of the app.
  echo "SHOT_LABEL=''; SHOT_DEV_SHA=''; SHOT_HOST_SHA=''; UI_LAST_KIND=''; DRAWS_PREV=''; DRAWS_WHY=''"
  awk '/^fail\(\)/{p=1} p{print} /^note\(\)/{if(p)exit}' "$RUN"
  # ui() calls these two, so a test that lifts ui() without them runs a shell with two undefined commands:
  # that is what made case 2 fail on 2026-12-14, and it failed as "a refused dump was treated as evidence"
  # - the harness's own drift reported as a product result, inside the test that exists to prevent that.
  awk '/^ui_settle\(\)/{p=1} p{print} p&&/^}$/{exit}' "$RUN"
  awk '/^repaint_by_view\(\)/{p=1} p{print} p&&/^}$/{exit}' "$RUN"
  awk '/^ui\(\)/{p=1} p{print} p&&/^}$/{exit}' "$RUN"
  awk '/^ui_changed\(\)/{p=1} p{print} p&&/^}$/{exit}' "$RUN"
} > "$WORK/fns.sh"
for want in 'ui()' 'ui_changed()' 'fail()' 'note()' 'ui_settle()' 'repaint_by_view()'; do
  grep -q "^$want" "$WORK/fns.sh" || { echo "FAIL: could not lift $want out of run.sh"; exit 1; }
done

# --- a stubbed adb: MODE says what the device does ---------------------------------------------
cat > "$WORK/bin/adb" <<'ADB'
#!/usr/bin/env bash
dev_store="${FAKE_STORE:?}"
case "$1 $2" in
  "shell uiautomator")
    dev="$4"; key=$(basename "$dev")
    case "${FAKE_MODE:-ok}" in
      ok)     printf '%s' "${FAKE_CONTENT:-screen-A}" > "$dev_store/$key"
              echo "UI hierchary dumped to: $dev" ;;
      fail)   echo "ERROR: could not get idle state." ;;   # leaves the old file behind, as the device does
    esac ;;
  "pull "*)
    src="$2"; dst="$3"; key=$(basename "$src")
    [ -f "$dev_store/$key" ] && cp "$dev_store/$key" "$dst"
    exit 0 ;;
esac
exit 0
ADB
chmod +x "$WORK/bin/adb"

run_case() { # $1 = name, then env assignments
  local name="$1"; shift
  ( cd "$WORK" && rm -rf ev && mkdir ev && env PATH="$WORK/bin:$PATH" FAKE_STORE="$WORK/dev" "$@" \
      bash -c '. "$0/fns.sh"; ui "$1"' "$WORK" "$2" ) 2>&1
}

export PATH="$WORK/bin:$PATH" FAKE_STORE="$WORK/dev"
mkdir -p "$WORK/dev"

# 1. two captures of different screens are two trusted captures, and nothing is called stale
( cd "$WORK" && rm -rf ev && mkdir ev && . ./fns.sh && FAKE_CONTENT=screen-A ui first; FAKE_CONTENT=screen-B ui second
  echo "TRUSTED=$UI_DUMP_TRUSTED FAILS=$FAILS" ) > "$WORK/c1.txt" 2>&1
grep -q 'TRUSTED=1 FAILS=0' "$WORK/c1.txt" && ok "two captures of different screens are both trusted and nothing failed" \
  || bad "different screens were not both trusted: $(tr '\n' ' ' < "$WORK/c1.txt")"

# 2. a dump the device refused is reported, and is not trusted as evidence of that screen
( cd "$WORK" && rm -rf ev && mkdir ev && . ./fns.sh && FAKE_MODE=fail ui broken; echo "TRUSTED=$UI_DUMP_TRUSTED" ) > "$WORK/c2.txt" 2>&1
grep -q 'the dump did not happen' "$WORK/c2.txt" && grep -q 'TRUSTED=0' "$WORK/c2.txt" \
  && ok "a refused dump is named and not trusted" \
  || bad "a refused dump was treated as evidence: $(tr '\n' ' ' < "$WORK/c2.txt")"

# 3. the same capture name twice is a harness fault, not a product result: it is counted UNREADABLE, so
# it leaves as exit 3 with its own line rather than sitting red beside a real measurement.
( cd "$WORK" && rm -rf ev && mkdir ev && . ./fns.sh && FAKE_CONTENT=screen-A ui same && FAKE_CONTENT=screen-B ui same; echo "FAILS=$FAILS UNREADABLE=$UNREADABLE" ) > "$WORK/c3.txt" 2>&1
grep -q 'would overwrite an earlier capture of the same name' "$WORK/c3.txt" && grep -q 'FAILS=0 UNREADABLE=1' "$WORK/c3.txt" \
  && ok "reusing a capture name is reported as a harness fault (unreadable), not as a failure of the app" \
  || bad "reusing a capture name was not reported as a harness fault: $(tr '\n' ' ' < "$WORK/c3.txt")"

# 4. a screen that was supposed to change, and did not, fails the step
( cd "$WORK" && rm -rf ev && mkdir ev && . ./fns.sh && FAKE_CONTENT=screen-A ui before && FAKE_CONTENT=screen-A ui_changed after; echo "FAILS=$FAILS" ) > "$WORK/c4.txt" 2>&1
grep -q 'byte-identical to the capture for before' "$WORK/c4.txt" && grep -q 'FAILS=1' "$WORK/c4.txt" \
  && ok "two identical captures after an action that should have changed the screen fail" \
  || bad "identical captures after a screen change did not fail: $(tr '\n' ' ' < "$WORK/c4.txt")"

# 5. the same two captures through the plain form are allowed, because no change was expected
( cd "$WORK" && rm -rf ev && mkdir ev && . ./fns.sh && FAKE_CONTENT=screen-A ui before && FAKE_CONTENT=screen-A ui after
  echo "FAILS=$FAILS" ) > "$WORK/c5.txt" 2>&1
grep -q 'FAILS=0' "$WORK/c5.txt" && ok "a repeat through the plain form is not a failure" \
  || bad "the plain form failed on a repeat: $(tr '\n' ' ' < "$WORK/c5.txt")"

# 6. every capture asks the device for a new path
( cd "$WORK" && rm -rf ev && mkdir ev && . ./fns.sh && FAKE_CONTENT=a ui one && FAKE_CONTENT=b ui two && FAKE_CONTENT=c ui three ) > "$WORK/c6.txt" 2>&1
for d in ui-1 ui-2 ui-3; do grep -q "from /sdcard/$d.xml" "$WORK/c6.txt" || bad "capture did not use a fresh device path: /sdcard/$d.xml missing"; done
[ "$(grep -c 'from /sdcard/ui-' "$WORK/c6.txt")" -eq 3 ] && ok "each capture used its own device path" \
  || bad "captures did not each use their own device path"

echo "=== summary: $FAILS failed"
[ "$FAILS" -eq 0 ]
