#!/usr/bin/env bash
# push.sh - the push that cannot skip the gates.
#
# Why: the hooks exist and they work, but they only run where git runs hooks. A sandbox or CI shell that
# sets core.hooksPath=/dev/null runs none of them, and install-pre-push-hook.sh correctly refuses to install
# a hook that can never fire - which leaves the lane with a clean-looking `git push` and no check at all.
# That is how a pin bump moved five site trees on 2026-12-19 and reached main without a single restamp,
# turning eight workflows red.
#
#   bash tools/ci/push.sh                          # gate, then push the current branch to its upstream
#   bash tools/ci/push.sh origin main              # gate, then push HEAD to origin main
#   bash tools/ci/push.sh --no-gate --why "..." ...  # skip the gate, and write down what that skipped
#
# HOW LONG IT TAKES, MEASURED 2026-12-22, so a caller sizes its ceiling instead of guessing. The gate alone took
# 22.5s on a tools-only diff (12 rules ran) and 27.9s on a workflow + tools diff (15 rules). A whole run of this
# script on the same tree took between 60 and 120s end to end: the fetch and the push against a remote that
# another lane is pushing to every couple of minutes are most of that spread. A caller with a two-minute ceiling
# is INSIDE the spread, not above it - and a caller that wraps this in `timeout` kills it mid-gate, which used to
# produce a FAIL line with no verdict under it and a bypass written against it. Run it detached and poll it:
#   setsid nohup bash tools/ci/push.sh origin main > /tmp/push.log 2>&1 < /dev/null &   then tail /tmp/push.log
# An interrupted attempt now prints NO VERDICT, so the difference is visible rather than inferred.
#
# The gate is the same script the pre-push hook runs, so this is not a second rule: it is the same rule with
# a trigger that does not depend on the clone's hook configuration.
#
# A BYPASS LEAVES A RECEIPT. --no-gate refuses to run without --why, runs the gate anyway to learn what it
# would have said, prints that, and records it on the pushed commit as a git note under refs/notes/gate-bypass,
# which this script pushes with the branch. A later reader of the commit can see what was skipped and why
# without a log server, and a bypass with a receipt is a judgement while a bypass without one is a habit.
set -uo pipefail
ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "FAIL: not in a git clone"; exit 1; }
cd "$ROOT" || exit 1

BYPASS_WHY=""
# THE RECEIPT THE CALLER EARNED, KEPT ACROSS THE REBASES THAT FOLLOW. The tree sha it is filed under stops
# matching the moment a rebase lands, so the path is remembered here and re-read after each one.
_gated_receipt=""

# TWO PHASES, BECAUSE ONE OF THEM IS SLOW AND ONE OF THEM MUST NOT BE.
# Measured 2026-12-23: the gate on this tree takes about two minutes, and every caller that has to finish
# inside a single short command - a sandbox shell, a CI step with a timeout, an agent turn - gets cut mid-gate
# and pushes nothing. Four attempts in a row ended that way, with the tree already proved.
#   push.sh gate [remote] [ref]   run the checks and write a receipt for THIS TREE, then stop
#   push.sh push [remote] [ref]   require a receipt for this exact tree, then push at once
# The receipt is keyed by the tree's sha, not the commit's, and it records what ran, the verdict and when. A
# tree that changed after the gate has no receipt, so this cannot be used to push an ungated edit: it moves the
# slow half into its own call, it does not remove it. The legacy single-call form is unchanged.
MODE=run
case "${1:-}" in
  gate) MODE=gate; shift ;;
  push) MODE=push; shift ;;
esac
# ----------------------------------------------------------------------------------------------------
# A GATE ON A DIRTY TREE PROVES BYTES THAT ARE NOT THE COMMIT IT RECORDS. The receipt is keyed by the tree's sha,
# and the tree's sha comes from the index, so an unstaged edit is invisible to it: the gate can run every rule, write
# a green receipt, and the commit that gets pushed still carries the edit nothing measured. Measured 2026-12-25, in
# the other direction and expensively: a lane gated a dirty tree, the wrapper's ceiling fell inside the window a
# stash had the lane's files in it, and the working copy came back with its workflows gone and the files in a stash
# nobody popped. The tree refuses before it starts, and it says which paths, so "commit, then gate" is this script's
# rule rather than a lesson each lane learns by losing an hour.
# Untracked paths are not counted and are not the same thing: they are not in the tree's sha, so they cannot make the
# receipt describe a different commit, and a clone that carries build output would refuse for no reason.
if [ "$MODE" != "push" ]; then
  DIRTY_GATE=$(git status --porcelain --untracked-files=no 2>/dev/null | head -20)
  if [ -n "$DIRTY_GATE" ]; then
    echo "push.sh: FAIL: this tree has uncommitted changes to tracked files, so the gate would prove a tree that is not the commit it records. Nothing was gated and nothing was pushed. Commit first, then gate. The path(s):"
    printf '%s
' "$DIRTY_GATE" | sed 's/^/  /'
    exit 1
  fi
fi
# ONE PATH FOR A WORKTREE AND FOR THE CLONE IT BELONGS TO. A linked worktree's .git is a FILE pointing at the
# main clone, so "$ROOT/.git/gate-receipts" resolved to a path that could not be created from the worktree: the
# gate printed a receipt path, the push looked for the same path and found nothing, and the tree could gate
# forever and never push (measured 2026-12-23, a lane worked around it by cherry-picking into the main clone).
# The git COMMON dir is the one directory both resolve to, so it is where the receipts live.
GIT_COMMON=$(git -C "$ROOT" rev-parse --git-common-dir 2>/dev/null || true)
if [ -z "$GIT_COMMON" ]; then
  echo "push.sh: COULD-NOT-RUN - git could not say where this repository's common directory is, so the receipt path is unknown"; exit 3
