#!/usr/bin/env bash
# A publish script that prints FAIL and returns 0 must not leave a green step behind it.
#
# 11 December, deploy 48679362485: the web release refused to replace the bytes under an existing tag,
# said so with "[web-release] FAIL: ... nothing is replaced here", and the step concluded success -
# because the call was `node publish-web-release.mjs ... | tee /tmp/publish.txt` and, under `set -e`, the
# exit status of a pipeline is tee's. The refusal was real, printed, and worth nothing.
#
# So two things are checked, and both of them fail the step:
#   1. the script's own exit code, read through the pipeline rather than through tee
#   2. the log itself: any line the publisher marks FAIL fails the step whatever the exit code said
#
# usage: publish-log-gate.sh --log FILE --rc N [--marker '[web-release] FAIL']
# exit: 0 the log and the code agree that nothing failed / 1 they do not / 3 nothing could be read
# selftest: --selftest proves all three endings against fixtures it writes itself
set -u
MARKER='[web-release] FAIL'; LOG=''; RC=''
while [ $# -gt 0 ]; do
  case "$1" in
    --log) LOG="$2"; shift 2;;
    --rc) RC="$2"; shift 2;;
    --marker) MARKER="$2"; shift 2;;
    --selftest) SELFTEST=1; shift;;
    *) echo "unknown argument: $1" >&2; exit 3;;
  esac
done

judge() { # log rc marker -> 0 | 1 | 3
  local log="$1" rc="$2" marker="$3"
  if [ ! -f "$log" ]; then echo "COULD NOT MEASURE: there is no log at $log, so nothing about the publish was read"; return 3; fi
  case "$rc" in ''|*[!0-9-]*) echo "COULD NOT MEASURE: the exit code came back as '$rc', which is not a number"; return 3;; esac
  if grep -qF "$marker" "$log"; then
    echo "FAIL: the publisher printed \"$marker\" and this step would otherwise have been green (exit code was $rc). The line it printed:"
    grep -F "$marker" "$log" | head -3
    return 1
  fi
  if [ "$rc" -ne 0 ]; then
    echo "FAIL: the publisher exited $rc and printed no \"$marker\" line, so it failed without saying why. Nothing is treated as published."
    tail -5 "$log"
    return 1
  fi
  echo "PASS: the publisher exited 0 and printed no FAIL line"
  return 0
}

if [ "${SELFTEST:-0}" = 1 ]; then
  d=$(mktemp -d); fail=0
  printf 'ok\n[web-release] FAIL: bytes under the tag differ\n' > "$d/printed-fail.txt"
  printf 'ok\npublished lucid-v7ba5ddb\n' > "$d/clean.txt"
  printf 'boom\n' > "$d/quiet-fail.txt"
  # 1. FAIL line, exit 0 - the exact shape of 48679362485
  if judge "$d/printed-fail.txt" 0 "$MARKER" >/dev/null; then echo "SELFTEST FAIL: a FAIL line with exit 0 passed the gate"; fail=1; else echo "selftest ok: FAIL line with exit 0 is refused"; fi
  # 2. clean log, exit 0
  if judge "$d/clean.txt" 0 "$MARKER" >/dev/null; then echo "selftest ok: a clean log with exit 0 passes"; else echo "SELFTEST FAIL: a clean log was refused"; fail=1; fi
  # 3. non-zero exit, no FAIL line
  if judge "$d/quiet-fail.txt" 7 "$MARKER" >/dev/null; then echo "SELFTEST FAIL: a non-zero exit with no FAIL line passed"; fail=1; else echo "selftest ok: a non-zero exit is refused even without a FAIL line"; fi
  # 4. nothing to read
  judge "$d/missing.txt" 0 "$MARKER" >/dev/null; [ $? -eq 3 ] && echo "selftest ok: a missing log is COULD NOT MEASURE (3)" || { echo "SELFTEST FAIL: a missing log did not answer 3"; fail=1; }
  rm -rf "$d"
  [ "$fail" -eq 0 ] && { echo "SELFTEST PASS"; exit 0; } || exit 1
fi

judge "$LOG" "$RC" "$MARKER"
