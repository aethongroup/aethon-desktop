#!/usr/bin/env bash
# Run a gate, and allow it to pass with named unmeasured rows - and only those.
#
# The case this exists for: NUR's gate ended "VERDICT: PASS - the packaged app plays a downloaded surah
# with no network", with one row the app never fed - "[weborigin evidence] the device's logcat carries no
# probe=weborigin line, so the two tap rows have no rect to press from". The offline proof, which is what
# the release is about, passed on a real device in flight mode; one row could not be measured, and the
# gate correctly refused to call that a pass. Publishing anyway must be a decision someone writes down,
# not a hole in the gate.
#
# Three rules, and each has a planted case in gate-allowance.test.sh:
#   1. The allowance names the exact rows. Any unmeasured row not named is a refusal.
#   2. It can never cover a failure. A FAIL line in the output refuses the allowance outright.
#   3. What was allowed is printed, in the gate's own words, so the release body can carry it verbatim.
#
# Usage: gate-allowance.sh <allow-list, comma separated, may be empty> -- <command...>
set -uo pipefail
ALLOW=${1:-}
shift || true
[ "${1:-}" = "--" ] && shift
[ "$#" -gt 0 ] || { echo "gate-allowance: no command was given" >&2; exit 2; }

OUT=$(mktemp); trap 'rm -f "$OUT"' EXIT
"$@" 2>&1 | tee "$OUT"
rc=${PIPESTATUS[0]}

# AN EMPTY ev/ IS A HOLE IN THE EVIDENCE, NOT A SHORTAGE OF PICTURES. Measured 2026-12-31, run 53023637892: the
# gate was stopped at its 22-minute ceiling with sixty tile evictions, wrote no frames, and the evidence step
# downstream could only say "nothing wrote ev/". That is now three runs with no pictures, and nobody can tell
# a guest that could not draw from a screen that was broken. So when the gate does not finish, the reason it
# gave is written into ev/ - the artifact then carries the fact even when there are no frames to carry, and a
# reader is never left with an empty directory that means either "nothing to see" or "nothing was looked at".
if [ "$rc" -ne 0 ] && [ -z "$(find ev -type f 2>/dev/null | head -1)" ]; then
  mkdir -p ev 2>/dev/null || true
  {
    echo "COULD-NOT-RUN: the gate exited $rc and wrote no frames, so this run carries no pictures."
    echo "recorded $(date -u +%Y-%m-%dT%H:%M:%SZ) by tools/release/gate-allowance.sh"
    echo "the gate's own last rows, which say what it could not measure:"
    grep -v '^[[:space:]]*$' "$OUT" 2>/dev/null | tail -20 | sed 's/^/  /'
  } > ev/could-not-run.txt 2>/dev/null || true
  echo "gate-allowance: the gate wrote no frames, so ev/could-not-run.txt carries its reason instead"
fi

if [ "$rc" -eq 0 ]; then exit 0; fi
if [ "$rc" -ne 3 ]; then
  echo "gate-allowance: the gate exited $rc, which is not a could-not-measure, so no allowance applies"
  exit "$rc"
fi

if grep -qE '^FAIL[ :]|^FAIL\||\] FAIL' "$OUT"; then
  echo "gate-allowance: REFUSED - the gate reported a failure, and an allowance never covers a failure"
  exit 1
fi

# Every row the gate said it could not measure, by the name it gave it.
# The id may be indented: a row printed inside a nested check carries the indent of its section, and the
# first version of this reader anchored NOT MEASURED at column 0, so the screen-off row in run 51153638455
# named itself and this still read zero rows. Whitespace before the marker is layout, not meaning; the
# bracketed id is what is required, and a line without one still matches nothing.
mapfile -t ROWS < <(sed -n -E 's/^ *NOT MEASURED \[([^]]+)\].*/\1/p; s/^ *COULD-NOT-MEASURE - \[([^]]+)\].*/\1/p' "$OUT" | sort -u)
if [ "${#ROWS[@]}" -eq 0 ]; then
  echo "gate-allowance: REFUSED - the gate exited 3 and named no unmeasured row, so there is nothing this allowance could name"
  exit 3
fi

IFS=',' read -r -a WANT <<< "$ALLOW"
is_allowed() { local r=$1 w; for w in "${WANT[@]}"; do [ "$(printf '%s' "$w" | sed 's/^ *//; s/ *$//')" = "$r" ] && return 0; done; return 1; }

extra=()
for r in "${ROWS[@]}"; do is_allowed "$r" || extra+=("$r"); done
if [ "${#extra[@]}" -gt 0 ]; then
  echo "gate-allowance: REFUSED - the gate could not measure rows this run was not allowed to leave unmeasured:"
  printf '  - %s\n' "${extra[@]}"
  exit 3
fi

# What was allowed, in the gate's own words, in one place: the release body reads this file rather than
# paraphrasing it, so what a reader sees is what the gate could not see.
if [ -n "${ALLOW_FILE:-}" ]; then
  {
    echo "The emulator gate could not measure these rows on this run, and this release was published with them named:"
    for r in "${ROWS[@]}"; do
      echo "- [$r] $(sed -n -E "s/^ *((NOT MEASURED|COULD-NOT-MEASURE) - )?(\\(waived [^)]*\\) )?\[$r\] ?(\\(waived [^)]*\\) )?//p" "$OUT" | head -1)"
    done
  } > "$ALLOW_FILE"
fi
echo "gate-allowance: ALLOWED - the gate exited 3 and every row it could not measure was named by this run:"
for r in "${ROWS[@]}"; do
  echo "  allowed: $r"
  sed -n "s/^\(NOT MEASURED\| *COULD-NOT-MEASURE\) - \[$r\].*/  the gate said: &/p" "$OUT" | head -1
done
exit 0