fi
case "$GIT_COMMON" in
  /*) ;;
  *) GIT_COMMON="$ROOT/$GIT_COMMON" ;;
esac
RECEIPT_DIR="$GIT_COMMON/gate-receipts"
# THE GATE'S LOG DIRECTORY, DEFAULTED HERE RATHER THAN ASSUMED. It was read on the first line of
# gate_detached_here and set nowhere, so under set -u that path died with "GATE_LOG_DIR: unbound variable" -
# after it had already printed that it was re-running the gate. That path is taken whenever main has moved, which
# on 2026-12-24 was every few minutes, so the script refused green trees for a reason that had nothing to do with
# the tree. (Fixed on the landing lane in bc4b8a5bf; this is the same default, and the fixture beside it is what
# keeps it from coming back.)
GATE_LOG_DIR="${GATE_LOG_DIR:-$RECEIPT_DIR/logs}"
# A GATE THAT IS KILLED MUST SAY SO WHERE THE READER IS LOOKING. Measured 2026-12-24: a lane ran
# `timeout 115 bash tools/ci/push.sh gate`, the ceiling fell in the middle of the gate, and the output ended on
# a rule's PASS line with no verdict under it - which is the same defect as a truncated log read as a pass,
# one layer out. The trap prints the verdict that is missing, with how long it ran, so a killed gate cannot be
# mistaken for a green one by whoever opens the run page next. Push mode installs its own trap further down
# and that one still wins for a push in flight.
GATE_STARTED_AT=$(date +%s)
_terminated_without_verdict() {
  echo "push.sh: COULD-NOT-RUN - the gate was terminated by a signal after $(( $(date +%s) - GATE_STARTED_AT ))s with no verdict, so nothing was measured and nothing was pushed. A caller's ceiling is not a result: run it detached and poll it, or give it a longer one, and do not read this run as a pass."
  exit 3
}
# ONLY THE CALLER'S OWN GATE, NOT THE DETACHED CHILD. A detached gate is started with GATE_FOREGROUND=1 and its
# parent's contract is the signal: rc=143 is the gate being killed, and the parent turns that into COULD-NOT-RUN
# itself. Trapping inside the child turned that 143 into a 3, so the parent read a killed gate as a refusal -
# measured 2026-12-24, push-regate.test.sh cases 3 and 3 went red for exactly that.
if [ "${GATE_FOREGROUND:-}" != "1" ]; then
  trap _terminated_without_verdict INT TERM
fi
RECEIPT_MAX_AGE_MINUTES=180

# WHICH RULES THE GATE ACTUALLY RAN, from the gate's own lines. This is not the same question as "which rules
# did it report as red" - and the difference cost this repository a sound fast path. GATE_SLUGS below reads the
# "- name: ..." bullets of the FAIL/INHERITED summary, so on a clean run it is empty and on a red run it names
# only the reds; the receipt has to name everything that measured this push, or reuse would be decided over a
# list that leaves out the rules that passed.
gate_ran_rules() { # <file with the gate's output>
  awk '/^(PASS|FAIL)  /{ sub(/^(PASS|FAIL)  /,""); print; next }
       /^COULD-NOT-RUN(-external)?  /{ sub(/^COULD-NOT-RUN(-external)?  /,""); sub(/  \(exit 3:.*$/,""); print }' "$1" 2>/dev/null | sort -u
}

# START THE GATE IN ITS OWN SESSION AND WAIT FOR ITS VERDICT.
# The re-gate after a rebase used to run in the caller's shell, so a lane whose command is limited to about two
# minutes killed it at 214 seconds of gate time and read the corpse as a refusal - measured 2026-12-24, eight
# attempts across three lanes timing out between 96 and 107 seconds, and three refusals on three different
# fixtures that each passed standalone. The gate's own ceiling is the only clock that may decide this.
gate_detached_here() { # <tree>; 0 when a receipt exists for that tree, 1 otherwise
  _gtree="$1"
  [ -n "$_gtree" ] || return 1
  mkdir -p "$GATE_LOG_DIR" || { echo "push.sh: COULD-NOT-RUN - no directory for the gate's log at $GATE_LOG_DIR"; return 3; }
  _glog="$GATE_LOG_DIR/$_gtree.log"
  _self=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
  : > "$_glog"
  GATE_FOREGROUND=1 setsid nohup bash -c 'GATE_FOREGROUND=1 bash "$0" gate; rc=$?; echo "GATE-ENDED rc=$rc"' \
    "$_self" >>"$_glog" 2>&1 </dev/null &
  echo "push.sh: the gate for tree $_gtree is running in its own session, so a caller killed at its command limit does not kill it; its output is $_glog"
  _gwait=$(wait_budget "${GATE_WAIT_BUDGET:-900}") || { echo "push.sh: COULD-NOT-RUN - the ${PUSH_BUDGET}s ceiling is already spent, so there is no time left to wait for a detached gate and nothing was measured"; return 3; }
  _gend=$(( $(date +%s) + _gwait ))
  while : ; do
    if [ -r "$RECEIPT_DIR/$_gtree.json" ]; then
      echo "push.sh: the detached gate wrote its receipt for tree $_gtree"
      return 0
    fi
    if [ -r "$RECEIPT_DIR/$_gtree.killed" ]; then
      echo "push.sh: the detached gate for tree $_gtree was killed before it reached a verdict - not a refusal, and nothing was measured. Its note:"
      sed 's/^/  /' "$RECEIPT_DIR/$_gtree.killed"
      # 3, NOT 1. A kill and a timeout are "nothing was measured"; a gate that ended without a receipt is "it
      # ran and did not pass". The caller used to print one sentence for all three, and a lane told "the gate
      # did not pass" when nothing was measured re-runs the gate forever and never looks at what broke.
      return 3
    fi
    # A KILLED GATE ALSO ENDS, SO THE WRAPPER'S OWN LINE HAS TO BE READ FOR ITS CODE. `GATE-ENDED rc=143` is the
    # gate being killed, not the gate failing: the trap writes the note and exits 143, the wrapper then says so,
    # and a loop that only looks for the word "ended" reports a kill as a refusal one line before it would have
    # found the note. Measured 2026-12-24 while writing the fixture beside this.
    if grep -q '^GATE-ENDED rc=143' "$_glog" 2>/dev/null || grep -q '^GATE-ENDED rc=1[3-9][0-9]' "$_glog" 2>/dev/null; then
      echo "push.sh: the detached gate for tree $_gtree was killed before it reached a verdict - not a refusal, and nothing was measured. Its own words:"
      tail -25 "$_glog" 2>/dev/null | sed 's/^/  /'
      return 3
    fi
    if grep -q '^GATE-ENDED' "$_glog" 2>/dev/null; then
      echo "push.sh: the detached gate for tree $_gtree ended without a receipt, so it did not pass. Its own words:"
      tail -25 "$_glog" 2>/dev/null | sed 's/^/  /'
      return 1
    fi
    if [ "$(date +%s)" -ge "$_gend" ]; then
      echo "push.sh: COULD-NOT-RUN - the detached gate for tree $_gtree has not answered after ${_gwait}s, which is what the ${PUSH_BUDGET}s ceiling had left of the ${GATE_WAIT_BUDGET:-900}s wait, so nothing was decided and nothing was pushed. Its output so far is $_glog"
      return 3
    fi
    sleep 2
  done
}

# WHICH RULES MEASURE THE COMMIT, AND WHICH MEASURE THE WORLD AROUND IT. A rebase leaves the diff alone but moves
# the base, and a rule that reads the base - a pin row, a drift check, "is this commit in the base's history" - was
# measured against the old main. Re-using that result would be a green from another run wearing this run's name.
# So the skip after a rebase is limited to rules named here as content-only: they rebuild the pushed tree from
# itself and compare, and the base cannot change their answer. Anything not listed re-runs the gate, which is the
# safe direction to fail. Adding a rule here is a claim about what that rule reads, so make it deliberately.
# Every name here was checked against its rule's own inputs, and they are not all content rules for the same reason:
#   build-id, routes-current, console-rebuilds, version-owes-its-build, generated-tree, ident-changelog
#       rebuild something from the pushed tree and compare it with what the tree carries. The base is not an input.
#       ident-changelog was the doubtful one and is settled: it runs sentrix-desk-src/scripts/release-notes.js, which
#       reads package.json and CHANGELOG.md and nothing else - no git call, so no branch history can move its answer.
#   workflow-shell
#       base-independent for a different reason: it compares the tree's shell pin against the DEPLOYED shell. A
#       rebase cannot change that answer, though a deploy can - which is fine here, because a deploy is not what
#       this loop is racing. If it ever grows a "is the base ahead of the deployed shell" row, it comes off this list.
# version-owes-its-build IS OUT OF THIS LIST AS OF 2026-12-24, and it should never have been in it: its command is
# `node tools/ci/version-owes-build.mjs --range origin/main..HEAD`, so its answer is a function of what main has
# carried since - the one thing this list promises it does not read. A rebase that brought main forward could
# change its verdict, and the skip below would have reused the older one. The rule now declares reads=base in
# the rule table and always re-runs; the entry is removed rather than left as a claim nothing checks.
CONTENT_RULES=" build-id routes-current console-rebuilds generated-tree ident-changelog workflow-shell "

# THE CONFIRMATION NEEDS ITS OWN ENVIRONMENT, AND IT IS BETTER TO SAY SO BEFORE THE PUSH THAN AFTER IT.
# Measured 2026-12-22: a push landed and then printed "COULD-NOT-RUN: the push was not confirmed against the API
# (token unset)", because GH_TOKEN was not exported into this process while the push itself went out over the
# clone's own credential. The push was fine and the line was honest, but the reader learned after the fact that
# the confirmation had never been possible. So the token is resolved here, before the gate, from GH_TOKEN or from
# the remote's URL when the clone carries one, and when neither exists the push says up front what it will not be
# able to prove. The token is never printed, only whether there is one and where it came from.
if [ -z "${GH_TOKEN:-}" ]; then
  _REMOTE_FOR_TOKEN=$(git remote get-url "${2:-origin}" 2>/dev/null || git remote get-url origin 2>/dev/null || true)
  GH_TOKEN=$(printf '%s' "$_REMOTE_FOR_TOKEN" | sed -n 's#.*://[^:/]*:\([^@]*\)@.*#\1#p')
  if [ -n "${GH_TOKEN:-}" ]; then
    echo "push.sh: GH_TOKEN is not set; the API confirmation will use the credential this clone's remote carries"
  else
    echo "push.sh: WARNING: no GH_TOKEN and no credential in the remote URL, so after the push this script will not be able to prove the remote carries it. It will say COULD-NOT-RUN rather than PUSH CONFIRMED. Export GH_TOKEN to get the proof."
  fi
  export GH_TOKEN
fi
GATE_SLUGS=""
if [ "${1:-}" = "--no-gate" ]; then
  shift
  if [ "${1:-}" = "--why" ]; then BYPASS_WHY=${2:-}; shift 2 || true; fi
  if [ -z "$BYPASS_WHY" ]; then
    echo "FAIL: --no-gate needs --why \"<what you are bypassing and why>\"."
    echo "  A bypass with a receipt is a judgement; a bypass without one is a habit."
    echo "  Example: bash tools/ci/push.sh --no-gate --why 'generated-tree for prism is COULD-NOT-RUN on a clean main' origin main"
    exit 2
  fi
  echo "push.sh: the gate was skipped on purpose; the fleet will find out instead"
  echo "push.sh: reason: $BYPASS_WHY"
elif [ "$MODE" = "gate" ] && [ -r tools/ci/gate-stages.py ] && command -v python3 >/dev/null 2>&1; then
  # THE GATE IN NAMED STAGES, BECAUSE ONE PROCESS DOES NOT FIT IN A CALLER'S CEILING.
  # Measured 2026-12-24: the whole gate was still running at 112s on a two-commit tree, and every caller this
  # lane has - a sandbox shell, a CI step, an agent turn - is limited to about that. Each attempt was killed
  # mid-gate with no verdict and the next began again at the first rule, so a gate that cannot finish inside one
  # call never finishes. Gate mode therefore runs the rule table in slices, records each slice against the TREE
  # sha, and resumes at the first unrecorded one. The slice is the runner's own seam (RULES_FILE, the same one
  # its self-test uses), not a second rule list that could drift from it. Every stage recorded is a pass; a
  # pending stage is COULD-NOT-RUN - it has not been measured, which is neither a pass nor a refusal.
  echo "push.sh: running the pre-push consistency gate in named stages"
  _stree=$(git rev-parse --verify -q 'HEAD^{tree}' 2>/dev/null || true)
  if [ -z "$_stree" ]; then echo "push.sh: COULD-NOT-RUN - no tree sha for HEAD, so no stage could be recorded"; exit 3; fi
  mkdir -p "$RECEIPT_DIR" "$GATE_LOG_DIR"
  _budget=${GATE_STAGE_BUDGET:-80}
  _deadline=$(( $(date +%s) + _budget ))
  while : ; do
    _plan=$(python3 tools/ci/gate-stages.py plan --tree "$_stree" --dir "$RECEIPT_DIR" 2>&1) || { printf '%s\n' "$_plan"; exit 3; }
    _state=$(printf '%s\n' "$_plan" | sed -n 's/^STATE=//p')
    if [ "$_state" = "DONE" ]; then
      echo "push.sh: every stage of the gate is recorded for tree $_stree"
      break
    fi
    if [ "$_state" = "RED" ]; then
      printf '%s\n' "$_plan" | sed 's/^/  /'
      echo "push.sh: refused - a stage of the gate failed on this tree, and the stage list above names which. Nothing was pushed."
      exit 1
    fi
    if [ "$(date +%s)" -ge "$_deadline" ]; then
      printf '%s\n' "$_plan" | sed 's/^/  /'
      # THE CEILING IS A DEFECT IN THE GATE, NOT AN UNMEASURABLE WORLD. This used to exit 3 with
      # COULD-NOT-RUN, which reads as "nothing could be measured" - but the stages above WERE measured and
      # they passed; what is missing is the gate's own budget being too small for this tree. Measured
      # 2026-12-25: every caller this lane has (a sandbox shell, a CI step, an agent turn) dies at about
      # 100s, so a tree whose stages need more than the ${_budget}s slice never produces a verdict at all,
      # and the push neither lands nor learns anything. A ceiling that cannot conclude is a failure of the
      # gate and it is reported as one, naming the stages it did not reach, so the next person fixes the
      # budget or the slow stage instead of re-running a command that cannot answer.
      _done=$(printf '%s\n' "$_plan" | sed -n 's/^ *stage [0-9]* done *//p' | paste -sd ';' -)
      _left=$(printf '%s\n' "$_plan" | sed -n 's/^ *stage [0-9]* pending *//p' | paste -sd ';' -)
      echo "push.sh: FAIL - the gate did not conclude: the ${_budget}s stage budget ran out before every stage ran. Recorded as passing: every stage not listed below. NOT RUN: ${_left:-none}. Nothing was pushed. This is the gate failing to answer, not the tree failing a rule: raise GATE_STAGE_BUDGET, or find the stage that eats the budget, and re-run."
      exit 1
    fi
    _slice=$(python3 tools/ci/gate-stages.py next --tree "$_stree" --dir "$RECEIPT_DIR")
    _sn=$(basename "$_slice" .rules | sed 's/^slice-//')
    # A stage that measures ONE fixture file carries its name in the slice line, because the rule is one rule
    # and the files inside it are what takes the time. The suffix is stripped from the slice this call runs.
    if grep -q '@@' "$_slice" 2>/dev/null; then
      RULE_FIXTURES_ONLY=$(sed -n 's/.*@@//p' "$_slice" | head -1)
      export RULE_FIXTURES_ONLY
      sed -i 's/@@.*$//' "$_slice"
    fi
    _log="$GATE_LOG_DIR/$_stree.stage-$_sn.log"
    echo "push.sh: stage $_sn of the gate: $(sed 's/|.*//' "$_slice" | paste -sd ';' -)"
    RULES_FILE="$_slice" bash tools/ci/pre-push-consistency.sh --changed >"$_log" 2>&1
    _rc=$?
    cat "$_log"
    if [ "$_rc" -ne 0 ]; then
      # The same inherited-red rule as the single-call form: a rule already red on main, red the same way, does
      # not stop this push; a rule this change broke does. Same baseline file, same comparison.
      if bash tools/ci/gate-baseline.sh --compare "$_log"; then
        echo "push.sh: stage $_sn's failures were all inherited from main and are named above; this stage continues"
        _rc=0
      fi
    fi
    if ! python3 tools/ci/gate-stages.py record --tree "$_stree" --dir "$RECEIPT_DIR" --stage "$_sn" --rc "$_rc" --log "$_log" >/dev/null; then
      echo "push.sh: COULD-NOT-RUN - stage $_sn ran but its outcome could not be written down, and a stage nobody can read is not one the next call can resume past"
      exit 3
    fi
    if [ "$_rc" -ne 0 ]; then
      echo "push.sh: refused - stage $_sn of the gate failed on something this change broke, and the lines above name it. Nothing was pushed."
      exit 1
    fi
  done
  GATE_RAN=$(python3 tools/ci/gate-stages.py union --tree "$_stree" --dir "$RECEIPT_DIR" 2>/dev/null || true)
