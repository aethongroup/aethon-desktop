#!/usr/bin/env bash
# Run the pin row out of run.sh with stubs, under the same shell options, so the shape that killed four
# dispatches on 2026-12-19 - `DEFAULT_TILES: unbound variable` under set -u - is caught here in a second
# instead of on a guest in six minutes.
#
# It is not a test of the app and it does not pretend to be: the probes answer with nothing, and the row must
# still reach a verdict of NOT MEASURED rather than dying. Two runs: one where the probes answer nothing, one
# where they answer a full reading, so both the could-not-run path and the judged path are exercised.
set -u
G=$(cd "$(dirname "$0")" && pwd)
ROW=$(mktemp)
trap 'rm -f "$ROW"' EXIT

python3 - "$G/run.sh" "$ROW" <<'PY'
import sys
src = open(sys.argv[1], encoding='utf-8').read().splitlines(True)
start = next(i for i, l in enumerate(src) if l.startswith('echo "--- do pinned tiles survive'))
end = next(i for i, l in enumerate(src) if l.startswith('echo "  $(python3 "$G/bridges.py" restore-pins'))
open(sys.argv[2], 'w', encoding='utf-8').write(''.join(src[start:end]))
PY

run_row() {  # <label> <mode> <must appear>
  local label=$1 mode=$2 must=$3 out rc
  out=$(
    set -u
    NM=0
    verdict_fail() { echo "VERDICT_FAIL: $*"; }
    adb() { return 0; }
    wait_layout() { return 0; }
    sleep() { return 0; }
    bridges() {
      case "$1:$MODE" in
        restore-pins:*) echo "pins restored to the app defaults" ;;
        fit:dead) return 1 ;;
        fit:live) echo '{"tiles":8,"gridFound":true}' ;;
        pin-all:dead) return 1 ;;
        pin-all:live) echo '{"pinned":24,"tiles":31}' ;;
        pins-state:dead) return 1 ;;
        pins-state:live) echo '{"store":["files","term","notes","set","mon","calc","about","edit"],"dock":["files","term","notes","set","mon","calc"],"chip":"+2","defpins":["files"]}' ;;
      esac
    }
    python3() {  # only bridges.py is stubbed; the judges and inline python run for real
      if [ "$1" = "$G/bridges.py" ]; then bridges "$2"; return $?; fi
      command python3 "$@"
    }
    MODE=$mode
    # shellcheck disable=SC1090
    . "$ROW"
    echo "ROW ENDED: NM=$NM"
  ) 2>&1
  rc=$?
  if [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -qF -- "$must"; then
    echo "PASS: $label -> $(printf '%s' "$out" | grep -F -- "$must" | head -1 | cut -c1-110)"
  else
    echo "FAIL: $label (exit $rc), it does not say \"$must\":"
    printf '%s\n' "$out" | sed 's/^/    /'
    return 1
  fi
}

RC=0
run_row "the probes answer nothing: NOT MEASURED, not a crash" dead "COULD-NOT-RUN" || RC=1
run_row "a full reading: the store and the dock are judged" live "PASS: a pinned launcher survives" || RC=1

# The shape that failed on 2026-12-19: the row must not read a variable nothing sets.
if grep -nE '\$\{?DEFAULT_TILES' "$ROW" >/dev/null 2>&1; then
  if ! grep -qE '^DEFAULT_TILES=' "$ROW"; then
    echo "FAIL: the row reads DEFAULT_TILES and never sets it - this is the unbound variable that killed four dispatches"
    RC=1
  fi
fi
[ "$RC" -eq 0 ] && echo "pin row: it runs to a verdict on both paths"
exit "$RC"
