#!/usr/bin/env bash
# The publish gate, as one script with two ways in: the build lane runs it as a step, and
# cortex-gate-verdict.yml runs it by hand against any build run's artifact.
#
# It resolves what it was handed, asks the device gate to judge an APK that already exists, proves the run
# it is waiting on is the run that holds that APK, and reads the verdict. It builds nothing and publishes
# nothing. It was a step inline in cortex-android-build.yml until 2026-12-14, when it was skipped twice -
# once by its own bugs, once by a red row above it - so the publish gate went unexercised both times. A check
# that can only be reached by surviving everything upstream of it keeps being unexercised until the night it
# blocks a release that mattered.
#
# Environment it reads:
#   BUILD_RUN_ID   the build run whose artifact holds the APK (required)
#   ARTIFACT       artifact name inside that run (required)
#   VERSION        version to compare an update against (empty: read from the APK name when one is given)
#   BASELINE_TAG   tag of the package this one must update (empty: no update half)
#   GH_TOKEN       token for gh (required)
#
# Exit: 0 the gate is green for this APK; 1 the gate judged it and refused; 3 COULD-NOT-RUN - nothing judged
# it, and nothing may publish.
set -uo pipefail
set -euo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }
# Every input this step was handed must resolve to something real before the gate is asked anything.
# A named baseline whose release carries no APK, an artifact this run never uploaded, a version that
# came out empty: each of those used to fall through into a gate that ran the halves it could and
# said nothing about the one it could not. On 2026-12-14 the baseline read came back empty for a tag
# that does carry its APK and the step dispatched anyway, and its poller threw away the gate run it
# had just created. So: resolve every input, then refuse on any that did not.
fail() { echo "COULD-NOT-RUN: $1"; exit 3; }

# WHAT A FAILED GATE RUN MEANS IS DECIDED BY THE GATE'S OWN LINES, NOT BY A KEYWORD ANYWHERE IN ITS LOG.
# 2026-12-23, CORTEX 5.162.29, gate run 51455280875: the gate ran every case and refused the APK -
#   failures: 0, not measured: 0
#   RESULT: all checks passed
#   FAIL: the log carries a crash or an ANR in com.aethon.omniverse
# - and this step still reported COULD-NOT-MEASURE, because the emulator had printed, one line and ten seconds
# before adb started the daemon itself and the device came up,
#   ERROR        | Unable to connect to adb daemon on port: 5037
# A transient the gate recovered from was read as a dead instrument, and a real finding about the app was thrown
# away. So the gate's verdict lines decide, in this order, and the emulator's chatter is only evidence when the
# gate never spoke:
#   1. a FAIL line  -> the gate judged the APK and refused it (exit 1), and that line is the sentence
#   2. an unmeasured marker (COULD-NOT-RUN / GATE: NOT RUN / "not measured: N" with N above zero)
#                   -> nothing about the APK was measured (exit 3)
#   3. neither      -> the run died before the gate said anything; still could-not-measure (exit 3)
# $1 is the log file. Prints the sentence on stdout and returns 1 (refused) or 3 (could not measure).
classify_gate_log() {
  local log="$1" fails unmeasured chatter
  _strip() { sed -E -e 's/^.*[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z ?//' -e 's/^##\[(error|warning)\]//'; }
  fails=$(grep -aE 'FAIL: ' "$log" | grep -avE '^[0-9:.Z -]*##\[debug\]' | _strip | tail -1 || true)
  unmeasured=$(grep -aiE 'COULD-NOT-RUN|GATE: NOT RUN|could not be measured|not measured: *[1-9]' "$log" | _strip | tail -1 || true)
  chatter=$(grep -aiE 'Unable to connect to adb|adb.*failed with exit code|adb daemon|no devices?|device offline' "$log" | _strip | tail -1 || true)
  # A LOCKED PHONE IS NOT A VERDICT ON THE APP, AND IT IS CHECKED BEFORE THE FAIL LINE ON PURPOSE. On
  # 2026-12-25 (gate run 51805287594) the log carried both "the lock screen was still up after five unlocks"
  # and "the log carries a crash or an ANR in com.aethon.omniverse". The second is what a locked device
  # produces: the app never reaches the foreground, the system ANRs it, and the gate then reports that as a
  # finding about the app. Two sentences, one cause, and the FAIL branch below would have picked the app one.
  # The gate itself now stops at the lock screen (opening.sh and opening-ms.sh exit instead of counting it),
  # and this line makes sure that an older gate, or a later phase that re-locks the device, still cannot turn
  # a locked phone into an APK verdict.
  locked=$(grep -aiE 'the lock screen was still up|measures a locked phone|the device never left its lock screen' "$log" | _strip | tail -1 || true)
  if [ -n "$locked" ]; then
    printf 'COULD-NOT-MEASURE: the device never left its lock screen, so nothing about this APK was measured: %s\n' "$locked"
    return 3
  fi
  if [ -n "$fails" ]; then
    printf 'FAIL: the device gate judged this APK and refused it: %s\n' "$fails"
    return 1
  fi
  if [ -n "$unmeasured" ]; then
    printf 'COULD-NOT-MEASURE: the device gate could not measure this APK: %s\n' "$unmeasured"
    return 3
  fi
  printf 'COULD-NOT-MEASURE: the device gate ended without a verdict on this APK, and the last instrument line it printed was: %s\n' "${chatter:-nothing the log names}"
  return 3
}