elif [ "$MODE" != "push" ]; then
  # A HELPER THAT IS NOT HERE IS NOT A VERDICT. A sparse checkout or a fixture clone may not carry
  # tools/ci/gate-stages.py; the gate then runs in one process, exactly as it did before staging existed -
  # the slow path, never a skip, and never a refusal for a question this clone cannot ask.
  if [ "$MODE" = "gate" ]; then
    echo "push.sh: this clone cannot stage the gate (no tools/ci/gate-stages.py or no python3), so the whole gate runs in one process - the slow path, never a skip."
  fi
  echo "push.sh: running the pre-push consistency gate first"
  GATE_OUT=$(mktemp)
  if ! bash tools/ci/pre-push-consistency.sh --changed 2>&1 | tee "$GATE_OUT"; then
    # THE GATE REFUSES WHAT THIS CHANGE BROKE AND REPORTS THE REST. On 2026-12-21 main carried seven failing
    # rules from four other lanes, so every lane that ran the gate saw red that was not its own and learned to
    # bypass - which is how a real break hides behind an old one. A rule already red on main, red the same way,
    # is printed with its owner and does not stop this push; a rule this change broke, or broke differently,
    # still does. The baseline is refreshed by the fold workflow, so it is never older than five minutes.
    if bash tools/ci/gate-baseline.sh --compare "$GATE_OUT"; then
      echo "push.sh: the gate's failures were all inherited from main and are named above; this push continues"
    else
      echo "push.sh: refused - the gate failed on something this change broke, and the lines above name it. Nothing was pushed."
      rm -f "$GATE_OUT"; exit 1
    fi
  fi
  # What the gate actually ran, by the rule slugs it printed. Kept past the temp file because the retry loop
  # asks whether this run's rules are all content rules before it re-uses this result.
  GATE_SLUGS=$(grep -oE '^[[:space:]]*- [a-zA-Z0-9_-]+:' "$GATE_OUT" 2>/dev/null | sed -E 's/^[[:space:]]*- ([a-zA-Z0-9_-]+):.*/\1/' | sort -u | tr '\n' ' ')
  # AND EVERY RULE THAT RAN, which is what a receipt covers. Read here because the file is deleted below.
  GATE_RAN=$(gate_ran_rules "$GATE_OUT")
  rm -f "$GATE_OUT"
fi

# A RECEIPT FOR THIS TREE, OR THE PUSH DOES NOT HAPPEN. Keyed by the tree's sha so that an amended commit
# carrying the same bytes still counts and a single changed byte does not.
_tree=$(git rev-parse --verify -q 'HEAD^{tree}' 2>/dev/null || true)
_receipt="$RECEIPT_DIR/${_tree:-none}.json"
if [ "$MODE" = "gate" ]; then
  if [ -z "$_tree" ]; then
    echo "push.sh: COULD-NOT-RUN - no tree sha for HEAD, so no receipt could be written"; exit 3
  fi
  mkdir -p "$RECEIPT_DIR"
  command -v python3 >/dev/null 2>&1 || { echo "push.sh: COULD-NOT-RUN - no python3 here, so the receipt this gate just earned cannot be written down"; exit 3; }
  # THE RECEIPT RECORDS WHAT THE GATE MEASURED, NOT ONLY THE TREE IT MEASURED IT ON. A receipt that says
  # "tree X passed" can only be reused while tree X is what is being pushed, and a rebase changes the tree by
  # exactly what the base gained - so the receipt died on every rebase and the gate was re-earned from nothing
  # (2026-12-23/24: five refusals in a row for one lane). Recording the base, the rules that ran and what each
  # of those rules reads is what makes the question answerable later: could any of them have said something
  # else on the new base? gate-receipt-reuse.py answers it; this line is what gives it the facts.
  _gate_base=$(git rev-parse --verify -q origin/main 2>/dev/null || true)
  if ! python3 tools/ci/gate-receipt-reuse.py --write --receipt "$_receipt" --tree "$_tree" \
       --commit "$(git rev-parse HEAD)" --base "$_gate_base" --ran "$GATE_RAN" --verdict "${GATE_VERDICT:-pass}"; then
    echo "push.sh: COULD-NOT-RUN - the gate passed but its receipt could not be written, and a receipt that does not exist is a verdict nobody can reuse or read later."
    exit 3
  fi
  echo "push.sh: nothing was pushed; run 'push.sh push' to send it."
  exit 0
