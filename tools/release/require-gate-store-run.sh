#!/usr/bin/env bash
# Is there a green gate-store run for the cut this publish is about to ship?
#
# Usage:
#   require-gate-store-run.sh --repo <owner/repo> --run <run-id> --version <v> --version-code <n> \
#                             --store <gate host> --commit <sha> [--source <path>]
#
# --source is the app's own source tree (almahdy-android-src). It is required only when the gate-store run
# and this publish are on different commits, and then the difference is read: an empty diff means the
# measurement is about this app, a diff means it is not.
#
# The verdict must name the commit the gate-store run measured, not the commit this publish ships. When the
# two are the same commit that is one fact; when they differ, --source is what makes them one app, and the
# success line names both. Measured 2026-12-16: the source-diff block accepted a later commit and line 238 then
# refused any verdict that did not name it, so --source could never succeed and a publish could only happen in
# the minutes when main stood still - which is not a rule, it is a race with the rest of the tree.
#
# Exit 0: that run measured this exact cut on the gate store, and its verdict is PASS. The rows it judged
#         are the rows this publish stands on, and it prints them.
# Exit 1: it did not - a named mismatch, or a verdict that is not a pass. Nothing ships.
# Exit 3: the answer could not be read at all (no gh, no artifact, an unreadable verdict). Nothing ships,
#         and this is not a finding about the app.
#
# Why this exists. ALMAHDY's gate signs in to the store to judge the back button, the nav button, the
# control tap, the camera and his mode. The fixture account lives on the gate store, which is disposable;
# the yard's real store never carries one, by rule. So on 2026-12-16 a publish dispatch against the real
# store measured 20 rows and refused to call itself a pass on six it could not resolve for want of a
# session - an honest verdict that made the release impossible, which is a gate that lies one step later.
# The measuring store and the publishing store are now two dispatches. The gate store proves the session
# rows; the publish dispatch does not re-run them; and what replaces the strength of "this run passed" is
# this file: the publish must name a completed, successful gate-store run whose own verdict file says
# PASS for this version, this version code, this store and this commit.
#
# A red row is still the app. A verdict that is not PASS - FAILED, COULD-NOT-RUN, COULD-NOT-MEASURE,
# QUARANTINED - does not stand in for one, because the gate-store run is the one that was supposed to
# settle those rows and did not.
set -u

# The refusals this file can raise, by id, and the sentence each one says. Declared rather than counted out
# of the source: tools/ci/refusal-contract.py reads this list and the list the self-test fires, and reports
# an id nothing fires instead of a number that looks healthy.
REFUSALS_SH="$(dirname "$0")/../ci/refusals.sh"
[ -f "$REFUSALS_SH" ] || { echo "COULD-NOT-RUN: $REFUSALS_SH is missing, so this file cannot declare its refusals and its self-test would not be read"; exit 3; }
. "$REFUSALS_SH"