# The classifier above is only worth what a fixture proves. Both directions, from the real run:
# a log where the emulator complained and the gate still judged the app must read as a refusal, and a log where
# the emulator complained and the gate never spoke must read as could-not-measure.
if [ "${1:-}" = "--self-test" ]; then
  st_dir=$(mktemp -d); rc=0
  cat > "$st_dir/judged.log" <<'FIXTURE'
2026-12-23T22:40:41.1404203Z ERROR        | Unable to connect to adb daemon on port: 5037
2026-12-23T22:40:50.6232477Z * daemon not running; starting now at tcp:5037
2026-12-23T22:45:40.5142132Z   failures: 0, not measured: 0, frames: 5
2026-12-23T22:45:40.5171600Z RESULT: all checks passed
2026-12-23T22:45:40.5369145Z ##[error]FAIL: the log carries a crash or an ANR in com.aethon.omniverse
FIXTURE
  cat > "$st_dir/dead.log" <<'FIXTURE'
2026-12-23T22:40:41.1404203Z ERROR        | Unable to connect to adb daemon on port: 5037
2026-12-23T22:40:52.0000000Z adb: device offline
FIXTURE
  cat > "$st_dir/notmeasured.log" <<'FIXTURE'
2026-12-23T22:40:41.1404203Z ERROR        | Unable to connect to adb daemon on port: 5037
2026-12-23T22:41:00.0000000Z   failures: 0, not measured: 3, frames: 1
FIXTURE
  got=0; out=$(classify_gate_log "$st_dir/judged.log") || got=$?
  case "$got:$out" in
    1:FAIL:*"crash or an ANR in com.aethon.omniverse"*) echo "PASS self-test: an emulator complaint plus a gate FAIL reads as the gate's refusal" ;;
    *) echo "FAIL self-test: a log the gate judged ($got) came back as: $out"; rc=1 ;;
  esac
  got=0; out=$(classify_gate_log "$st_dir/dead.log") || got=$?
  case "$got:$out" in
    3:*adb*) echo "PASS self-test: an emulator that died before the gate spoke reads as could-not-measure, naming the adb line it printed" ;;
    *) echo "FAIL self-test: a dead emulator ($got) came back as: $out"; rc=1 ;;
  esac
  got=0; out=$(classify_gate_log "$st_dir/notmeasured.log") || got=$?
  case "$got:$out" in
    3:*"not measured: 3"*) echo "PASS self-test: the gate's own 'not measured: 3' reads as could-not-measure" ;;
    *) echo "FAIL self-test: a not-measured gate ($got) came back as: $out"; rc=1 ;;
  esac
  # The real 2026-12-25 log: a locked device AND an ANR in one run. The lock line wins, because the ANR is
  # what a locked device produces, and a run that reports it as the app's fault is a coin flip.
  cat > "$st_dir/locked.log" <<'FIXTURE'