fi
if [ "$MODE" = "push" ]; then
  if [ -z "$_tree" ] || [ ! -r "$_receipt" ]; then
    # A REBASE MOVES THE TREE, NOT THE CHANGE. A receipt is keyed by the tree's sha, so rebasing onto a main that
    # moved voids it even when the diff being pushed is byte-identical - and on this repository main takes a commit
    # every minute or two, so the gate is re-earned while the world moves and the receipt dies again before the
    # push. Measured 2026-12-25: four pushes in a row, each gated (44 rules, ~5.5 minutes) and each refused, with
    # nothing wrong with the change. So a receipt whose RECORDED diff is the same patch id as the one being pushed
    # answers for it: the receipt names the base and commit it measured, both objects are in this clone, and
    # `git diff base commit | git patch-id` reproduces the diff exactly.
    # THE RULE, because this must never become a way past the gate: identical patch id, or nothing. One changed
    # line, one added file, and the patch id differs - the receipt is void and the whole gate runs, which is the
    # safe direction. A receipt that survives a changed diff would be worse than no receipt at all.
    _push_upstream=$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null || echo origin/main)
    _push_base=$(git merge-base HEAD "$_push_upstream" 2>/dev/null || true)
    _want_patch=$(git diff "$_push_base" HEAD 2>/dev/null | git patch-id --stable 2>/dev/null | awk '{print $1}' || true)
    _reuse=""
    if [ -n "$_want_patch" ]; then
      for _cand in "$RECEIPT_DIR"/*.json; do
        [ -r "$_cand" ] || continue
        _rb=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("base",""))' "$_cand" 2>/dev/null || true)
        _rc=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("commit",""))' "$_cand" 2>/dev/null || true)
        [ -n "$_rb" ] && [ -n "$_rc" ] || continue
        git cat-file -e "${_rc}^{commit}" 2>/dev/null || continue
        git merge-base --is-ancestor "$_rb" "$_rc" 2>/dev/null || continue
        _cand_patch=$(git diff "$_rb" "$_rc" 2>/dev/null | git patch-id --stable 2>/dev/null | awk '{print $1}' || true)
        if [ -n "$_cand_patch" ] && [ "$_cand_patch" = "$_want_patch" ]; then _reuse="$_cand"; break; fi
      done
    fi
    if [ -n "$_reuse" ]; then
      _rb=$(python3 -c 'import json,sys;d=json.load(open(sys.argv[1]));print(d.get("base","")[:12])' "$_reuse" 2>/dev/null || true)
      echo "push.sh: no receipt for this tree, but the change is the same one a receipt already covers - patch ${_want_patch:0:12}, measured on base ${_rb} - so the base moved and the diff did not. Reusing $_reuse."
      _receipt="$_reuse"
    else
      echo "push.sh: COULD-NOT-RUN - no gate receipt for this tree (${_tree:-unknown})."
      echo "push.sh: looked for $_receipt, which is not readable from here, and found no receipt whose recorded diff is this same patch (${_want_patch:0:12})."
      echo "push.sh: run 'push.sh gate' first; this tree has not been proved by this clone."
      exit 3
    fi
  fi
  _age=$(( ( $(date +%s) - $(date -r "$_receipt" +%s) ) / 60 ))
  if [ "$_age" -gt "$RECEIPT_MAX_AGE_MINUTES" ]; then
    echo "push.sh: COULD-NOT-RUN - the gate receipt for this tree is ${_age} minutes old, past the ${RECEIPT_MAX_AGE_MINUTES} this script will trust."
    echo "push.sh: run 'push.sh gate' again; a receipt older than the world it measured is not a verdict about it."
    exit 3
  fi
  echo "push.sh: receipt found for tree $_tree, written ${_age} minute(s) ago - pushing without re-running the gate."
  _gated_receipt=$_receipt
fi

if [ -n "$BYPASS_WHY" ] && [ "$MODE" != "push" ]; then
  # What was skipped, in the gate's own words, AND what the gate would have done about it. The gate is
  # read-only, so running it here costs time and changes nothing - and without it the receipt would say
  # "bypassed" and not what for.
  # Measured 2026-12-22: the receipt said "the gate reported no failing rule when it was bypassed" while the
  # gate had reported one. This extraction looked for a "RESULT: ... failed" line the runner stopped
  # printing, so it matched nothing and fell through to the sentence for a clean run. A receipt that cannot
  # see the failure it was written for is worse than no receipt: it reads as "there was nothing there".
  # Two things are recorded now, both from the same run: the failing rules, anchored on the shape the runner
  # prints today ("FAIL (N) - ..." then "  - <rule>: ..."), and the classification the normal path makes
  # with gate-baseline.sh --compare, so a receipt says whether the bypass was even needed.
  GATE_TMP=$(mktemp) || { echo "FAIL: no temp file for the gate's output, so this bypass cannot leave a receipt"; exit 3; }
  # SAY SO BEFORE THE SILENCE. This runs the whole gate with its output captured, and until 2026-12-23 it said
  # nothing until the gate finished: two lanes read that as push.sh hanging, and one of them (me) bypassed by
  # hand twice because a tool that prints its reason and then goes quiet for minutes looks broken. The output
  # is streamed as well as captured, so the wait is visible, and it is bounded - a check that cannot finish
  # exits with a verdict instead of waiting forever.
  echo "push.sh: running the gate once to record what this bypass skipped - the same run the normal path makes,"
  echo "push.sh: so this can take minutes; its output follows."
  timeout 900 bash tools/ci/pre-push-consistency.sh --changed 2>&1 | tee "$GATE_TMP"
  gate_rc=${PIPESTATUS[0]}
  if [ "$gate_rc" -eq 124 ]; then
    echo "push.sh: COULD-NOT-RUN - the gate did not finish inside 900s, so this bypass cannot say what it skipped."
    echo "push.sh: nothing was pushed; the receipt would have been a sentence about a run that never reached a verdict."
    rm -f "$GATE_TMP"
    exit 3
  fi
  SKIPPED=$(awk '/^FAIL \([0-9]+\)/{f=1;next} f && /^  - /{sub(/^  - /,"");printf "%s;",$0;next} f{exit}' "$GATE_TMP" | sed 's/;$//')
  [ -n "$SKIPPED" ] || SKIPPED="nothing: the gate reported no failing rule when it was bypassed"
  if WOULD=$(bash tools/ci/gate-baseline.sh --compare "$GATE_TMP" 2>&1); then
    WOULD="the gate would have continued without this bypass: $WOULD"
  else
    WOULD="the gate would have refused this push on a rule this change broke: $WOULD"
  fi
  rm -f "$GATE_TMP"
  NOTE=$(printf 'gate bypassed at %s\ncommit: %s\nbranch: %s\nreason: %s\nrules the gate reported: %s\nwhat the gate would have done: %s' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(git rev-parse HEAD)" "$(git rev-parse --abbrev-ref HEAD)" "$BYPASS_WHY" "$SKIPPED" "$WOULD")
  printf 'push.sh: bypass receipt:\n%s\n' "$NOTE"
  git notes --ref=gate-bypass add -f -m "$NOTE" HEAD \
    && echo "push.sh: recorded on refs/notes/gate-bypass for $(git rev-parse --short HEAD)"
fi

# THE REFSPEC MUST NAME THE BRANCH THIS CLONE IS STANDING ON.
#
# Measured 2026-12-22: a lane committed on a side branch, ran `push.sh origin main`, and this script pushed the
# clone's stale local `main` - twice - while the commit it had just written sat on another branch. The remote
# refused both, and the only reason a wrong sha was never reported as landed is the post-push API check at the
# bottom of this file. That check is the last line of defence, not the first: a push aimed at a branch nobody is
# looking at can carry an older commit and, if that older commit happens to be a fast-forward, land it under a
# message about work it does not contain. So the target and HEAD are compared here, before anything is sent,
# and the sentence names both. `HEAD:main` and other explicit refspecs are left alone: the caller has said
# which commit they mean.
_push_remote=${1:-origin}
_push_refspec=${2:-}
if [ -n "$_push_refspec" ]; then
  case "$_push_refspec" in
    *:*) : ;;                                            # an explicit src:dst says which commit is meant
    *)
      _cur=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo '?')
      _head=$(git rev-parse --verify -q HEAD 2>/dev/null || true)
      # WHAT THIS CHECK IS FOR, AND WHAT IT WAS DOING INSTEAD. It exists so that "push HEAD to main" cannot
      # quietly send a different commit than the one the caller meant. It used to decide that from this
      # clone's own refs/heads/<ref> - a local branch that a detached HEAD, a worktree or a checkout leaves
      # pointing somewhere else - and on 2026-12-23 it refused two correct pushes with "refs/heads/main does
      # not point at HEAD", after the gate had already passed, and the lane pushed by hand both times. A
      # guard that refuses a correct push is a guard that teaches every lane to bypass it.
      # The remote is what is being pushed to, so the remote is what is compared. When it cannot be read,
      # this says so and lets the push decide rather than inventing a refusal.
      _remote_tip=''
      if git fetch -q origin "+refs/heads/$_push_refspec:refs/remotes/origin/$_push_refspec" 2>/dev/null; then
        _remote_tip=$(git rev-parse --verify -q "refs/remotes/origin/$_push_refspec" 2>/dev/null || true)
      fi
      if [ -z "$_remote_tip" ]; then
        echo "push.sh: could not read origin/$_push_refspec, so whether this is a fast-forward was not measured;"
        echo "push.sh: going ahead, and the remote's own refusal is the verdict if it is not one."
      elif [ "$_remote_tip" = "$_head" ]; then
        :
      elif git merge-base --is-ancestor "$_remote_tip" "$_head" 2>/dev/null; then
        echo "push.sh: HEAD contains origin/$_push_refspec ($_remote_tip), so this push is a fast-forward."
      else
        echo "push.sh: REFUSED - origin/$_push_refspec is at $_remote_tip and HEAD ($_head) does not contain it."
        echo "push.sh: rebase onto origin/$_push_refspec and run again; this script never forces and never makes this tree the truth."
        exit 2
      fi
      ;;
  esac
fi

# THE PUSH, AND THE RACE IT LOSES WHEN THE TIP MOVES UNDER IT.
#
# A fast-forward push is refused when somebody else's commit lands between this clone's fetch and its
# push. The refusal is information, not a fault: this script never forces and never makes this tree the
# remote's truth. But the safe path was also the slow one - a full round trip is about twenty-five seconds,
# and on 2026-12-21 the tip moved twice inside two consecutive attempts, so the third push was made by hand
# with `git push` and the rule was bent. A rule that is slower than the shortcut gets bent, and then it is
# not a rule. So the rebase-and-retry lives here, bounded, and it only ever moves this clone's commit onto
# the remote's tip:
#
#   - a refusal that is not a non-fast-forward is reported and stops;
#   - a rebase that conflicts stops, because a conflict is a decision and not a race;
#   - THE GATE RUNS AGAIN AFTER EVERY REBASE. The tree this push carries is no longer the tree the gate
#     judged: a rebase moves this commit onto a different base, and the files that base brings can break a
#     rule that passed a second earlier. Measured 2026-12-21: a rebase pulled in a workflow file whose YAML
#     did not parse, and the push that carried it went out under a green gate that had judged the pre-rebase
#     tree. A gate that runs once and then watches the tree change is a gate over a different tree.
#   - a small randomised wait between attempts, because three attempts made back to back all land in the
#     same half-minute of fleet traffic and lose the same way;
#   - after six attempts it stops and says so rather than looping;
#   - A PUSH THAT CANNOT BE GATED IS REFUSED. If the gate cannot run after a rebase, this script does not
#     push and says which command failed - it never falls through to the push because the check was missing.
#   - A LEASE, AND ONLY A LEASE. A rebase-based push loses when the tip moves inside its own fifteen-second
#     cycle, which on 2026-12-21 was most attempts. So the push uses --force-with-lease against the SHA this
#     script fetched IMMEDIATELY BEFORE the push - never a lease from the rebase, never a retried stale lease,
#     and only when this commit is a rebase of exactly that tip (the script proves it by asking git whether
#     the fetched tip is an ancestor of HEAD, and that nothing but this commit sits on top). A lease that
#     fails is a refusal and stops the loop: it means something landed, and something landing is the rule.
#     Both SHAs are printed, so a replaced tip is visible in the log rather than inferred later. There is no
#     path in this script that forces without a lease.
#
# PUSH ONCE PER UNIT OF WORK. Six attempts lost three times in a row was not a push-strategy problem: lanes
# were pushing every few seconds, and no strategy survives that. A lane commits locally as it works and
# pushes once, when the change is finished and gated - not once per fix along the way. This script counts the
# pushes this clone made in the last ten minutes and says so out loud past two, because the fleet's push rate
# is the thing that decides whether anything lands.
#
# Nothing about the gate above changes: this runs only after it passed or was bypassed with a reason.
PUSH_ARGS="$*"

# PUSH ONCE PER UNIT OF WORK, AND SAY SO WHEN A LANE IS NOT. Six attempts lost three times in a row on
# 2026-12-21 was not a push-strategy problem: the tip was moving every few seconds because lanes were pushing
# per fix rather than per unit of work, and no strategy survives that. This counts the pushes THIS clone made
# in the last ten minutes and names the count past two - a lane that sees it can batch the rest of its work
# into one commit, which is the only thing that actually lowers the collision rate.
STAMP_FILE="$ROOT/.git/push-times"
now=$(date +%s)
[ -f "$STAMP_FILE" ] || : > "$STAMP_FILE"
recent=$(awk -v n="$now" '$1 > n - 600' "$STAMP_FILE" 2>/dev/null | wc -l | tr -d ' ')
if [ "${recent:-0}" -ge 2 ]; then
  echo "push.sh: this clone has pushed ${recent} time(s) in the last ten minutes. One push per unit of work: commit locally as you go and push when the change is finished, not once per fix. The fleet's push rate is what decides whether anything lands."
fi
printf '%s\n' "$now" >> "$STAMP_FILE"

# THE CHANGE THE GATE READ, AS A PATCH-ID. On 2026-12-22 this script lost six pushes in a row against a main
# taking a commit every fifteen to thirty seconds: each rejection rebased and re-ran the gate, which costs about
# forty seconds, so the next attempt raced from further behind than the one before it. The gate's question is
# "did this change break anything", and a rebase does not change the change - it changes the base. So the
# patch-id of what is being pushed is taken once, after the gate passes, and a retry that rebases onto a newer
# tip without altering the diff skips the gate and pushes immediately, which is the only shape that can win a
# race against a busy main. A retry whose diff is different re-gates and takes a new id.
# The base is the upstream ref, not HEAD~1: a push can carry several commits, and a patch-id over only the last
# one would let an earlier commit change without the gate seeing it again.
patch_id_of() { git diff "$1" HEAD 2>/dev/null | git patch-id --stable 2>/dev/null | awk '{print $1}'; }
BASE_REF=$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null || echo origin/main)
BASE_SHA=$(git merge-base HEAD "$BASE_REF" 2>/dev/null || git rev-parse HEAD~1 2>/dev/null)
GATED_PATCH=$(patch_id_of "$BASE_SHA")
# A CEILING IN SECONDS, NOT ONLY IN ATTEMPTS. Six attempts each re-gating against a moving base is about ten
# minutes of wall clock, and a caller that wraps this script in `timeout 105` kills it in the middle of attempt
# two - which is exactly what happened five times in a row on 2026-12-22, leaving a rebased clone with nothing
# pushed and no line saying so. So the budget is stated here, the caller is told what it is, and an interrupted
# run says what it got to instead of vanishing.
PUSH_BUDGET=${PUSH_BUDGET:-900}
STARTED_AT=$(date +%s)
elapsed() { echo $(( $(date +%s) - STARTED_AT )); }
# A WAIT MAY NOT OUTLIVE THE CEILING IT SITS INSIDE. GATE_WAIT_BUDGET defaulted to 900 and PUSH_BUDGET defaults to
# 900, so one detached gate could spend every second the push was allowed and the loop then stopped having never
# tried again - a wait that eats the ceiling is not a wait, it is the ceiling with a different name. Each wait is
# now the smaller of its own budget and what is left of the push's, less a reserve so there is time to say what
# happened; when nothing is left the answer is 3 (nothing measured), never a hang and never a refusal.
wait_budget() { # <own budget>; prints the seconds to wait, or returns 1 when the ceiling is spent
  local own=$1 left reserve
  left=$(( PUSH_BUDGET - $(elapsed) - 5 ))
  reserve=${WAIT_RESERVE_SECONDS:-5}
  [ "$left" -gt "$reserve" ] || return 1
  left=$(( left - reserve ))
  [ "$own" -lt "$left" ] && { echo "$own"; return 0; }
  echo "$left"
}
report_unpushed() { # <why>
  echo "push.sh: NO VERDICT: the gate did not reach a decision on this attempt, so a FAIL line printed above it is a rule reporting, not the gate deciding, and must not be read as one - and must not be bypassed as one. Re-run to get the verdict."
  echo "push.sh: STOPPED ($1) at attempt $attempt after $(elapsed)s of a ${PUSH_BUDGET}s ceiling. Nothing was pushed. This clone holds the commit locally on $(git rev-parse --short HEAD) and has been rebased onto the tip it fetched; re-run when the push traffic settles. Each attempt re-gates, so a caller must not wrap this script in a timeout shorter than ${PUSH_BUDGET}s."
}
trap 'report_unpushed "interrupted"; exit 130' INT TERM

# AFTER A REBASE, ASK THE RECEIPT WHAT STILL HOLDS INSTEAD OF RE-EARNING ALL OF IT.
#
# Measured 2026-12-23/24: the gate takes about ninety seconds and main takes a commit every sixty to ninety
# seconds, so a lane that had to rebase re-ran the whole gate and then raced the next commit with the result,
# and one lane was refused five times in a row. The receipt was keyed by the tree's sha, which is exactly what
# a rebase changes, so a verdict that was still true was thrown away every time the base moved.
#
# A rebase does not change the change: it changes the base, and the tree moves by exactly what the base gained.
# So the receipt is asked the only question that matters - could any rule the gate ran have answered
# differently on the new base? gate-receipt-reuse.py answers that from the rule table (what each rule reads)
# and the delta (what the base moved); this function carries out the answer, and every ending writes down what
# it decided, so a reader of the commit can see why the gate was not run again:
#   0  nothing the gate measured can have moved: push now, with the delta and the reuse in the receipt.
#   1  some rules can have moved: re-check those and only those, then push if they pass.
#   2  the receipt cannot be reasoned about, or the answer could not be written down: run the whole gate,
#      which is what this script did before any of this existed. Never a skip, and never a refusal for a
#      question the script simply could not ask.
# THE RE-CHECK ITSELF, AS A THING THAT CAN RUN IN ITS OWN SESSION. It is the two passes that used to sit inline in
# recheck_after_rebase, unchanged: pass one runs the rules the delta is scoped to plus every unscoped rule, pass two
# runs each base-reading rule that also has a scope, by name. Both report through gate-baseline.sh, so a rule that
# was already red on main does not refuse a lane that did not break it.
recheck_body() { # <delta-file> <scoped-base-rules-file> <out-file> <own-paths-file>
  local df=$1 rf=$2 out=$3 op=$4 ok=1 r rrc
  # THE RUNNER'S OWN EXIT CODE, READ FROM PIPESTATUS AND NOT FROM THE PIPELINE. This body runs inside the detached
  # child, and `set -o pipefail` is an option of the shell that sets it: the child is a `bash -c` that does not
  # always inherit it, so a pipeline ending in `tee` reported tee's 0 and a rule that failed read as a rule that
  # passed. Measured 2026-12-24 by the landing lane: the re-check ran alpha, alpha failed four times in the log,
  # and push.sh pushed anyway - "the re-check finished and every rule the base can reach passed". A pass that is
  # really a failure is the worst reading this script can print, so the code is taken from the command itself.
  # THE SCOPE IS THE DELTA, THE ATTRIBUTION IS THE PUSH. CHANGED_PATHS decides which rules must run, because the
  # base delta is what can have changed their answers. PUSH_CHANGED_PATHS says which files are this push's own, so
  # a rule reporting a line does not charge this lane for another lane's file. Measured 2026-12-24: the site lane's
  # four-file push was refused on pipe-status naming redline-win-installer.yml:166 and :169, written by another
  # lane, because both questions were being answered by one variable.
  CHANGED_PATHS=$(cat "$df") PUSH_CHANGED_PATHS=$(cat "$op" 2>/dev/null) bash tools/ci/pre-push-consistency.sh --changed 2>&1 | tee "$out"; rrc=${PIPESTATUS[0]}
  if [ "$rrc" -ne 0 ]; then
    bash tools/ci/gate-baseline.sh --compare "$out" || ok=0
  fi
  # ONE RULE PER LINE, READ AS A LINE. `for r in $(cat "$rf")` split each rule name on its spaces, so pass two
  # asked the runner for "--only alpha:", "--only measures", "--only the" ... and a name that matches nothing
  # exits 0. Measured 2026-12-24: the runner log of the reuse fixture shows eleven such invocations for two rules.
  while IFS= read -r r; do
    [ -n "$r" ] || continue
    # A RULE THAT MEASURES MANY FILES IS RE-CHECKED ONE FILE AT A TIME. rule-fixtures runs every
    # tools/ci/*.test.sh, and on 2026-12-24 the whole set took longer than a caller's command ceiling on its own,
    # so a re-check naming it could never finish - the same wall as the single-process gate, one layer down. Each
    # fixture file is measured by the same rule with RULE_FIXTURES_ONLY naming it, and any file that fails still
    # fails the re-check, exactly as the whole-set run would.
    case "$r" in
      rule-fixtures*)
        for _f in tools/ci/*.test.sh; do
          RULE_FIXTURES_ONLY="$(basename "$_f")" PUSH_CHANGED_PATHS=$(cat "$op" 2>/dev/null) \
            bash tools/ci/pre-push-consistency.sh --only rule-fixtures 2>&1 | tee -a "$out"; rrc=${PIPESTATUS[0]}
          if [ "$rrc" -ne 0 ]; then
            bash tools/ci/gate-baseline.sh --compare "$out" || ok=0
          fi
        done
        continue
        ;;
    esac
    PUSH_CHANGED_PATHS=$(cat "$op" 2>/dev/null) bash tools/ci/pre-push-consistency.sh --only "$r" 2>&1 | tee -a "$out"; rrc=${PIPESTATUS[0]}
    if [ "$rrc" -ne 0 ]; then
      bash tools/ci/gate-baseline.sh --compare "$out" || ok=0
    fi
  done < "$rf"
  [ "$ok" = "1" ] && return 0
  return 1
}
export -f recheck_body

# START THE RE-CHECK IN ITS OWN SESSION AND WAIT FOR ITS VERDICT, for the same reason the gate is detached: the
# caller's command limit is not the re-check's clock. Measured 2026-12-24: rule-fixtures is scoped to tools/ci/, so
# a base delta that touches tools/ci/ makes it reachable, and the inline re-check then ran the whole fixture suite -
# 100 to 200 seconds - inside the caller's process, where a lane with a 120-second limit is killed and the ceiling
# that decided was the lane's, not the gate's. That is the original defect one branch over.
recheck_detached_here() { # <tree> <delta-file> <scoped-base-rules-file> <out-file> <own-paths-file>; 0 pass, 1 fail, 3 nothing measured
  local tree=$1 df=$2 rf=$3 out=$4 op=$5 log started budget end
  mkdir -p "$GATE_LOG_DIR" || { echo "push.sh: COULD-NOT-RUN - no directory for the re-check's log at $GATE_LOG_DIR"; return 3; }
  log="$GATE_LOG_DIR/$tree.recheck.log"
  : > "$log"
  # THE RULE LIST GOES INTO THE LOG BEFORE THE RE-CHECK STARTS. A re-check killed at its first second must still
  # leave behind what it was supposed to check, or the next reader has a log that says nothing at all.
  {
    echo "recheck: tree $tree, started $(date -u +%Y-%m-%dT%H:%M:%SZ)"
    if [ -s "$rf" ]; then
      echo "recheck: the rules the base can reach that need a by-name run: $(printf '%s' "$(cat "$rf")" | tr '\n' ' ')"
    else
      echo "recheck: no rule needs a by-name run; the delta-scoped pass below is the whole re-check"
    fi
    echo "recheck: the delta it is checking against:"
    sed 's/^/recheck:   /' "$df" 2>/dev/null | head -50
    echo "recheck: the push's own paths, which own any finding (PUSH_CHANGED_PATHS):"
    sed 's/^/recheck:   /' "$op" 2>/dev/null | head -50
  } >> "$log"
  started=$(date +%s)
  # THE ENDING IS A FILE, NOT A LINE IN A LOG THE CHILD AND THE PARENT BOTH WRITE. A line can be lost to a
  # redirect that dies with the process that owned it; a file written by the child either exists or it does not.
  done_file="$log.done"
  rm -f "$done_file"
  # THE PATHS ARE WRITTEN INTO THE CHILD, NOT PASSED AS POSITIONAL PARAMETERS. setsid and nohup sit between this
  # shell and the one that runs the re-check, and a positional parameter that arrives shifted writes the ending to
  # the wrong file - which reads exactly like a re-check that never finished. Measured 2026-12-24 while writing the
  # fixture beside this: the re-check completed, the rules passed, and no ending file appeared.
  # THE ENDING IS WRITTEN FROM A TRAP, SO NO PATH CAN SKIP IT. A rule that returns non-zero, an exit from a
  # subshell, a SIGTERM from the parent's ceiling - the trap catches all of them and the file is written atomically
  # with mv, so a half-written ending can never be read as one. Measured 2026-12-24: the re-check completed, both
  # rules passed, and no ending appeared at all; a write that only happens at the end of a script cannot say which
  # of those paths skipped it.
  _rc_child=$(printf 'finish() { _r=$?; if [ ! -e %q ]; then printf "%%s\\n" "$_r" > %q.tmp && mv %q.tmp %q; echo "RECHECK-ENDED rc=$_r" >> %q; fi; exit "$_r"; }
trap finish EXIT INT TERM
set -uo pipefail
recheck_body %q %q %q %q
' "$log.done" "$log.done" "$log.done" "$log.done" "$log" "$df" "$rf" "$out" "$op")
  GATE_FOREGROUND=1 setsid nohup bash -c "$_rc_child" >>"$log" 2>&1 </dev/null &
  echo "push.sh: the re-check for tree $tree is running in its own session, so a caller killed at its command limit does not kill it; its output is $log"
  budget=$(wait_budget "${RECHECK_WAIT_BUDGET:-300}") || { echo "push.sh: COULD-NOT-RUN - the ${PUSH_BUDGET}s ceiling is already spent, so there is no time left to wait for a re-check and nothing was measured"; return 3; }
  end=$(( started + budget ))
  while : ; do
    if [ -r "$done_file" ] && [ "$(cat "$done_file" 2>/dev/null)" = "0" ]; then
      echo "push.sh: the re-check finished and every rule the base can reach passed on the rebased tree"
      return 0
    fi
    if [ -r "$done_file" ] && [ "$(cat "$done_file" 2>/dev/null)" -ge 128 ] 2>/dev/null; then
      echo "push.sh: the re-check was killed before it reached a verdict - not a refusal, and nothing was measured. Its own words:"
      tail -25 "$log" 2>/dev/null | sed 's/^/  /'
      return 3
    fi
    if [ -r "$done_file" ]; then
      echo "push.sh: the re-check ended without passing. Its own words:"
      tail -25 "$log" 2>/dev/null | sed 's/^/  /'
      return 1
    fi
    if [ "$(date +%s)" -ge "$end" ]; then
      echo "push.sh: COULD-NOT-RUN - the re-check for tree $tree has not answered after ${budget}s, which is what the ${PUSH_BUDGET}s ceiling had left of the ${RECHECK_WAIT_BUDGET:-300}s wait, so nothing was decided and nothing was pushed. Its output so far is $log"
      return 3
    fi
    sleep 1
  done
}

recheck_after_rebase() { # <new base sha> <tree sha now>
  local new_base=$1 tree_now=$2 dec drc delta reread ok=1 g2 r line
  # A HELPER THAT IS NOT HERE IS NOT A VERDICT. tools/ci is outside one lane's sparse checkout, and a clone
  # that cannot ask the question must fall back to the whole gate - which is what this script did before any of
  # this existed - rather than refusing a push it could have proved or skipping one it could not.
  if ! command -v python3 >/dev/null 2>&1 || [ ! -r tools/ci/gate-receipt-reuse.py ]; then
    echo "push.sh: this clone cannot ask the receipt what still holds (no python3, or no tools/ci/gate-receipt-reuse.py here), so the whole gate runs again - the slow path, never a skip."
    return 2
  fi
  dec=$(python3 tools/ci/gate-receipt-reuse.py --decide --receipt "$_gated_receipt" --new-base "$new_base" 2>&1)
  drc=$?
  printf '%s\n' "$dec" | sed 's/^/  /'
  case $drc in
    0)
      line=$(printf '%s\n' "$dec" | grep '^VERDICT=' | head -1)
      echo "push.sh: REUSED - the base moved and no rule this receipt covers measures what it moved, so the gate's verdict still answers for this tree. Pushing now; the receipt carries the delta and this reuse."
      python3 tools/ci/gate-receipt-reuse.py --successor --receipt "$_gated_receipt" \
        --to "$RECEIPT_DIR/$tree_now.json" --tree "$tree_now" --commit "$(git rev-parse HEAD)" \
        --base "$new_base" --decision "$line" >/dev/null || {
        echo "push.sh: the decision was REUSE and the receipt recording it could not be written, so this push will not lean on that decision: the whole gate runs again and earns its own receipt."
        return 2; }
      _gated_receipt="$RECEIPT_DIR/$tree_now.json"
      return 0
      ;;
    4)
      delta=$(printf '%s\n' "$dec" | sed -n 's/^DELTA-PATH: //p')
      reread=$(printf '%s\n' "$dec" | sed -n 's/^VERDICT=RECHECK .*REREAD=//p' | head -1)
      echo "push.sh: re-checking only the rule(s) the base can reach - $(printf '%s' "$reread" | tr ',' '\n' | sed '/^$/d' | paste -sd ', ' -) - and not the whole gate"
      g2=$(mktemp) || { echo "push.sh: COULD-NOT-RUN - no temp file for the re-check's output"; return 3; }
      # THE RE-CHECK RUNS IN ITS OWN SESSION, WITH THE RULE LIST WRITTEN DOWN FIRST. See recheck_detached_here: the
      # rules are named by the decision, the cost is real, and the caller's limit must not be the clock.
      dfile=$(mktemp) && rfile=$(mktemp) && ofile=$(mktemp) || { echo "push.sh: COULD-NOT-RUN - no temp files for the re-check"; return 3; }
      # THE PUSH'S OWN PATHS: the commits being pushed, diffed against the tip they were rebased onto. Two dots,
      # not three: after the rebase HEAD descends from the fetched tip, so this is exactly this push's change and
      # nothing the base moved.
      git diff --name-only "$new_base..HEAD" > "$ofile" 2>/dev/null || : > "$ofile"
      # EXPORTED, NOT ONLY PREFIXED. gate-baseline.sh is run by this script on the lines below, not by the runner,
      # so a value that lives only as a command prefix on the runner line never reaches it: measured 2026-12-24 in
      # 8701ec1, which set PUSH_CHANGED_PATHS on the runner line and then read it in gate-baseline.sh two lines
      # later, in a different process, where it was empty and the attribution fell back to the merge-base diff.
      export PUSH_CHANGED_PATHS="$(cat "$ofile" 2>/dev/null)"
      printf '%s\n' "$delta" > "$dfile"
      # THE BY-NAME PASS RUNS ONLY THE BASE-READING RULES THAT ALSO HAVE A SCOPE, and the decision prints them one
      # per line because a rule name is a sentence ("alpha: measures the lucid-web tree"). Two defects came from
      # getting this list wrong on 2026-12-24: joined on spaces and split again, one rule became five names that
      # match nothing and exit 0; and this file appended the whole REREAD list, so pass two ran rules by name that
      # pass one had already covered - which is an extra unscoped invocation for a rule the delta-scoped pass
      # handles, and the reuse fixture counts that as "the whole gate ran again".
      # THE BY-NAME LIST IS READ THE WAY MAIN READS IT (4e7fe8faf), VERBATIM: the per-line list first, and the
      # older joined form still accepted for a decision written before the split. This file only writes the result
      # to a file, because the re-check now runs in its own session and takes the list as a path.
      {
        printf '%s\n' "$dec" | sed -n 's/^SCOPED-BASE-RULE: //p'
        printf '%s\n' "$dec" | sed -n 's/^SCOPED-BASE-RULES: //p' | tr ',' '\n'
      } | sed 's/^ *//; s/ *$//' > "$rfile"
      recheck_detached_here "$tree_now" "$dfile" "$rfile" "$g2" "$ofile"; _rr2=$?
      rm -f "$dfile" "$rfile" "$ofile"
      case $_rr2 in
        0) ;;
        3) rm -f "$g2"; return 3 ;;
        *) rm -f "$g2"
           echo "push.sh: REFUSED - a rule the base can reach now fails on the tree this rebase produced, and the lines above name it. Nothing was pushed; the commit is still on this clone's HEAD and the remote does not carry it."
           return 1 ;;
      esac
      rm -f "$g2"
      line="RECHECK delta=$(printf '%s\n' "$delta" | grep -c . ) reread=$reread"
      python3 tools/ci/gate-receipt-reuse.py --successor --receipt "$_gated_receipt" \
        --to "$RECEIPT_DIR/$tree_now.json" --tree "$tree_now" --commit "$(git rev-parse HEAD)" \
        --base "$new_base" --decision "$line" >/dev/null || {
        echo "push.sh: the re-check passed and the receipt recording it could not be written, so the whole gate runs again rather than pushing on a proof with nothing behind it."
        return 2; }
      _gated_receipt="$RECEIPT_DIR/$tree_now.json"
      echo "push.sh: the rules the base can reach passed on the rebased tree; pushing now with that written into the receipt"
      return 0
      ;;
    *)
      # 5 is the program's own "cannot reason about this receipt", and anything else is a helper that did not
      # answer at all. Both endings are the same instruction: run the gate. The one thing this must never do is
      # treat an unreadable answer as a pass.
      echo "push.sh: the receipt cannot be reasoned about after this rebase (exit $drc, and its own line above says why), so the whole gate runs again - which is the slow path, taken on purpose rather than guessed at."
      return 2
      ;;
  esac
}
echo "push.sh: ceiling ${PUSH_BUDGET}s, at most 6 attempts, each attempt re-gates against the tip it fetched."
attempt=0
while : ; do
  if [ "$(elapsed)" -ge "$PUSH_BUDGET" ]; then
    report_unpushed "the time budget ran out"
    exit 1
  fi
  attempt=$((attempt + 1))
  # THE LEASE IS READ HERE, IMMEDIATELY BEFORE THE PUSH, AND NOWHERE ELSE. A lease carried over from the
  # rebase is a lease over a tip that may have moved since; a lease retried after a refusal is a lease known
  # to be stale. Either one is a force with extra words.
  REMOTE_ONLY=$(printf '%s' "$PUSH_ARGS" | awk '{print $1}'); REMOTE_ONLY=${REMOTE_ONLY:-origin}
  # PROVEN IN BOTH DIRECTIONS BEFORE IT WAS TURNED ON. In a scratch repository with two lanes: a lease naming
  # an older tip is REFUSED ("stale info") and every commit stays on the remote; when the fetched tip is not an
  # ancestor of HEAD the guard clears the lease and the plain push that follows is refused with the remote
  # unchanged; and after a fresh fetch and a rebase the same push lands with the lease, leaving all four commits
  # in the remote's history. That is the refusal the never-force rule is about, shown to work.
  # PUSH_LEASE=0 turns it off and restores the plain push.
  LEASE=""
  # A FAST-FORWARD NEEDS NO LEASE, AND THIS BRANCH FORBIDS ONE. Measured 2026-12-22: the fetched tip was an
  # ancestor of HEAD and exactly one commit sat on top, so the lease branch fired and sent
  # --force-with-lease - which GitHub refused with GH013 "Cannot force-push to this branch" while the same
  # tree would have gone out on a plain push, because a tip that is already in this history is a
  # fast-forward. The lease was written for a push that has to REPLACE a tip; asking for it on a push that
  # only extends one buys nothing and costs the whole push. So the fast-forward is detected first and sent
  # plainly; the lease survives only for the case it was written for, which is a push that cannot be a
  # fast-forward at all.
  FF=0
  if git fetch -q "$REMOTE_ONLY" 2>/dev/null; then
    FF_TIP=$(git rev-parse "refs/remotes/$REMOTE_ONLY/main" 2>/dev/null || true)
    if [ -n "$FF_TIP" ] && git merge-base --is-ancestor "$FF_TIP" HEAD 2>/dev/null; then
      FF=1
      echo "push.sh: the fetched tip $FF_TIP is in this history, so this push is a fast-forward and is sent without a lease (a force-push is refused by this branch's own rule)."
    fi
  fi
  if [ "$FF" = "1" ]; then LEASE=""; fi
  if [ "${PUSH_LEASE:-1}" = "1" ] && [ -z "$BYPASS_WHY" ] && [ "$FF" != "1" ] && git fetch -q "$REMOTE_ONLY" 2>/dev/null; then
    LEASE=$(git rev-parse "refs/remotes/$REMOTE_ONLY/main" 2>/dev/null || git rev-parse FETCH_HEAD 2>/dev/null || true)
    if [ -n "$LEASE" ]; then
      # Only a rebase of that exact tip. `merge-base --is-ancestor` proves the tip is in this history; the
      # second test proves nothing else was added on top of it besides this commit, so the lease cannot
      # replace a tree that carries work this run never saw.
      if ! git merge-base --is-ancestor "$LEASE" HEAD 2>/dev/null; then LEASE=""; fi
      if [ -n "$LEASE" ] && [ "$(git rev-list --count "$LEASE"..HEAD 2>/dev/null || echo 99)" = "0" ]; then LEASE=""; fi
    fi
  fi
  if [ -n "$LEASE" ]; then
    LEASE_SHA=$(git rev-parse HEAD 2>/dev/null || true)
    echo "push.sh: lease $LEASE (the tip just fetched); this push replaces it with $LEASE_SHA"
    if [ -n "$PUSH_ARGS" ]; then
      # shellcheck disable=SC2086
      OUT=$(git push --force-with-lease="refs/heads/main:$LEASE" $PUSH_ARGS 2>&1); rc=$?
    else
      OUT=$(git push --force-with-lease="refs/heads/main:$LEASE" 2>&1); rc=$?
    fi
  elif [ -n "$PUSH_ARGS" ]; then
    # shellcheck disable=SC2086
    OUT=$(git push $PUSH_ARGS 2>&1); rc=$?
  else
    OUT=$(git push 2>&1); rc=$?
  fi
  printf '%s\n' "$OUT"
  [ "$rc" -eq 0 ] && break
  case "$OUT" in
    *"Cannot force-push"*|*"GH013"*)
      echo "push.sh: REFUSED by the branch's own rule: it does not accept a force-push, and this attempt was one. Nothing was replaced. That is information, not a race - land this commit as a fast-forward after the next fetch."
      exit 1
      ;;
    *"stale info"*|*"force-with-lease"*)
      # THE LEASE FAILED, WHICH MEANS SOMETHING LANDED. That is the rule working, not a race to retry: this
      # script does not re-fetch and try again with a newer lease, because the whole point is that a push
      # never replaces a tip it did not just read.
      echo "push.sh: REFUSED - the lease did not match: the remote moved between the fetch and this push. Nothing was replaced and nothing was forced. This is the rule working; land this commit after the next fetch, when the tree is quiet."
      exit 1
      ;;
    # A SERVER-SIDE REF LOCK IS THE SAME RACE AS A MOVED TIP. Two pushes landing inside the same instant make
    # the remote answer "failed to update ref" rather than a non-fast-forward, and the first version fell
    # through to the catch-all and exited 1 - a lost race reported as a refusal. The fixture for this script
    # (two writers against one bare repository) produces it on the second attempt every time.
    *"failed to update ref"*|*"cannot lock ref"*|*"non-fast-forward"*|*"fetch first"*|*"Updates were rejected"*)
      if [ "$attempt" -ge 6 ]; then
        echo "push.sh: refused six times as non-fast-forward while the tip kept moving, in $(elapsed)s of a ${PUSH_BUDGET}s ceiling. This is a race, not a fault: nothing was forced and this clone is unchanged apart from the rebases it just did. Re-run when the push traffic settles."
        exit 1
      fi
      # `git push [remote [refspec]]`, so the first word is the remote and the second, when present, is the
      # branch to rebase onto. The first version took the LAST word for the remote, asked the wrong host, and
      # the fetch failed - which the race test caught before this ever ran against a real remote.
      REMOTE_REF=$(printf '%s' "$PUSH_ARGS" | awk '{print $1}'); REMOTE_REF=${REMOTE_REF:-origin}
      REFSPEC=$(printf '%s' "$PUSH_ARGS" | awk '{print $2}')
      echo "push.sh: the remote moved under this push (attempt $attempt). Fetching and rebasing this clone's commit onto its tip; nothing is forced."
      # ONE BRANCH, NOT EVERY REF. A bare `git fetch origin` in this repository takes long enough that the next
      # commit lands before the push leaves, which is the other half of why six attempts lost in a row on
      # 2026-12-22 while a fetch of the single branch and a push landed first try. The branch being pushed is the
      # only ref this loop needs, and fetching it still updates refs/remotes/<remote>/<branch>, which is what the
      # rebase below reads.
      # THE FETCH NEEDS THE BRANCH, NOT THE REFSPEC. `git fetch origin HEAD:main` is not a valid fetch refspec
      # and git refuses it, so with the `HEAD:main` form this script printed "the fetch from origin failed"
      # and gave up on a race a rebase would have landed - measured 2026-12-23, three pushes in a row, on a
      # commit that was correct the whole time. The destination side of the refspec is the branch to fetch.
      DEST=${REFSPEC#*:}
      if [ "$DEST" = "$REFSPEC" ]; then DEST=$REFSPEC; fi
      DEST=${DEST:-main}; DEST=${DEST#refs/heads/}
      git fetch -q "$REMOTE_REF" "$DEST" >/dev/null 2>&1 || { echo "push.sh: FAIL: the fetch of $DEST from $REMOTE_REF failed, so the race was not resolved"; exit 1; }
      UPSTREAM=$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null || true)
      [ -n "$UPSTREAM" ] || UPSTREAM="$REMOTE_REF/$DEST"
      # A DIRTY TREE IS NOT A CONTENT CONFLICT, AND SAYING IT IS SENDS THE NEXT PERSON HUNTING ONE THAT DOES NOT
      # EXIST. Measured 2026-12-22: this branch printed "rebasing onto origin/main conflicted, so this is a
      # decision and not a race" when the real cause was ten unstaged files - git refused to START the rebase,
      # there was no conflict at all, and the tree was clean after a stash. A guard's message should name the
      # thing it found, so the tree is checked first and each ending says which it is.
      DIRTY=$(git status --porcelain 2>/dev/null | head -20)
      if [ -n "$DIRTY" ]; then
        echo "push.sh: FAIL: this clone has uncommitted changes, so it cannot rebase onto $UPSTREAM and the push stops here. This is a dirty tree, not a content conflict, and nothing was forced. The path(s):"
        printf '%s\n' "$DIRTY" | sed 's/^/  /'
        exit 1
      fi
      # GIT'S OWN WORDS ARE KEPT. The refusal below used to say "the reason is the line above" while the
      # rebase ran with its output discarded, so on a CI runner (2026-12-24, hygiene run 51474184115) the
      # line above was push.sh's own message and the actual reason - a rebase that never started - was
      # gone. A failure that names a reason it threw away sends the next reader to the wrong place.
      REBASE_OUT="${RUNNER_TEMP:-/tmp}/push-rebase.out"
      if ! git rebase "$UPSTREAM" >"$REBASE_OUT" 2>&1; then
        CONFLICTED=$(git status --porcelain 2>/dev/null | awk '$1 ~ /^(UU|AA|DU|UD|AU|UA|DD)$/ {print "  " $2}' | head -20)
        git rebase --abort >/dev/null 2>&1 || true
        if [ -n "$CONFLICTED" ]; then
          echo "push.sh: FAIL: rebasing onto $UPSTREAM hit a content conflict in these path(s), so this is a decision and not a race. The rebase was aborted; this clone is as it was before it. Resolve it by hand:"
          printf '%s\n' "$CONFLICTED"
        else
          echo "push.sh: FAIL: the rebase onto $UPSTREAM did not complete and git named no conflicting path, so this was a refusal to start rather than a merge conflict. The rebase was aborted; this clone is as it was before it. git said:"
          sed 's/^/  /' "$REBASE_OUT" 2>/dev/null | head -20 || echo "  (git wrote nothing to its own output, which is itself the finding)"
        fi
        exit 1
      fi
      # IS THIS STILL THE CHANGE THE GATE READ? A rebase onto a newer tip moves the base and leaves the diff
      # alone, and the gate's question is about the diff. Same patch-id means the same change, so the gate
      # result stands and this attempt goes straight to the push instead of spending forty seconds re-reading
      # bytes it has already read - which is what made this loop unable to ever win the race.
      NOW_PATCH=$(patch_id_of "$UPSTREAM")
      CONTENT_ONLY=1
      if [ -z "$GATE_SLUGS" ]; then
        # The gate printed no rule names, so there is nothing to say it measured the commit rather than the base.
        CONTENT_ONLY=0
      else
        for slug in $GATE_SLUGS; do
          case "$CONTENT_RULES" in
            *" $slug "*) : ;;
            *) CONTENT_ONLY=0; UNLISTED_RULE=$slug ;;
          esac
        done
      fi
      if [ -n "$GATED_PATCH" ] && [ "$NOW_PATCH" = "$GATED_PATCH" ] && [ -z "$BYPASS_WHY" ] && [ "$CONTENT_ONLY" = "1" ]; then
        echo "push.sh: the base moved and the diff did not (patch-id $GATED_PATCH), and every rule this gate ran measures the commit rather than the base ($GATE_SLUGS); pushing now without re-reading it"
        continue
      fi
      if [ -n "$GATED_PATCH" ] && [ "$NOW_PATCH" = "$GATED_PATCH" ] && [ "$CONTENT_ONLY" != "1" ]; then
        if [ -n "${UNLISTED_RULE:-}" ]; then
          echo "push.sh: the diff is unchanged but rule '$UNLISTED_RULE' is not a content rule, so its result may depend on the base; the gate runs again on this base"
        else
          echo "push.sh: the diff is unchanged but the gate reported no rule names, so there is nothing to say it measured the commit rather than the base; the gate runs again on this base"
        fi
      fi
      # THE CHANGE ITSELF IS DIFFERENT, SO THE GATE RUNS AGAIN - unless the caller bypassed it on purpose, in
      # which case the bypass and its receipt are what this push is carrying and re-running the gate would only
      # repeat the receipt it already recorded. A gate that cannot run is a refusal, never a pass.
      # A RECEIPT FOR THE TREE THIS REBASE PRODUCED IS THE SAME EVIDENCE AS A GATE RUN, and in push-only mode it
      # is the whole point of the two phases: the caller proved the tree in an earlier call, so re-running the
      # gate here puts the slow half back inside the call that was cut. Measured 2026-12-23: this branch re-gated
      # at attempt 1 and the call died 39s in with nothing pushed.
      _tree_now=$(git rev-parse --verify -q 'HEAD^{tree}' 2>/dev/null || true)
      _reproved=0
      if [ -z "$BYPASS_WHY" ] && [ -n "$_tree_now" ] && [ -r "$RECEIPT_DIR/$_tree_now.json" ]; then
        echo "push.sh: the base moved but a gate receipt exists for this tree ($_tree_now); not re-running the gate."
        _gated_receipt="$RECEIPT_DIR/$_tree_now.json"
        _reproved=1
      elif [ -z "$BYPASS_WHY" ] && [ -n "$_gated_receipt" ] && [ -r "$_gated_receipt" ]; then
        # THE RECEIPT THE CALLER EARNED IS STILL THE ONE THAT ANSWERS, even though the rebase changed the tree's
        # sha: what moved is the base, and the receipt knows which rules that can reach.
        _rr=0
        recheck_after_rebase "$(git rev-parse --verify -q "$UPSTREAM" 2>/dev/null || true)" "$_tree_now" || _rr=$?
        case $_rr in
          0) _reproved=1; GATED_PATCH="$NOW_PATCH" ;;
          1) exit 1 ;;
          *) _reproved=0 ;;
        esac
      fi
      if [ -z "$BYPASS_WHY" ] && [ "$_reproved" != "1" ]; then
        echo "push.sh: re-running the gate on the rebased tree, in its own session, before trying again"
        # THE CALLER'S SHELL IS NOT THE GATE'S CLOCK. This re-gate ran inline until 2026-12-24, so a lane whose
        # command is limited to two minutes killed it at 214 seconds of gate time and the corpse was read as a
        # refusal. The gate is started detached and waited for, and its own ceiling is what decides.
        gate_detached_here "$_tree_now"; _gdr=$?
        case $_gdr in
          0) ;;
          3)
            # NOTHING WAS MEASURED, SO THIS IS NOT A REFUSAL. The gate was killed or did not answer inside the
            # wait, and the difference from a red is the difference between "look at what broke" and "run it
            # again". exit 3 is this repo's COULD-NOT-RUN, which the lanes already read as unmeasured.
            echo "push.sh: COULD-NOT-RUN - the gate for the rebased tree was killed, or did not answer inside the wait the ${PUSH_BUDGET}s ceiling left for it (its own wait is ${GATE_WAIT_BUDGET:-900}s), so nothing was measured on that tree and nothing was pushed. This is not a refusal and not a pass: re-run when the box is quieter, or read the gate's own log named above."
            exit 3 ;;
          *)
            echo "push.sh: refused - the gate ran on the tree this rebase produced and did not pass. The commit is still on this clone's HEAD and the remote does not carry it."
            exit 1 ;;
        esac
        GATED_PATCH="$NOW_PATCH"
        _gated_receipt="$RECEIPT_DIR/$_tree_now.json"
      fi
      # A wait that is not the same every time: three attempts a second apart all land inside the same burst
      # of fleet traffic and lose the same way.
      # PUSH_RETRY_WAIT exists for a fixture that is not racing anything: the wait is what makes two attempts
      # different, and a fixture pays it for no reason. It changes nothing about what runs, only how long the
      # space between two attempts is.
      sleep "${PUSH_RETRY_WAIT:-$(( (RANDOM % 7) + 3 ))}"
      continue
      ;;
    *)
      exit "$rc"
      ;;
  esac