declare_refusal unknown-argument 'COULD-NOT-RUN: an argument this does not read'
declare_refusal missing-arguments 'COULD-NOT-RUN: nothing was checked, because arguments were not given'
declare_refusal gh-missing 'COULD-NOT-RUN: gh is not on PATH'
declare_refusal run-unreadable 'COULD-NOT-RUN: the run could not be read'
declare_refusal run-empty 'COULD-NOT-RUN: the run answered nothing'
declare_refusal status-unreadable 'COULD-NOT-RUN: the run status could not be read'
declare_refusal conclusion-missing 'COULD-NOT-RUN: the run is completed and names no conclusion'
declare_refusal fetch-failed 'COULD-NOT-RUN: the measured commit could not be fetched'
declare_refusal diff-unreadable 'COULD-NOT-RUN: the difference between the two commits could not be read'
declare_refusal temp-dir 'COULD-NOT-RUN: no temp dir, so the verdict could not be fetched'
declare_refusal artifact-missing 'COULD-NOT-RUN: the run has no readable verdict artifact'
declare_refusal verdict-file-missing 'COULD-NOT-RUN: the artifact holds no verdict.txt'
declare_refusal field-missing 'COULD-NOT-RUN: the verdict names no field'
declare_refusal failed-not-a-number 'COULD-NOT-RUN: the failed count is not a number'
declare_refusal run-not-finished 'FAIL: the run has no conclusion yet'
declare_refusal wrong-workflow 'FAIL: the run is not the ALMAHDY build-and-gate workflow'
declare_refusal run-not-completed 'FAIL: the run is not completed, so it has no verdict to stand on yet'
declare_refusal run-not-success 'FAIL: the run did not finish success'
declare_refusal no-source 'FAIL: two commits and no --source was named'
declare_refusal source-changed 'FAIL: the app is not the same in the two commits'
declare_refusal red-row 'FAIL: the run recorded failed row(s)'
declare_refusal verdict-not-pass 'FAIL: the verdict is not PASS'
declare_refusal version-mismatch 'FAIL: the verdict measured another version'
declare_refusal version-code-mismatch 'FAIL: the verdict measured another versionCode'
declare_refusal store-mismatch 'FAIL: the verdict came from another gate store'
declare_refusal commit-mismatch 'FAIL: the verdict names another commit'

if [ "${1:-}" = "--self-test" ] || [ "${1:-}" = "--refusals" ]; then
  # --refusals runs the same cases and then prints the two lists; the case chatter goes to stderr so the JSON
  # is what a reader of stdout gets. The contract is one reader for both languages, and it reads the end.
  exec 3>&1
  [ "${1:-}" = "--refusals" ] && exec 1>&2
  # Every refusal below, and the pass, walked against a stub gh. The stub is the point: each case sets what
  # the run says and what its verdict artifact holds, so a case proves the comparison and not the network.
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so no case was exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin"
  cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -u
case "${1:-} ${2:-}" in
  "run view") [ -n "${META:-}" ] || { echo "no meta" >&2; exit 1; }; cat "$META" ;;
  "run download")
    d=""; while [ $# -gt 0 ]; do [ "$1" = "--dir" ] && d=${2:-}; shift; done
    [ -n "$d" ] || exit 1
    [ -n "${VERDICT:-}" ] || exit 1
    mkdir -p "$d"
    [ -n "${ARTIFACT_NO_VERDICT:-}" ] && exit 0
    cp "$VERDICT" "$d/verdict.txt" ;;
  "api "*)
    # What the run holds. The download failing and the artifact being absent are different findings, and this
    # is how the script tells them apart.
    printf '%s\n' "${ARTIFACTS:-}" ;;
  "api")
    printf '%s\n' "${ARTIFACTS:-}" ;;
  *) echo "stub gh: unhandled: $*" >&2; exit 1 ;;
esac
STUB
  chmod +x "$st/bin/gh"
  export PATH="$st/bin:$PATH"
  # The source-diff path asks git two questions - can this commit be fetched, and is the app's source the same
  # in the two commits. Both are stubbed here, so each case proves the comparison rather than the network.
  cat > "$st/bin/git" <<'STUB'
#!/usr/bin/env bash
case "${1:-}" in
  fetch) exit "${GIT_FETCH_RC:-0}" ;;
  diff)
    case "${2:-}" in
      --quiet) exit "${GIT_DIFF_QUIET_RC:-0}" ;;
      --name-only) printf '%s\n' "${GIT_DIFF_FILES:-}"; exit 0 ;;
    esac ;;