2026-12-25T15:16:20.0000000Z   the lock screen is still up (attempt 5): locked: the screen still says "password" (31 node(s) read)
2026-12-25T15:16:20.1000000Z FAIL: the lock screen was still up after five unlocks, so what this step exists to measure was not measured: 
2026-12-25T15:16:31.7560000Z 4149:12-25 15:16:31.756   520  5538 E ActivityManager: ANR in com.aethon.omniverse (com.aethon.omniverse/.MainActivity)
2026-12-25T15:16:40.0000000Z FAIL: the log carries a crash or an ANR in com.aethon.omniverse
FIXTURE
  got=0; out=$(classify_gate_log "$st_dir/locked.log") || got=$?
  case "$got:$out" in
    3:*"never left its lock screen"*) echo "PASS self-test: a locked device that also logged an ANR reads as could-not-measure, not as an APK verdict" ;;
    *) echo "FAIL self-test: a locked device ($got) came back as: $out"; rc=1 ;;
  esac
  got=0; out=$(classify_gate_log /dev/null) || got=$?
  case "$got" in 3) echo "PASS self-test: a log with nothing in it is could-not-measure, not a pass" ;; *) echo "FAIL self-test: an empty log returned $got"; rc=1 ;; esac
  rm -rf "$st_dir"
  exit $rc
fi

# Outside Actions there is no GITHUB_REPOSITORY, and the script must still know which repository it is
# asking about before it dispatches anything into the void.
REPO="${GITHUB_REPOSITORY:-}"
if [ -z "$REPO" ]; then
  REPO=$(gh repo view --json nameWithOwner --jq .nameWithOwner 2>/dev/null || true)
fi
[ -n "$REPO" ] || fail "this script cannot tell which repository to ask, and without one the gate would be dispatched nowhere"

[ -n "${BUILD_RUN_ID:-}" ] || fail "this step has no run id to hand the gate, so the gate could not know which APK to fetch"
# APK is only set later, once the artifact is found, so a run handed an empty version used to abort here with
# "APK: unbound variable" under set -u - the by-hand entry (cortex-gate-verdict.yml) with version left empty hit it
# on 2026-12-23 (run 51460629292) and reported it as the gate refusing, which it never reached.
if [ -z "${VERSION:-}" ]; then
  VERSION=$(basename "${APK:-}" | sed -n 's/^CORTEX-Android-\(.*\)-release\.apk$/\1/p' || true)
fi
[ -n "${VERSION:-}" ] || fail "the version resolved to nothing: inputs.version was empty and the APK name '${APK:-no APK named yet}' does not carry one, so the gate would compare an update against no version"
[ -n "${ARTIFACT:-}" ] || fail "the artifact name resolved to nothing, so the gate would fetch no binary"
# THE LIST IS READ MORE THAN ONCE. Run 49560311090 uploaded cortex-plain-android--release and this step
# asked for the list a second later: the API answered with only the other artifact, the step refused with
# "has no artifact named", and the artifact appeared in the run's own artifact list minutes later. The
# upload was fine and the gate was looking too soon - a COULD-NOT-RUN that blames the build for the API's
# lag. Ask again for up to a minute before believing the first answer, and say which attempt found it.
found=no
for try in 1 2 3 4 5 6 7; do
  gh api "repos/$REPO/actions/runs/$BUILD_RUN_ID/artifacts" --jq '.artifacts[].name' > /tmp/arts.txt 2>/dev/null \
    || { [ "$try" = 7 ] && fail "the artifact list for run $BUILD_RUN_ID could not be read after seven attempts, so nothing proves '$ARTIFACT' is the binary this run built"; sleep 10; continue; }
  if grep -qx "$ARTIFACT" /tmp/arts.txt; then
    found=yes
    [ "$try" -gt 1 ] && echo "artifact: '$ARTIFACT' appeared on attempt $try of 7 - the upload had landed and the listing was behind it"
    break
  fi
  [ "$try" = 7 ] && break
  echo "artifact: '$ARTIFACT' not listed yet (attempt $try of 7, saw: $(tr '\n' ' ' < /tmp/arts.txt)); waiting"
  sleep 10