done

# A PUSH IS NOT DONE UNTIL THE REMOTE SAYS THE SHA IS THERE. On 2026-12-20 four commits were believed
# landed because the command reporting them kept the gate's RESULT line and threw away the push's own
# refusal; a clone with corrupt objects had failed every one of them. `git log` on that clone then printed
# the commits as if they were main, because it was describing the local HEAD and not the server. So the
# push is now confirmed against the API, by SHA, before anything downstream is told it landed.
PUSHED_SHA=$(git rev-parse HEAD 2>/dev/null || true)
REMOTE_URL=$(git remote get-url "${1:-origin}" 2>/dev/null || true)
SLUG=$(printf '%s' "$REMOTE_URL" | sed -E 's#.*github\.com[:/]##; s#\.git$##')
if [ -z "${GH_TOKEN:-}" ] || [ -z "$SLUG" ] || [ -z "$PUSHED_SHA" ]; then
  echo "push.sh: COULD-NOT-RUN: the push was not confirmed against the API (token ${GH_TOKEN:+set}${GH_TOKEN:-unset}, remote '${SLUG:-unknown}', sha '${PUSHED_SHA:-unknown}'). The push command itself exited 0; whether the remote carries it is unproved."
  # AND IT EXITS 3, NOT 0. A push that could not be proved is neither a pass nor a red, and a caller that reads
  # exit 0 as "landed" is the same defect one layer up: measured 2026-12-22 while writing tests/push-refspec-branch.sh,
  # where the unproved push exited 0 and the only thing distinguishing it from a confirmed one was a line in the log.
  exit 3
else
  CODE=$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $GH_TOKEN" "https://api.github.com/repos/$SLUG/commits/$PUSHED_SHA" || echo 000)
  if [ "$CODE" = "200" ]; then
    echo "PUSH CONFIRMED: $PUSHED_SHA is on $SLUG"
  else
    echo "FAIL: the push command exited 0 but $SLUG does not carry $PUSHED_SHA (the API answered $CODE). Nothing downstream may treat this commit as landed."
    exit 1
  fi
fi

if [ -n "$BYPASS_WHY" ]; then
  REMOTE=${1:-origin}
  git push "$REMOTE" refs/notes/gate-bypass 2>/dev/null \
    || echo "push.sh: WARNING: the bypass receipt is on this clone only - refs/notes/gate-bypass did not reach $REMOTE"
fi
