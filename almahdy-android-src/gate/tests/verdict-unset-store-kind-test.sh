#!/usr/bin/env bash
# THE GATE STILL WRITES ITS VERDICT WHEN A VARIABLE NOBODY SET IS READ WHILE IT WRITES.
#
# Measured 2026-12-30 on run 52623306778: the suite reached step 31, the gate answered, and then died inside
# fatal() with "run.sh: line 567: STORE_KIND: unbound variable" under `set -u`, leaving ev/verdict.txt truncated
# at `store=` with no store_kind, no commit and no counts. A run that builds an APK and then loses the verdict it
# was writing is worse than one that answers no: the red says nothing about whether the app or the recorder failed.
#
# What this proves: the writer is safe when STORE_KIND is not in the environment at all. It extracts verdict()
# from run.sh by its own braces and runs it with STORE_KIND unset - the shape that crashed - and asserts a file
# with store_kind=unknown rather than an unbound-variable death. It then puts the old line back and asserts the
# fixture really does fail that way, so a green here cannot come from a fixture that cannot fail.
set -uo pipefail
SRC=${1:-almahdy-android-src/gate/run.sh}
[ -f "$SRC" ] || { echo "FAIL: no run.sh at $SRC"; exit 1; }
T=$(mktemp -d) || exit 1
trap 'rm -rf "$T"' EXIT

awk '/^verdict\(\) \{/{f=1} f{print} f&&/^\}$/{exit}' "$SRC" > "$T/verdict.sh"
[ -s "$T/verdict.sh" ] || { echo "FAIL: verdict() could not be extracted from $SRC"; exit 1; }
grep -q 'store_kind=' "$T/verdict.sh" || { echo "FAIL: the extracted writer does not write store_kind"; exit 1; }

harness() {  # harness <verdict.sh> <dir> -> runs the writer with STORE_KIND unset
  local body="$1" d="$2"
  mkdir -p "$d/ev"
  : > "$d/rows.txt"
  cat > "$d/drive.sh" <<EOF
set -u
ROWS=$d/rows.txt
ROWS_COUNT_SH=/nonexistent/rows-count.sh
VERDICT_PRINTED=0
QUARANTINE=0
all_na=0
pass=3; red=0; cnr=0; cnm=0; na=0; donly=0; qrow=0
unset STORE_KIND ALMAHDY_STORE_KIND SITE_HOST ALMAHDY_VERSION GITHUB_SHA
source $body
verdict PASS 0
EOF
  ( cd "$d" && bash drive.sh > out.txt 2>&1 ); echo $?
}

n=0; fail=0
ok() { n=$((n+1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }

RC=$(harness "$T/verdict.sh" "$T/live")
ok 'the writer runs to completion with STORE_KIND unset' '[ "$RC" = 0 ]'
ok 'it writes ev/verdict.txt anyway' '[ -s "$T/live/ev/verdict.txt" ]'
ok 'the verdict names the store kind as unknown rather than leaving the line out' 'grep -q "^store_kind=unknown$" "$T/live/ev/verdict.txt"'
ok 'no unbound-variable death is reported' '! grep -q "unbound variable" "$T/live/out.txt"'
ok 'the fields after it are written too, so the file is not truncated where it used to stop' 'grep -q "^commit=" "$T/live/ev/verdict.txt" && grep -q "^passed=" "$T/live/ev/verdict.txt"'

# the deliberate break: the line the crash happened on, put back
sed "s|echo \"store_kind=\${STORE_KIND:-unknown}\"|echo \"store_kind=\$STORE_KIND\"|" "$T/verdict.sh" > "$T/old.sh"
grep -q 'echo "store_kind=$STORE_KIND"' "$T/old.sh" || { echo "FAIL: the deliberate break did not apply, so the case below proves nothing"; exit 1; }
RC=$(harness "$T/old.sh" "$T/old")
ok 'the old line dies the way it died on run 52623306778' '[ "$RC" != 0 ]'
ok 'and it says unbound variable' 'grep -q "unbound variable" "$T/old/out.txt"'
ok 'and it leaves the file without store_kind, which is the truncation this closes' '! grep -q "^store_kind=" "$T/old/ev/verdict.txt"'

if [ "$fail" = 0 ]; then echo "verdict-unset-store-kind self-test: $n passed"; exit 0; fi
echo "verdict-unset-store-kind self-test: FAILED ($fail of $n)"; exit 1
