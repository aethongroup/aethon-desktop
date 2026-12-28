#!/usr/bin/env bash
# The DATUM TV publish-proof rule, proved in both directions: it refuses the two defects of 2026-12-27 and it
# passes the lane that fixes them.
#
# Why a fixture at all, and why this one is separate from the checker's --self-test: the self-test calls the
# checker's own functions, which proves the logic and nothing about the command line the workflow actually
# runs. This file runs the same commands the workflow runs - `--log ... --proof-exit-file ...` from real files
# on disk, and `--workflow ...` against real YAML - and it refuses the shapes the lane is not allowed to have:
# a device gate that installs the debug package, a gate with no install-over case, and a publish that does not
# ask for the proof. The last case is the tree's own workflow, which is the one the rule exists to protect.
#
# Run by tools/ci/run-rule-fixtures.sh on every push.
set -uo pipefail
# A TEST THAT COULD NOT RUN IS NOT A PASS. python3 runs the checker, and a machine without it would leave every
# case below comparing against an empty output - the count case would then report "no summary line" as though the
# checker were broken. That is a fact about this machine, and it exits 3 rather than deciding anything.
command -v python3 >/dev/null 2>&1 || { echo "datum-tv-publish-proof.test: no python3 on this machine, so the checker was never run - nothing about the rule was proved here"; exit 3; }
cd "$(dirname "$0")/../.." || exit 3
CHECKER=tools/ci/datum-tv-publish-proof.py
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
bad=0
cases=0

st_pass() { cases=$((cases + 1)); echo "PASS: $*"; }
st_fail() { cases=$((cases + 1)); bad=$((bad + 1)); echo "FAIL: $*"; }

run_case() {  # <name> <wanted-exit> <command...>
  local name="$1" want="$2"; shift 2
  local got=0
  "$@" > "$TMP/out" 2>&1 || got=$?
  if [ "$got" = "$want" ]; then
    st_pass "$name (exit $got)"
  else
    st_fail "$name expected exit $want, got $got"
    sed 's/^/    /' "$TMP/out" | tail -6
  fi
}

# 1. THE CHECKER'S OWN CASES, AND THE COUNT. A suite that prints no summary is a suite whose cases are unknown,
#    and one that runs zero cases and exits 0 is the shape this repository has been bitten by before.
out=$(python3 "$CHECKER" --self-test 2>&1) || true
line=$(printf '%s\n' "$out" | grep -E '^self-test: [0-9]+/[0-9]+$' | tail -1)
if [ -n "$line" ] && [ "${line#self-test: }" = "$(printf '%s' "${line#self-test: }" | cut -d/ -f2)/$(printf '%s' "${line#self-test: }" | cut -d/ -f2)" ] \
   && [ "$(printf '%s' "${line#self-test: }" | cut -d/ -f1)" -gt 0 ]; then
  st_pass "the checker's own cases all behave ($line)"
else
  st_fail "the checker's own cases did not all behave: ${line:-<no summary line>}"
  printf '%s\n' "$out" | tail -8 | sed 's/^/    /'
fi

# 2. THE RUNTIME GATE, ON REAL FILES. The line the device gate writes, and the exit code it records.
LINE='UPGRADE PROOF: device sdk_gphone64 api 33 (emulator=1) | previous com.datum.tv 1.0.7 (10007) | new 1.0.8 (versionCode 10008) | installed over the previous build with nothing removed, opened, and is the foreground window'
printf 'PASS: com.datum.tv 1.0.8 (versionCode 10008) installed, started, and is the foreground window\n%s\n' "$LINE" > "$TMP/good.log"
printf '0\n' > "$TMP/good.exit"
printf 'PASS: com.datum.tv 1.0.8 (versionCode 10008) installed, started, and is the foreground window\n' > "$TMP/noline.log"
printf '1\n' > "$TMP/failed.exit"
: > "$TMP/empty.log"

run_case "a proof log with the line, from a proof that exited 0, publishes" 0 \
  python3 "$CHECKER" --log "$TMP/good.log" --proof-exit-file "$TMP/good.exit"
run_case "a proof log with no line starting UPGRADE PROOF refuses" 1 \
  python3 "$CHECKER" --log "$TMP/noline.log" --proof-exit-file "$TMP/good.exit"
run_case "an empty proof log could not measure" 3 \
  python3 "$CHECKER" --log "$TMP/empty.log" --proof-exit-file "$TMP/good.exit"
run_case "a missing proof log could not measure" 3 \
  python3 "$CHECKER" --log "$TMP/absent.log" --proof-exit-file "$TMP/good.exit"
run_case "the line from a proof that exited 1 refuses" 1 \
  python3 "$CHECKER" --log "$TMP/good.log" --proof-exit-file "$TMP/failed.exit"

# 3. THE SHAPE GATE, ON YAML THE LANE IS NOT ALLOWED TO HAVE. Each fixture breaks one rule and nothing else, so a
#    refusal here names the rule rather than the file being wrong in general.
good_script='set -eu
APK="$GITHUB_WORKSPACE/datum-tv-release.apk"
[ -s "$APK" ] || APK="$GITHUB_WORKSPACE/datum-tv-debug.apk"
adb install -r "$APK"
bash "$GITHUB_WORKSPACE/tools/release/apk-install-proof.sh" --apk "$APK" --upgrade-from "$PREVIOUS_APK"'

fixture() {  # <file> <gate-script> <with-proof-step: yes|no>
  {
    echo "jobs:"
    echo "  build:"
    echo "    steps:"
    echo "      - name: device gate"
    echo "        uses: ./.github/actions/android-emu"
    echo "        with:"
    echo "          script: |"
    printf '%s\n' "$2" | sed 's/^/            /'
    if [ "$3" = yes ]; then
      echo "      - name: the publish carries the install-over proof"
      echo "        run: python3 tools/ci/datum-tv-publish-proof.py --log proof.log --proof-exit 0"
    fi
    echo "      - name: publish"
    echo "        run: gh release create t datum-tv-release.apk"
  } > "$1"
}

fixture "$TMP/debug.yml" 'set -eu
adb install -r "$GITHUB_WORKSPACE/datum-tv-debug.apk"' yes
fixture "$TMP/noupgrade.yml" 'set -eu
APK="$GITHUB_WORKSPACE/datum-tv-release.apk"
adb install -r "$APK"
bash tools/release/apk-install-proof.sh --apk "$APK"' yes
fixture "$TMP/noask.yml" "$good_script" no

run_case "a device gate that installs the debug package refuses" 1 python3 "$CHECKER" --workflow "$TMP/debug.yml"
run_case "a device gate with no --upgrade-from refuses" 1 python3 "$CHECKER" --workflow "$TMP/noupgrade.yml"
run_case "a publish with no proof step before it refuses" 1 python3 "$CHECKER" --workflow "$TMP/noask.yml"

# 4. THE LANE IN THIS TREE. This is the case that makes the three above mean something: the shapes are what the
#    lane may not be, and this is what it is.
run_case "the DATUM TV lane in this tree passes its own shape" 0 \
  python3 "$CHECKER" --workflow .github/workflows/datum-tv-android.yml

echo "self-test: $((cases - bad))/$cases"
[ "$bad" -eq 0 ] || { echo "FAIL: $bad of $cases case(s) did not behave - the publish-proof rule is not proved"; exit 1; }
echo "PASS: the publish-proof rule refuses both defects and passes the lane that fixes them"
exit 0