esac
exit 0
STUB
  chmod +x "$st/bin/git"
  GIT="$st/bin/git"; export GIT
  n=0; bad=0
  st_ok() { echo "PASS self-test: $1"; }
  st_bad() { bad=$((bad+1)); echo "SELF-TEST FAIL $1 :: $2"; }
  # What the run says about itself.
  meta() { printf '{"status":"%s","conclusion":"%s","headSha":"%s","workflowName":"%s"}' "$1" "$2" "$3" "$4" > "$st/meta.json"; META="$st/meta.json"; export META; }
  # What its verdict artifact holds.
  verdict() { printf 'verdict=%s\nversion=%s\nversion_code=%s\nstore=%s\ncommit=%s\nfailed=%s\npassed=%s\n' "$@" > "$st/verdict.txt"; VERDICT="$st/verdict.txt"; export VERDICT; }
  meta completed success bbb "Almahdy Android build and gate"
  run_case() { # <id|-> <name> <want rc> <want text> [args...]
    _id=$1; _name=$2; _want=$3; _text=$4; shift 4
    n=$((n+1))
    _out=$(bash "$0" "$@" 2>&1) && _rc=0 || _rc=$?
    if [ "$_rc" != "$_want" ]; then st_bad "$_name" "exit $_rc, wanted $_want :: $_out"
    elif ! printf '%s' "$_out" | grep -qF "$_text"; then st_bad "$_name" "output does not say '$_text' :: $_out"
    else
      [ "$_id" = "-" ] || fired_refusal "$_id"
      st_ok "$_name -> exit $_rc, and it said why"
    fi
  }
  ARGS="--repo o/r --run 42 --version 1.2.3 --version-code 12 --store gate.example --commit bbb"

  run_case missing-arguments "no arguments at all is could-not-run, and says nothing was checked" 3 "nothing was checked"
  meta completed success bbb "Almahdy Android build and gate"
  verdict PASS 1.2.3 12 gate.example bbb 0 20
  meta completed success bbb "Almahdy Android build and gate"
  run_case - "a completed successful Almahdy run with a matching PASS verdict passes" 0 "OK: run 42" $ARGS
  meta completed success aaa "Something else entirely"
  run_case wrong-workflow "a run from another workflow is a failure, naming the workflow" 1 "not the ALMAHDY build-and-gate workflow" $ARGS
  meta in_progress "" aaa "Almahdy Android build and gate"
  run_case run-not-finished "a run that has not finished is a failure, not a pass" 1 "has no conclusion yet" $ARGS
  meta completed failure aaa "Almahdy Android build and gate"
  run_case run-not-success "a run that finished red is a failure" 1 "finished failure" $ARGS
  meta completed success aaa "Almahdy Android build and gate"
  run_case no-source "two commits with no --source is a failure, not an assumption" 1 "no --source was named" --repo o/r --run 42 --version 1.2.3 --version-code 12 --store gate.example --commit ccc
  verdict FAILED 1.2.3 12 gate.example bbb 0 20
  meta completed success bbb "Almahdy Android build and gate"
  run_case verdict-not-pass "a verdict that is not PASS is a failure" 1 "not PASS" $ARGS
  verdict PASS 1.2.3 12 gate.example bbb 2 18
  meta completed success bbb "Almahdy Android build and gate"
  run_case red-row "a red row inside the verdict is a failure" 1 "recorded 2 failed row(s)" $ARGS
  verdict PASS 9.9.9 12 gate.example bbb 0 20
  meta completed success bbb "Almahdy Android build and gate"
  run_case version-mismatch "a verdict about another version is a failure" 1 "measured version 9.9.9" $ARGS
  verdict PASS 1.2.3 99 gate.example bbb 0 20
  meta completed success bbb "Almahdy Android build and gate"
  run_case version-code-mismatch "a verdict about another versionCode is a failure" 1 "measured versionCode 99" $ARGS
  verdict PASS 1.2.3 12 elsewhere.example bbb 0 20
  meta completed success bbb "Almahdy Android build and gate"
  run_case store-mismatch "a verdict from another gate store is a failure" 1 "and this publish's gate store is" $ARGS
  verdict PASS 1.2.3 12 gate.example zzz 0 20
  meta completed success bbb "Almahdy Android build and gate"
  run_case commit-mismatch "a verdict about another commit is a failure" 1 "names commit zzz" $ARGS
  verdict PASS 1.2.3 12 "" bbb 0 20
  meta completed success bbb "Almahdy Android build and gate"
  run_case field-missing "a verdict missing a field is could-not-run, not a match" 3 "names no store" $ARGS
  verdict PASS 1.2.3 12 gate.example bbb "two" 20
  meta completed success bbb "Almahdy Android build and gate"
  run_case failed-not-a-number "a failed count that is not a number is could-not-run" 3 "which is not a number" $ARGS

  # The case that made this file useless for a publish: two commits, the app identical, the verdict naming the
  # commit the gate-store run measured. It has to pass, and it has to say both commits out loud.
  SRC_ARGS="--repo o/r --run 42 --version 1.2.3 --version-code 12 --store gate.example --commit ccc --source almahdy-android-src"
  verdict PASS 1.2.3 12 gate.example bbb 0 20
  meta completed success bbb "Almahdy Android build and gate"
  GIT_DIFF_QUIET_RC=0; GIT_DIFF_FILES=""; export GIT_DIFF_QUIET_RC GIT_DIFF_FILES
  run_case - "a later commit with the app byte-identical passes, naming both commits" 0 "byte-identical between the two" $SRC_ARGS
  verdict PASS 1.2.3 12 gate.example aaa 0 20
  meta completed success bbb "Almahdy Android build and gate"
  run_case commit-mismatch "a verdict naming a third commit is a failure even when the app is identical" 1 "the commit this run measured is bbb" $SRC_ARGS
  verdict PASS 1.2.3 12 gate.example bbb 0 20
  meta completed success bbb "Almahdy Android build and gate"
  GIT_DIFF_QUIET_RC=1; GIT_DIFF_FILES="almahdy-android-src/app/build.gradle"; export GIT_DIFF_QUIET_RC GIT_DIFF_FILES
  run_case source-changed "an app that changed between the two commits is a failure, naming the file" 1 "is not the same in the two" $SRC_ARGS
  # The gate decides what a row means, so a tree whose gate changed is not the measurement that run made. Two paths
  # are named here, as the workflow names them, and the change is planted in the gate's own script.
  GIT_DIFF_QUIET_RC=1; GIT_DIFF_FILES="almahdy-android-src/gate/run.sh"; export GIT_DIFF_QUIET_RC GIT_DIFF_FILES
  run_case source-changed "a gate that changed between the two commits is a failure, naming the file" 1 "is not the same in the two" --repo o/r --run 42 --version 1.2.3 --version-code 12 --store gate.example --commit ccc --source almahdy-android-src/app --source almahdy-android-src/gate
  GIT_DIFF_QUIET_RC=0; GIT_DIFF_FILES=""; export GIT_DIFF_QUIET_RC GIT_DIFF_FILES
  GIT_DIFF_QUIET_RC=0; GIT_DIFF_FILES=""; export GIT_DIFF_QUIET_RC GIT_DIFF_FILES


  # Declaring the refusals turned up twelve that no case had ever fired: rules that had only ever been read,
  # never watched. Each one plants the condition it names and checks the sentence, so the declaration is a
  # claim with a case behind it rather than a list.
  run_case unknown-argument "an argument this does not read is could-not-run" 3 "is not an argument this reads" --bogus
  # A PATH with the tools this needs and no gh in it: the case is about gh being absent, not about bash being
  # absent, and a PATH of nothing at all fails the case for the wrong reason.
  mkdir -p "$st/nogh"
  for _b in bash sh sed mktemp find rm cat head tail printf grep sort uname dirname; do
    _p=$(command -v "$_b" 2>/dev/null) && ln -sf "$_p" "$st/nogh/$_b"
  done
  # Not in a subshell: a subshell keeps its own copy of the fired list, so a case that ran inside one would
  # refuse correctly and still be reported as a rule nothing fires.
  _path_before=$PATH; PATH="$st/nogh"
  run_case gh-missing "no gh on PATH is could-not-run, not a guess" 3 "gh is not on PATH" $ARGS
  PATH=$_path_before
  META=""; export META
  run_case run-unreadable "a run that cannot be read is could-not-run" 3 "could not be read" $ARGS
  : > "$st/empty.json"; META="$st/empty.json"; export META
  run_case run-empty "a run that answers nothing is could-not-run" 3 "answered nothing" $ARGS
  printf '{"conclusion":"success"}' > "$st/nostatus.json"; META="$st/nostatus.json"; export META
  run_case status-unreadable "a run whose status cannot be read is could-not-run" 3 "status could not be read" $ARGS
  printf '{"status":"completed","headSha":"bbb","workflowName":"Almahdy Android build and gate"}' > "$st/noconc.json"; META="$st/noconc.json"; export META
  run_case conclusion-missing "a completed run naming no conclusion is could-not-run" 3 "names no conclusion" $ARGS
  printf '{"status":"queued","conclusion":"success","headSha":"bbb","workflowName":"Almahdy Android build and gate"}' > "$st/queued.json"; META="$st/queued.json"; export META
  run_case run-not-completed "a run that is not completed has no verdict to stand on" 1 "has no verdict to stand on yet" $ARGS
  meta completed success bbb "Almahdy Android build and gate"
  verdict PASS 1.2.3 12 gate.example bbb 0 20
  GIT_FETCH_RC=1; export GIT_FETCH_RC
  run_case fetch-failed "a measured commit that cannot be fetched is could-not-run" 3 "could not be fetched" $SRC_ARGS
  GIT_FETCH_RC=0; export GIT_FETCH_RC
  GIT_DIFF_QUIET_RC=1; GIT_DIFF_FILES=""; export GIT_DIFF_QUIET_RC GIT_DIFF_FILES
  run_case diff-unreadable "a difference that cannot be read is could-not-run, not a match" 3 "could not be read" $SRC_ARGS
  GIT_DIFF_QUIET_RC=0; export GIT_DIFF_QUIET_RC
  TMPDIR=/nonexistent-for-this-case; export TMPDIR
  run_case temp-dir "no temp dir is could-not-run, not a verdict" 3 "no temp dir" $ARGS
  unset TMPDIR
  VERDICT=""; export VERDICT
  run_case artifact-missing "a run with no verdict artifact is could-not-run" 3 "has no readable artifact" $ARGS
  # The other half: an artifact the run does hold, which this job could not fetch. Same exit, different sentence,
  # because the two send a reader to different places - one to the gate run, one to this job's token.
  ARTIFACTS="almahdy-verdict-1.2.3"; export ARTIFACTS
  run_case artifact-unreadable "an artifact that exists but cannot be fetched says so" 3 "could not be downloaded" $ARGS
  ARTIFACTS=""; export ARTIFACTS
  verdict PASS 1.2.3 12 gate.example bbb 0 20
  ARTIFACT_NO_VERDICT=1; export ARTIFACT_NO_VERDICT
  run_case verdict-file-missing "an artifact holding no verdict.txt is could-not-run" 3 "holds no verdict.txt" $ARGS
  ARTIFACT_NO_VERDICT=""; export ARTIFACT_NO_VERDICT
  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad of $n case(s) did not behave"; exit 1; fi
  echo "SELF-TEST PASS: $n cases - the pass path, and every refusal this file declares, each one planted and watched: an argument it does not read, missing arguments, no gh, a run that cannot be read, answers nothing, has no readable status or conclusion, is not completed, did not succeed, is another workflow or another store, two commits with no source to compare, a measured commit that cannot be fetched, a difference that cannot be read, no temp dir, no artifact, no verdict.txt, a missing field, a failed count that is not a number, a verdict that is not PASS, a red row, another version, another versionCode, another commit, a changed app - and the pass a later publish earns when the app is byte-identical"
  if [ "${1:-}" = "--refusals" ]; then dump_refusals >&3; exit 0; fi
  exit 0
