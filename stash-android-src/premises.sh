#!/usr/bin/env bash
# THE PREMISES: the checks that must pass before anything is built or shipped, in one place.
#
# WHY THIS FILE EXISTS. On 2026-12-29 this lane built STASH five times, ran its unit tests and reported
# "GATE OK, pass=443" - and CI then failed the push on two empty catch blocks. The checks were not wrong;
# they were not run. They lived as five `python3 ...` lines inside the build workflow, and the local build
# ran none of them, so "tested before sending" was a claim about a subset nobody had enumerated. A lane
# that runs 36 of 40 checks and says green is honest and still wrong.
#
# So the list lives here, once. build.sh runs this file before it compiles anything, and the workflow
# calls the same file instead of repeating the list - the two cannot drift, because there is nothing to
# drift from.
#
# Three outcomes, never two: a check that passes, a check that fails, and a check that could not be run
# here (a missing tool). The third is printed by name in the summary, because a premise that quietly
# skips is the same defect one level up.
#
#   bash stash-android-src/premises.sh          # run every premise
#   PREMISES=0 ./build.sh ...                   # skip them, loudly, and say the build proves nothing
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/.." && pwd)

# THE ROOT IS A PRECONDITION, CHECKED BEFORE ANYTHING RUNS. Every path below is absolute, so this script
# works from any working directory - but it only works against THIS tree, and a copy of stash-android-src
# without the repository root beside it has no tools/release, no debt record and no parity tool. The
# difference matters because of what the failure would look like otherwise: a tool dying on a missing
# directory is a check that did not run, and this script's summary line would be the only thing standing
# between that and a green. A wrong tree is a broken invocation, not a missing tool, so it says so in one
# sentence and stops before any check can report on a tree it never found.
for need in "$HERE/app/src" "$HERE/tests/Tests.java" "$ROOT/tools/release/i18n-key-parity-stash.json" \
            "$ROOT/tools/release/i18n-key-parity.mjs"; do
  if [ ! -e "$need" ]; then
    echo "PREMISE FAIL: this is not the STASH tree root - $need is not there, so the premises were not run against a tree and nothing below would mean anything."
    echo "  measured at: $ROOT (from $HERE)"
    echo "=== PREMISES: 0 passed, 1 failed, 0 not measured"
    exit 1
  fi
done
echo "=== premises: measuring the tree at $ROOT"
PASSED=0; FAILED=0; UNMEASURED=0; UNMEASURED_NAMES=""

ok()   { echo "PREMISE PASS: $1"; PASSED=$((PASSED+1)); }
bad()  { echo "PREMISE FAIL: $1"; FAILED=$((FAILED+1)); }
miss() { echo "PREMISE NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); UNMEASURED_NAMES="$UNMEASURED_NAMES $2"; }

need_python() { command -v python3 >/dev/null 2>&1; }
need_node()   { command -v node >/dev/null 2>&1; }

run() { # name command...
  local name="$1"; shift
  if "$@" > /tmp/premise.out 2>&1; then
    ok "$name"
  else
    bad "$name"
    echo "----- $name, last 25 lines"
    tail -25 /tmp/premise.out | sed 's/^/  /'
    echo "-----"
  fi
}

echo "=== premises: the checks the workflow runs, run here first"

if need_python; then
  run "the tree is safe to build and to ship (release-checks.py)" python3 "$HERE/tools/release-checks.py"
  run "the release checks can say no (release-checks-selftest.py)" python3 "$HERE/tests/release-checks-selftest.py"
  run "the AAR verifier can say no (verify-aar-selftest.py)" python3 "$HERE/tests/verify-aar-selftest.py"
  run "every empty catch is accounted for (catch-audit.py)" python3 "$HERE/tools/catch-audit.py"
  run "the catch audit can say no (catch-audit-selftest.py)" python3 "$HERE/tests/catch-audit-selftest.py"
else
  miss "every premise that needs python3" "python3"
fi

# THE CRASH READER HAS TO BE ABLE TO SAY NO, because it is the instrument that answers "why did the app die"
# and an instrument that always prints something is worse than none. Its selftest plants our own crash, another
# process's crash, a log with no crash and a missing file, and requires four different answers.
if need_python; then
  run "the crash reader can tell a crash from a kill (crash-excerpt selftest)" \
    bash "$ROOT/tools/android/crash-excerpt.sh" --self-test
else
  miss "the crash reader can tell a crash from a kill (crash-excerpt selftest)" "bash"
fi

# EVERY PACK'S PROVENANCE RECORD HAS TO DESCRIBE THE PACK THAT IS THERE. This is the check that caught the
# Arabic pack on 2026-12-29: eleven keys were added to ar.properties in two commits and its record still
# described the 128-key pack from 25 December, so the record was refused rather than summed. It belongs
# here for the same reason everything else on this list does - a check nobody runs before sending is a
# check that reports on a tree the sender never looked at.
if need_python; then
  run "every pack's provenance record describes its own bytes (pack-provenance)" \
    bash -c 'cd "$1" && python3 tools/i18n/pack-provenance.py --root . --packs stash-android-src/app/assets/locales --en en.properties --check' _ "$ROOT"
else
  miss "every pack's provenance record describes its own bytes (pack-provenance)" "python3"
fi

# The i18n parity record is a gate, not a note: it counts every string each pack is missing and refuses a
# key that is short in more packs than the record declares, or a debt whose date has passed. Until
# 2026-12-29 nothing in this repository ran it - the record could go stale while every other gate stayed
# green, and its expiry dates would have fired on a number nobody re-measured.
if need_node; then
  # The tool resolves its --web, --dir and --debt paths against the working directory, so it is run from
  # the repository root: from anywhere else it looks for a tree that is not there and dies on a path.
  run "the locale packs carry every key, or the debt says why not (i18n-key-parity)" \
    bash -c 'cd "$1" && node tools/release/i18n-key-parity.mjs --web stash-android-src/app/assets --dir stash-android-src/app/assets/locales --debt tools/release/i18n-key-parity-stash.json' _ "$ROOT"
else
  miss "the locale packs carry every key (i18n-key-parity)" "node"
fi

echo "=== PREMISES: $PASSED passed, $FAILED failed, $UNMEASURED not measured${UNMEASURED_NAMES:+ (not measured:${UNMEASURED_NAMES} )}"
[ "$FAILED" -eq 0 ] || exit 1
exit 0