done
[ "$found" = yes ] || fail "run $BUILD_RUN_ID has no artifact named '$ARTIFACT' after seven attempts over a minute (it has: $(tr '\n' ' ' < /tmp/arts.txt)), so the gate would fetch nothing"
echo "artifact: '$ARTIFACT' is this run's own, version $VERSION"

# The baseline for the update half: the release this build is meant to update FROM, when the caller named
# one. Without it the gate runs its permission and layout halves and says so; it never invents a baseline,
# because a gate that updates from nothing proves nothing about updating.
#
# Read through the API, not `gh release view --json assets`. That JSON has no browser_download_url field -
# it carries url, which is the API URL and not a download - so a jq filter on browser_download_url matched
# nothing for every asset, and the lookup reported "no apk asset found" for releases that do carry their
# APK. That is the unexplained empty read of 2026-12-14, settled on 2026-12-15 by reading the field list.
OLD_URL=""; OLD_SHA=""; ATTEMPTS=0
if [ -n "${BASELINE_TAG:-}" ]; then
  for attempt in 1 2; do
    ATTEMPTS=$attempt
    OLD_URL=$(gh api "repos/$REPO/releases/tags/$BASELINE_TAG" --jq '.assets[] | select(.name | endswith(".apk")) | .browser_download_url' | head -1 || true)
    SHA_URL=$(gh api "repos/$REPO/releases/tags/$BASELINE_TAG" --jq '.assets[] | select(.name | endswith(".sha256")) | .browser_download_url' | head -1 || true)
    if [ -n "$OLD_URL" ] && [ -n "$SHA_URL" ]; then break; fi
    sleep 3
  done
  if [ -n "$SHA_URL" ]; then OLD_SHA=$(curl -sSL "$SHA_URL" | awk '{print $1}' | head -1 || true); fi
  echo "baseline: $BASELINE_TAG -> apk ${OLD_URL:-none}, sha ${OLD_SHA:-none} (after $ATTEMPTS attempt(s))"
  [ -n "$OLD_URL" ] || fail "$BASELINE_TAG was named as the baseline to update from and $ATTEMPTS reads found no .apk asset in its release, so the update half would have nothing to update from. A gate that updates from nothing is not evidence about updating."
  [ -n "$OLD_SHA" ] || fail "$BASELINE_TAG has an APK but no readable .sha256, so the update half could not prove the bytes it updated from were the released bytes"
else
  echo "baseline: none named, so the gate will run its permission and layout halves only"
fi

BEFORE=$(gh run list --workflow=cortex-device-gate.yml --limit 1 --json databaseId --jq '.[0].databaseId' || echo 0)
# The gate run's identity is the build run it was created for, not the branch it was dispatched
# from: a workflow_dispatch run carries the head of the ref it was dispatched at, and main moves
# under this lane while it builds. Matching on headSha threw away gate run 49396527480, which had
# been created and was queued, and reported COULD-NOT-RUN for a gate that was correct.
DISPATCH=$(gh workflow run cortex-device-gate.yml \
  -f run_id="$BUILD_RUN_ID" \
  -f artifact="$ARTIFACT" \
  -f mode=both \
  -f api_level=34 \
  -f older_apk_url="$OLD_URL" \
  -f older_apk_sha256="$OLD_SHA" \
  -f newer_version="$VERSION" 2>&1) || fail "the gate dispatch was refused: $DISPATCH"