fi

REPO=""; RUN=""; VERSION=""; CODE=""; STORE=""; COMMIT=""; SOURCE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO=${2:-}; shift 2 ;;
    --run) RUN=${2:-}; shift 2 ;;
    --version) VERSION=${2:-}; shift 2 ;;
    --version-code) CODE=${2:-}; shift 2 ;;
    --store) STORE=${2:-}; shift 2 ;;
    --commit) COMMIT=${2:-}; shift 2 ;;
    --source) SOURCE="${SOURCE} ${2:-}"; shift 2 ;;
    *) echo "COULD-NOT-RUN: $1 is not an argument this reads"; exit 3 ;;
  esac
done

missing=""
[ -n "$REPO" ] || missing="$missing --repo"
[ -n "$RUN" ] || missing="$missing --run"
[ -n "$VERSION" ] || missing="$missing --version"
[ -n "$CODE" ] || missing="$missing --version-code"
[ -n "$STORE" ] || missing="$missing --store"
[ -n "$COMMIT" ] || missing="$missing --commit"
if [ -n "$missing" ]; then
  echo "COULD-NOT-RUN: nothing was checked, because these were not given:$missing"
  echo "  A publish that names no gate-store run has no measurement behind it, and this refuses rather than guessing one."
  exit 3
fi

