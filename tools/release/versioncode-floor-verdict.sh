#!/usr/bin/env bash
# versioncode-floor-verdict.sh - what versioncode-floor.sh's exit code MEANS, with cases.
#
# WHY. The build step read exit 1 as "versionCode is not above the published floor". A crash inside the gate
# exits 1 too - a missing aapt, an unreadable release - so a crash would have been reported as a version code
# that is too low, which sends the reader at the number instead of at the tool that never ran. An exit code
# that means two things must never decide alone; the gate's own comparison line is the evidence.
#
# usage: versioncode-floor-verdict.sh <rc> <output-file> <version-code>
# Exit: 0 clears the floor, 1 the floor is not cleared (named), 3 could-not-measure.
set -uo pipefail
RC="${1:-}"; OUT="${2:-}"; WANT="${3:-}"

decide() {
  local rc="$1" out="$2" want="$3" cmp
  case "$rc" in
    0) printf 'the published floor was read and this run'"'"'s code %s clears it\n' "$want"; return 0 ;;
    1)
      cmp=$(grep -m1 '^published versionCode:' "$out" 2>/dev/null || true)
      if [ -n "$cmp" ]; then
        printf 'FAIL: versionCode %s is not above the published floor (%s) - an APK that installs over nothing keeps the old app\n' "$want" "${cmp#published versionCode: }"
        return 1
      fi
      printf 'COULD-NOT-RUN: versioncode-floor exited 1 and printed no comparison line, which is how it crashes - nothing here says versionCode %s is too low, and nothing here says it clears the floor\n' "$want"
      return 3 ;;
    *) printf 'COULD-NOT-RUN: versioncode-floor exited %s, which is not one of the endings this step knows, so the floor was not measured\n' "$rc"; return 3 ;;
  esac
}

if [ "${1:-}" = "--self-test" ]; then
  F=0; T=$(mktemp -d)
  printf 'newest published release: lucid-android-v1.0.9\npublished versionCode: 10009; this run carries 10010\nFAIL: versionCode 10010 is not higher than the published 10009\n' > "$T/fail.txt"
  printf 'newest published release: lucid-android-v1.0.9\npublished versionCode: 10009; this run carries 10010\nPASS: versionCode 10010 is above the published 10009\n' > "$T/pass.txt"
  printf 'Traceback (most recent call last):\n  File "<stdin>", line 3\nKeyError: versionCode\n' > "$T/crash.txt"
  : > "$T/empty.txt"
  check() { local label="$1" rc="$2" f="$3" want="$4" needle="$5" got out
    out=$(decide "$rc" "$f" 10010); got=$?
    if [ "$got" != "$want" ] || ! printf '%s' "$out" | grep -qF "$needle"; then
      echo "SELF-TEST FAIL: $label -> exit $got (wanted $want), said: $out"; F=$((F+1)); else echo "PASS: $label -> exit $got"; fi }
  check "clears the floor" 0 "$T/pass.txt" 0 "clears it"
  check "below the floor, named" 1 "$T/fail.txt" 1 "published floor (10009; this run carries 10010)"
  check "a crash with no comparison" 1 "$T/crash.txt" 3 "COULD-NOT-RUN"
  check "an empty exit 1" 1 "$T/empty.txt" 3 "COULD-NOT-RUN"
  check "an unknown ending" 2 "$T/empty.txt" 3 "COULD-NOT-RUN"
  rm -rf "$T"; echo "self-test: $((5-F))/5 cases passed"; [ "$F" = 0 ] || exit 1; exit 0
fi

decide "$RC" "$OUT" "$WANT"