printf '%s\n' "$DISPATCH"
GATE_ID=$(printf '%s' "$DISPATCH" | grep -oE 'runs/[0-9]+' | head -1 | cut -d/ -f2 || true)
if [ -z "$GATE_ID" ]; then
  for i in $(seq 1 30); do
    sleep 10
    GATE_ID=$(gh run list --workflow=cortex-device-gate.yml --limit 5 --json databaseId --jq "[.[] | select(.databaseId > ${BEFORE:-0})] | .[0].databaseId // empty" || true)
    [ -n "$GATE_ID" ] && break
  done
fi
[ -n "$GATE_ID" ] || fail "the gate was dispatched and no run of it appeared within 5 minutes, so nothing judged this APK and nothing may publish"
# An id is not proof of what the run is doing. The run names, in its own record, the artifact and
# the build run it was handed; if that does not match this one, the verdict would be about another
# lane's APK, which is worse than no verdict at all.
# The run's own name is populated a moment after it is created, so a single read right after the dispatch
# comes back with the workflow's name and looks like a mismatch. On 2026-12-15 that read refused a gate run
# that was correct. Read it back until it settles, then judge.
TITLE=""; NAMED=""
for i in $(seq 1 6); do
  TITLE=$(gh run view "$GATE_ID" --json displayTitle --jq '.displayTitle' 2>/dev/null || true)
  case "$TITLE" in
    *"$ARTIFACT"*"$BUILD_RUN_ID"*) NAMED=yes; break ;;
  esac
  sleep 5
done
[ -n "$NAMED" ] || fail "gate run $GATE_ID called itself '${TITLE:-no title}' on 6 reads over 30 s, which does not name $ARTIFACT from run $BUILD_RUN_ID, so it is not a judgement of this APK"
echo "device gate: run $GATE_ID, and its own name says it holds $ARTIFACT from run $BUILD_RUN_ID"
for i in $(seq 1 90); do
  READ=$(gh run view "$GATE_ID" --json status,conclusion --jq '.status + " " + (.conclusion // "")' || echo "unknown ")
  case "$READ" in
    "completed success") echo "PASS: the device gate is green for this APK (run $GATE_ID)"; exit 0 ;;
    completed*)
      # A GATE THAT COULD NOT MEASURE IS NOT A GATE THAT REFUSED. Measured 2026-12-20 on CORTEX 5.87.9:
      # the gate's own rows read "failures: 0, not measured: 3" and the instrument underneath was broken -
      # "Unable to connect to adb daemon on port: 5037", adb exiting 1 twice - yet this line called it a
      # failure, so a dead emulator was indistinguishable from an APK that drew wrong. The refusal stands
      # either way, because publishing on an unmeasured build is not acceptable; what changes is the
      # sentence, so nobody spends an hour hunting a drawing bug that was an adb daemon.
      GATE_LOG=$(mktemp)
      gh run view "$GATE_ID" --log-failed 2>/dev/null > "$GATE_LOG" || true
      set +e
      SENTENCE=$(classify_gate_log "$GATE_LOG"); CLS=$?
      set -e
      rm -f "$GATE_LOG"
      if [ "$CLS" = "1" ]; then
        echo "$SENTENCE"
        echo "  Nothing is published from a build the gate has judged and refused. A person who decides otherwise"
        echo "  writes the reason into the release body."
        exit 1
      fi
      echo "$SENTENCE"
      echo "  Nothing may publish from an unmeasured build. This is not a refusal - the gate never got to"
      echo "  look at the APK - so the next step is another dispatch, not a fix to the product."
      exit 3
      echo "FAIL: the device gate did not pass (run $GATE_ID: $READ). Nothing is published from a build the gate has judged and refused, and a gate that could not run is not a pass either - a person who decides otherwise writes the reason into the release body."; exit 1 ;;
  esac
  sleep 20
done
echo "COULD-NOT-RUN: the device gate (run $GATE_ID) did not finish within 30 minutes, so this APK was never judged and nothing may publish"; exit 3
