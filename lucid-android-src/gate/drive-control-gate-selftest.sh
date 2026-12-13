#!/usr/bin/env bash
# The cases that matter for drive-control-gate.sh, each proved by its own fake gate.
#
# What this has to prove is the pair of claims that keep a gate honest: an unmeasured drive is taken again and
# the retry is recorded, and a failure is not taken again at all. A test that only checked "it retries" would
# pass on a wrapper that also retried failures, which is the defect this exists to prevent.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
DRIVE="$HERE/drive-control-gate.sh"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0
ok() { pass=$((pass+1)); echo "PASS $*"; }
no() { fail=$((fail+1)); echo "FAIL $*"; }

# A fake gate that plays a scripted list of exits, one per drive, and records how many times it was called.
fake() {
  local name="$1"; shift
  local f="$TMP/$name.sh"
  { echo '#!/usr/bin/env bash'
    echo "n=\$(( \$(cat $TMP/$name.count 2>/dev/null || echo 0) + 1 )); echo \$n > $TMP/$name.count"
    echo "case \$n in"
    local i=1
    for e in "$@"; do echo "  $i) echo \"fake $name drive \$n exits $e\"; exit $e;;"; i=$((i+1)); done
    echo "  *) echo \"fake $name drive \$n exits 3 (past the script)\"; exit 3;;"
    echo "esac"
  } > "$f"
  echo "$f"
}
drives() { cat "$TMP/$1.count" 2>/dev/null || echo 0; }
run() { # run <gate> <name> -> sets OUT, RC, ENVFILE
  ENVFILE="$TMP/$2.env"; : > "$ENVFILE"
  OUT="$(GITHUB_ENV="$ENVFILE" GITHUB_STEP_SUMMARY="$TMP/$2.summary" bash "$DRIVE" "$1" 2>&1)"; RC=$?
}
envval() { sed -n "s/^$2=//p" "$TMP/$1.env" | tail -1; }

# 1. An unmeasured drive, then a measured one: green, two drives, and the retry said out loud.
g=$(fake retry 3 0); run "$g" retry
[ "$RC" = 0 ] && ok "3 then 0 exits 0" || no "3 then 0 exited $RC, wanted 0"
[ "$(drives retry)" = 2 ] && ok "3 then 0 was driven twice" || no "3 then 0 was driven $(drives retry) times"
[ "$(envval retry GATE_STATE)" = pass ] && ok "3 then 0 sets GATE_STATE=pass" || no "3 then 0 set GATE_STATE=$(envval retry GATE_STATE)"
echo "$OUT" | grep -q "RETRY:" && ok "3 then 0 prints the retry" || no "3 then 0 printed no RETRY line"
grep -q "driven again" "$TMP/retry.summary" 2>/dev/null && ok "3 then 0 records the retry in the summary" || no "3 then 0 recorded no retry in the summary"

# 2. A genuine failure: red on the first drive, never driven again.
g=$(fake failcase 1); run "$g" failcase
[ "$RC" = 1 ] && ok "1 exits 1" || no "1 exited $RC, wanted 1"
[ "$(drives failcase)" = 1 ] && ok "1 was NOT driven again" || no "1 was driven $(drives failcase) times - a failure must not be retried"
[ "$(envval failcase GATE_STATE)" = fail ] && ok "1 sets GATE_STATE=fail" || no "1 set GATE_STATE=$(envval failcase GATE_STATE)"

# 3. A pass is a pass on the first drive.
g=$(fake first 0); run "$g" first
[ "$RC" = 0 ] && [ "$(drives first)" = 1 ] && ok "0 is one drive and green" || no "0 gave rc=$RC after $(drives first) drives"

# 4. Unmeasured twice: not a red, and not a pass that can publish.
g=$(fake twice 3 3); run "$g" twice
[ "$RC" = 0 ] && ok "3 twice exits 0 (not measured is not a failure)" || no "3 twice exited $RC"
[ "$(envval twice GATE_STATE)" = could_not_run ] && ok "3 twice sets GATE_STATE=could_not_run" || no "3 twice set GATE_STATE=$(envval twice GATE_STATE)"
[ "$(envval twice GATE_STATE)" != pass ] && ok "3 twice cannot satisfy a GATE_STATE=pass publish guard" || no "3 twice set GATE_STATE=pass"
[ "$(drives twice)" = 2 ] && ok "3 twice was bounded at two drives" || no "3 twice was driven $(drives twice) times"

# 5. A missing gate script is could-not-measure, not a pass.
run "$TMP/does-not-exist.sh" missing
[ "$RC" = 3 ] && ok "a missing gate script exits 3" || no "a missing gate script exited $RC"

# 6. The summary always says what happened, on every path - a green run that says nothing is a false green.
for case_name in retry failcase first twice; do
  grep -q "control gate verdict:" "$TMP/$case_name.summary" 2>/dev/null && ok "$case_name writes a verdict line to the summary" || no "$case_name wrote no verdict line to the summary"
done
grep -q "NOT MEASURED" "$TMP/twice.summary" 2>/dev/null && ok "the not-measured case says so in the summary" || no "the not-measured case does not say so in the summary"
grep -q "was driven again" "$TMP/retry.summary" 2>/dev/null && ok "the retry case names the retry in the summary" || no "the retry case does not name the retry in the summary"
grep -q "was driven again" "$TMP/failcase.summary" 2>/dev/null && no "the failure case claims a retry" || ok "the failure case claims no retry"

echo
echo "self-test: $pass passed, $fail failed"
[ "$fail" = 0 ] || exit 1
echo "drive-control-gate: the retry is on 3 and only on 3, it is recorded, and a persistent 3 cannot publish."