# The host as the record names it: no scheme, no trailing slash, so a dispatch that passes the URL one way
# and the gate that writes it another are comparing the same thing.
norm() { local h=${1#http://}; h=${h#https://}; printf '%s' "${h%/}"; }
STORE_N=$(norm "$STORE")

command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gh is not on PATH, so run $RUN could not be read and nothing here is known"; exit 3; }

META=$(gh run view "$RUN" --repo "$REPO" --json status,conclusion,headSha,workflowName 2>/dev/null) || {
  echo "COULD-NOT-RUN: run $RUN in $REPO could not be read, so whether it measured this cut is unknown"
  exit 3; }
[ -n "$META" ] || { echo "COULD-NOT-RUN: run $RUN in $REPO answered nothing, so nothing here is known"; exit 3; }
field() { printf '%s' "$META" | sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p" | head -1; }

STATUS=$(field status); CONCLUSION=$(field conclusion); HEAD=$(field headSha); WF=$(field workflowName)
[ -n "$STATUS" ] || { echo "COULD-NOT-RUN: run $RUN's status could not be read from $(printf '%s' "$META" | head -c 200)"; exit 3; }
# A run that has not finished has no conclusion to read, and that is not the same fact as an unreadable run.
# Measured 2026-12-16 by this file's own self-test: an in-progress run was reported as "status could not be
# read" - a message about the status, which had been read. Both paths still refuse; only the sentence changed.
[ "$STATUS" = "completed" ] || [ -n "$CONCLUSION" ] || {
  echo "FAIL: run $RUN is $STATUS and has no conclusion yet, so it has no verdict to stand on. A publish waits for the gate-store run to finish."
  exit 1; }
[ -n "$CONCLUSION" ] || { echo "COULD-NOT-RUN: run $RUN is completed and names no conclusion, so its verdict could not be read"; exit 3; }

echo "gate-store run $RUN: $WF $STATUS/$CONCLUSION at ${HEAD:-unread}"
case "$WF" in
  *Almahdy*) ;;
  *) echo "FAIL: run $RUN is $WF, which is not the ALMAHDY build-and-gate workflow. A publish stands on that workflow's verdict and on nothing else."; exit 1 ;;
esac
if [ "$STATUS" != "completed" ]; then
  echo "FAIL: run $RUN is $STATUS, so it has no verdict to stand on yet."
  exit 1
fi
if [ "$CONCLUSION" != "success" ]; then
  echo "FAIL: run $RUN finished $CONCLUSION. The gate store is where the session rows are judged, so a gate-store run that did not succeed is not a measurement this publish can lean on."
  exit 1
fi
if [ "$HEAD" != "$COMMIT" ]; then
  # The two dispatches do not have to be the same commit: main moves under a publish lane all day, and a
  # surface record or a tool edit between the two runs says nothing about the app. What has to be the same
  # is the app's own source and the gate that measured it. So the difference is read rather than assumed:
  # fetch the measured commit and diff the source tree. An empty diff means the measurement transfers; a
  # diff means this publish is shipping something the gate-store run never saw, and that is a refusal.
  if [ -z "$SOURCE" ]; then
    echo "FAIL: run $RUN measured commit ${HEAD:-unread} and this publish is shipping $COMMIT, and no --source was named to show the app is unchanged between them. Two commits are not the same cut unless something reads the difference."
    exit 1
  fi
  GIT=${GIT:-git}
  if ! "$GIT" fetch -q --depth 1 origin "$HEAD" >/dev/null 2>&1 && ! "$GIT" fetch -q origin "$HEAD" >/dev/null 2>&1; then
    echo "COULD-NOT-RUN: commit $HEAD could not be fetched, so whether $SOURCE is the same in the measured commit and this one is unknown"
    exit 3
  fi
  # EVERY PATH THAT DECIDED THE VERDICT, not just the app: the gate's own scripts decide what a row means, so a
  # tree whose gate changed is not the measurement that run made. Until 2026-12-21 this loop did not exist and the
  # comment above claimed the gate was compared while only one path was read - and the three instrument fixes that
  # day (a permission reading, a camera reading, an opening reading) were exactly the kind of change that would
  # have slipped through an old gate run.
  CHANGED=""
  DIFF_UNREADABLE=0
  for SRC in $SOURCE; do
    if ! "$GIT" diff --quiet "$HEAD" "$COMMIT" -- "$SRC" >/dev/null 2>&1; then
      ONE=$("$GIT" diff --name-only "$HEAD" "$COMMIT" -- "$SRC" 2>/dev/null | head -8)
      if [ -n "$ONE" ]; then CHANGED="$CHANGED$ONE
"; else DIFF_UNREADABLE=1; fi
    fi
  done
  if [ -n "$CHANGED" ]; then
    if [ -n "$CHANGED" ]; then
      echo "FAIL: run $RUN measured commit $HEAD and this publish ships $COMMIT, and the source that decided its verdict is not the same in the two:"
      printf '%s' "$CHANGED" | sed 's/^/    /'
      echo "  A gate-store verdict is a verdict about the app it built and the gate that judged it, so it cannot stand for either changing under it."
      exit 1
    fi
  fi
  if [ "$DIFF_UNREADABLE" = "1" ]; then
    echo "COULD-NOT-RUN: the difference between $HEAD and $COMMIT could not be read, so whether the app changed is unknown"
    exit 3
  fi
  echo "commits differ ($HEAD measured, $COMMIT shipping) and $SOURCE is byte-identical between them, so the measurement is about this app"
fi
# What the verdict is allowed to name: the commit this run measured. Same commit as the publish means they are
# the same string; a later shipping commit means the source diff above already established the app is one app.
MEASURED=${HEAD:-$COMMIT}

D=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so the verdict could not be fetched"; exit 3; }
trap 'rm -rf "$D"' EXIT
ART="almahdy-verdict-$VERSION"
# Keep gh's own words. On 2026-12-21 this step reported "run 50781061457 has no readable artifact named
# almahdy-verdict-1.0.38" for an artifact that existed and downloaded fine with a token that could read it -
# so the message asserted the absence of the thing it had failed to fetch. A download that fails must say what
# failed; "it is not there" and "I could not read it" are different findings and they send you to different
# places. That is the fourth swallowed stderr on a publish path today.
if ! err=$(gh run download "$RUN" --repo "$REPO" --name "$ART" --dir "$D" 2>&1 >/dev/null); then
  # "It is not there" and "I could not read it" send you to different places, and a download that fails says
  # neither by itself. So ask what the run actually holds before choosing the sentence.
  if gh api "repos/$REPO/actions/runs/$RUN/artifacts" --jq '.artifacts[].name' 2>/dev/null | grep -qx "$ART"; then
    echo "COULD-NOT-RUN: the artifact $ART could not be downloaded from run $RUN, so this publish has no verdict from the gate to stand on. gh said: ${err:-<nothing>}"
    echo "  The run does hold an artifact with that name, so this is a token or permissions problem rather than a missing verdict: check that this job can read another run's artifacts before concluding the gate left nothing."
  else
    echo "COULD-NOT-RUN: run $RUN has no readable artifact named $ART, so this publish has no verdict from the gate to stand on. gh said: ${err:-<nothing>}"
    echo "  The run holds no artifact with that name at all: the gate finished without leaving a verdict, which is a fault in the gate run rather than in this job's token."
  fi
  exit 3
fi
V=$(find "$D" -name 'verdict.txt' -type f | head -1)
[ -n "$V" ] || { echo "COULD-NOT-RUN: the artifact $ART from run $RUN holds no verdict.txt"; exit 3; }
echo "--- the gate-store verdict"
sed 's/^/  /' "$V"

get() { sed -n "s/^$1=//p" "$V" | head -1; }
verdict=$(get verdict); v_version=$(get version); v_code=$(get version_code); v_store=$(get store); v_commit=$(get commit); v_failed=$(get failed); v_passed=$(get passed)

for pair in "verdict:$verdict" "version:$v_version" "version_code:$v_code" "store:$v_store" "commit:$v_commit" "failed:$v_failed"; do
  name=${pair%%:*}; value=${pair#*:}
  if [ -z "$value" ]; then
    echo "COULD-NOT-RUN: the verdict from run $RUN names no $name, so it cannot be tied to this cut. A field nobody wrote is not a match."
    exit 3
  fi
done

case "$v_failed" in
  ''|*[!0-9]*) echo "COULD-NOT-RUN: run $RUN's failed count is '$v_failed', which is not a number"; exit 3 ;;
esac
test "$v_failed" = "0" || { echo "FAIL: run $RUN recorded $v_failed failed row(s). A red row is the app, and the gate-store run is where it was supposed to be settled - it was settled, and it is red."; exit 1; }
test "$verdict" = "PASS" || { echo "FAIL: run $RUN's verdict is '$verdict', not PASS. The gate-store run is the one that was meant to settle the rows the publishing store cannot, so a verdict that is not a pass does not stand in for one."; exit 1; }
test "$v_version" = "$VERSION" || { echo "FAIL: run $RUN measured version $v_version and this publish ships $VERSION."; exit 1; }
test "$v_code" = "$CODE" || { echo "FAIL: run $RUN measured versionCode $v_code and this publish ships $CODE. A version that names one artifact cannot be shipped off a run that measured another."; exit 1; }
_store_seen=$(norm "$v_store")
[ -n "$_store_seen" ] || { echo "FAIL: run $RUN's gate store could not be read (it said '$v_store'), so whether it is this publish's store was not measured."; exit 1; }
[ "$_store_seen" = "$STORE_N" ] || { echo "FAIL: run $RUN measured $_store_seen and this publish's gate store is $STORE_N. The gate-store run must be the one for the store the fixture lives on."; exit 1; }
test "$v_commit" = "$MEASURED" || { echo "FAIL: run $RUN's verdict names commit $v_commit, and the commit this run measured is $MEASURED (this publish ships $COMMIT). A verdict is about the commit it measured and about no other."; exit 1; }

if [ "$MEASURED" = "$COMMIT" ]; then
  echo "OK: run $RUN measured $VERSION ($CODE) on $STORE_N at $COMMIT and its verdict is PASS, $v_passed row(s) passed and none failed. The publishing run does not re-judge the session rows; this is what it stands on."
else
  echo "OK: run $RUN measured $VERSION ($CODE) on $STORE_N at $MEASURED and its verdict is PASS, $v_passed row(s) passed and none failed. This publish ships $COMMIT and $SOURCE is byte-identical between the two, so the measurement is about this app. The publishing run does not re-judge the session rows; this is what it stands on."
fi
exit 0
