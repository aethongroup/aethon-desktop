#!/usr/bin/env bash
# pin-check-verdict.sh - what `refresh-look-pin.sh --check`'s exit code MEANS, with cases.
#
# WHY. The deploy step read exit 1 as "the pin is behind what this host serves". --check documents exit 1 as
# "something would change", and a bash or Python error inside the script exits 1 too - so a crash would have
# been reported as a pin that is merely behind, and the reconciler would have been dispatched on the strength
# of it. An exit code that means two things must never decide alone; the script's own line is the evidence.
#
# usage: pin-check-verdict.sh <rc> <output-file>
# Exit: 0 already pinned, 1 the pin is behind (named), 3 could-not-measure.
set -uo pipefail
RC="${1:-}"; OUT="${2:-}"

decide() {
  local rc="$1" out="$2" refresh
  case "$rc" in
    0) printf 'the pin already names what this host serves; nothing to write\n'; return 0 ;;
    1)
      refresh=$(grep -m1 '^refresh ' "$out" 2>/dev/null || true)
      if [ -n "$refresh" ]; then
        printf 'the pin is behind what this host serves (%s); the reconciler will write it\n' "${refresh#refresh }"
        return 1
      fi
      printf 'COULD-NOT-RUN: refresh-look-pin --check exited 1 and printed no "refresh" line, which is how it crashes - nothing here says the pin is behind, and the reconciler is dispatched to find out\n'
      return 3 ;;
    *) printf 'COULD-NOT-RUN: the host or the pin could not be read here (refresh-look-pin --check exited %s); the reconciler is dispatched anyway and will say the same thing in its own log\n' "$rc"; return 3 ;;
  esac
}

if [ "${1:-}" = "--self-test" ]; then
  F=0; T=$(mktemp -d)
  printf 'refresh alhayat-room/lift: version 1.5.246 -> 1.5.262; bytes a1b2 -> c3d4\n' > "$T/behind.txt"
  printf 'ok alhayat-room/lift: already pinned to version 1.5.262 (build vabc) and the bytes 9f8e the host serves\n' > "$T/ok.txt"
  printf 'Traceback (most recent call last):\n  File "<stdin>", line 9\nKeyError: version\n' > "$T/crash.txt"
  : > "$T/empty.txt"
  check() { local label="$1" rc="$2" f="$3" want="$4" needle="$5" got out
    out=$(decide "$rc" "$f"); got=$?
    if [ "$got" != "$want" ] || ! printf '%s' "$out" | grep -qF "$needle"; then
      echo "SELF-TEST FAIL: $label -> exit $got (wanted $want), said: $out"; F=$((F+1)); else echo "PASS: $label -> exit $got"; fi }
  check "already pinned" 0 "$T/ok.txt" 0 "already names what this host serves"
  check "behind, named" 1 "$T/behind.txt" 1 "1.5.246 -> 1.5.262"
  check "a crash with no refresh line" 1 "$T/crash.txt" 3 "COULD-NOT-RUN"
  check "an empty exit 1" 1 "$T/empty.txt" 3 "COULD-NOT-RUN"
  check "could-not-read" 3 "$T/empty.txt" 3 "COULD-NOT-RUN"
  rm -rf "$T"; echo "self-test: $((5-F))/5 cases passed"; [ "$F" = 0 ] || exit 1; exit 0
fi

decide "$RC" "$OUT"
