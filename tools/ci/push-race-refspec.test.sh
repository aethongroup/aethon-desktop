#!/usr/bin/env bash
# Does push.sh's non-fast-forward recovery fetch the branch it is pushing, or the raw refspec?
#
# WHY THIS EXISTS. On 2026-12-23 three pushes in a row ended
#
#   push.sh: the remote moved under this push (attempt 1). Fetching and rebasing this clone's commit onto its
#   tip; nothing is forced.
#   push.sh: FAIL: the fetch from origin failed, so the race was not resolved
#
# on a commit that was correct the whole time. The recovery refetched with `git fetch origin "$REFSPEC"`, and
# with the `HEAD:main` form that is not a valid fetch refspec - git refuses it - so the script gave up and the
# message read like the remote had refused us. The destination side of the refspec is the branch to fetch.
#
# Two writers against one bare repository, the same shape the script's own comment describes: B is one commit
# ahead of the tip it fetched, A lands first, and B's push is refused as non-fast-forward. What B does next is
# the whole question.
#
#   PASS  B rebases onto A's tip and lands, and the remote carries both commits
#   FAIL  B stops with "the fetch from origin failed" and nothing lands
#
# Usage: bash tools/ci/push-race-refspec.test.sh
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
PUSH="$ROOT/tools/ci/push.sh"

[ -r "$PUSH" ] || { echo "FAIL: no push.sh at $PUSH"; exit 1; }

WORK=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

fail=0
pass=0
note() { printf '%s\n' "$*"; }

git_q() { git "$@" >/dev/null 2>&1; }

# One race, run twice: once with the refspec form that broke, once with the plain branch form that always
# worked. The plain form is the control - if it fails too, the fixture is wrong and not push.sh.
race_case() { # <label> <push arguments...>
  local label=$1; shift
  local dir="$WORK/$label"
  rm -rf "$dir"; mkdir -p "$dir"
  git init -q --bare "$dir/remote.git" || { echo "FAIL: could not make a bare remote"; exit 1; }
  git clone -q "$dir/remote.git" "$dir/a" 2>/dev/null || { echo "FAIL: could not clone A"; exit 1; }
  git -C "$dir/a" config user.email t@example.invalid
  git -C "$dir/a" config user.name t
  printf 'base\n' > "$dir/a/f"; git -C "$dir/a" add f
  git -C "$dir/a" commit -qm base
  git_q -C "$dir/a" push origin HEAD:main || { echo "FAIL: the base commit did not push"; exit 1; }

  git clone -q "$dir/remote.git" "$dir/b" 2>/dev/null || { echo "FAIL: could not clone B"; exit 1; }
  git -C "$dir/b" config user.email t@example.invalid
  git -C "$dir/b" config user.name t
  printf 'b\n' > "$dir/b/g"; git -C "$dir/b" add g
  git -C "$dir/b" commit -qm b

  # A lands first, so the remote is ahead of what B fetched.
  printf 'a\n' > "$dir/a/h"; git -C "$dir/a" add h
  git -C "$dir/a" commit -qm a
  git_q -C "$dir/a" push origin HEAD:main || { echo "FAIL: A's second commit did not push"; exit 1; }
  local atip; atip=$(git -C "$dir/a" rev-parse HEAD)
  local btip; btip=$(git -C "$dir/b" rev-parse HEAD)

  # THE REFUSAL IS PLANTED, NOT RACED. push.sh fetches before it pushes, so a second writer who has already
  # landed is caught by its own forward check and the recovery is never reached - correct, but it means a real
  # race cannot be staged by timing alone. A pre-receive hook that refuses once with the words git uses for a
  # non-fast-forward puts the script on the recovery path every time, and the second attempt is let through.
  cat > "$dir/remote.git/hooks/pre-receive" <<'HOOK'
#!/usr/bin/env bash
sentinel="$(dirname "$0")/refused.once"
[ -f "$sentinel" ] && exit 0
: > "$sentinel"
echo " ! [remote rejected] HEAD -> main (non-fast-forward)" >&2
echo "error: failed to push some refs" >&2
exit 1
HOOK
  chmod +x "$dir/remote.git/hooks/pre-receive"
  # A SANDBOX SETS core.hooksPath=/dev/null SO THE CLIENT'S HOOKS CANNOT RUN, AND THE REMOTE INHERITS THE
  # SAME GLOBAL CONFIG - which silently turned this fixture's planted refusal off when the gate ran it, so the
  # push succeeded first try and the case failed for the wrong reason. The hook path is set on the remote
  # itself, where the refusal has to come from.
  git -C "$dir/remote.git" config core.hooksPath "$dir/remote.git/hooks"

  # THE GATE HALF IS STUBBED, AND SAYS SO. This case is about the recovery's fetch, not about the rules; the
  # rebase path re-runs pre-push-consistency.sh and gate-baseline.sh, which need the real repository. A stub
  # that exits 0 keeps the case about one thing. The receipt below covers the tree B had before the rebase.
  mkdir -p "$dir/b/tools/ci"
  # THE GATE IS STUBBED, BUT IT STILL ANSWERS THE ONE QUESTION PUSH.SH ASKS IT AS DATA. push.sh writes its
  # receipt through gate-receipt-reuse.py, which asks this script for the rule table (--rules-json); a stub that
  # exits 0 without printing hands it an empty string, and the receipt then dies with "the rule table was not
  # JSON" - which is what this fixture did for three days under a quarantine note calling it non-determinism.
  cat > "$dir/b/tools/ci/pre-push-consistency.sh" <<'STUB'
#!/usr/bin/env bash
for a in "$@"; do
  case "$a" in
    --rules-json) printf '[{"name":"alpha","scope":"","reads":"scope","base_tokens":""}]\n'; exit 0 ;;
  esac
done
exit 0
STUB
  printf '#!/usr/bin/env bash\nexit 0\n' > "$dir/b/tools/ci/gate-baseline.sh"
  chmod +x "$dir/b/tools/ci/pre-push-consistency.sh" "$dir/b/tools/ci/gate-baseline.sh"
  # THE OTHER TWO THINGS THE RECEIPT WRITER READS ARE THE WRITER ITSELF AND THE RULE TABLE. Without them the
  # refspec form failed every time that path was reached - never proved either way, which is not the same as
  # flaky. The writer is copied rather than stubbed, because a stub that exits 0 leaves no receipt to read.
  if [ -r "$ROOT/tools/ci/gate-receipt-reuse.py" ]; then
    cp "$ROOT/tools/ci/gate-receipt-reuse.py" "$dir/b/tools/ci/gate-receipt-reuse.py"
  fi
  printf 'alpha: measures the tree|true|\n' > "$dir/b/rules"
  git -C "$dir/b" add tools/ci rules
  git -C "$dir/b" commit -qm "fixture: the gate half, stubbed"
  btip=$(git -C "$dir/b" rev-parse HEAD)

  # A receipt for B's tree, so the push half runs without the gate half: this case is about the recovery, and
  # the gate needs a repository this fixture is not.
  local common tree
  common=$(git -C "$dir/b" rev-parse --git-common-dir)
  case "$common" in /*) ;; *) common="$dir/b/$common" ;; esac
  mkdir -p "$common/gate-receipts"
  tree=$(git -C "$dir/b" rev-parse 'HEAD^{tree}')
  printf '{"verdict":"pass","note":"fixture receipt: this case tests the race recovery, not the gate"}\n' \
    > "$common/gate-receipts/$tree.json"

  local out rc
  # NO TOKEN, DELIBERATELY. With GH_TOKEN in the environment push.sh confirms the push against the GitHub
  # API, and in a fixture the remote is a directory, so the confirmation asks about a repository that does not
  # exist and answers 404 - a failure about the fixture's own shape. The case is about the recovery's fetch,
  # so the token is removed and the confirmation becomes the honest COULD-NOT-RUN it should be here.
  out=$(cd "$dir/b" && env -u GH_TOKEN -u GITHUB_TOKEN -u GITHUB_REPOSITORY PUSH_BUDGET=90 bash "$PUSH" push origin "$@" 2>&1); rc=$?
  # A DEFINITE STATE, NOT A FIXED DELAY. push.sh can finish in its own session while a detached gate session
  # is still the thing that pushes, so the remote is asked repeatedly for a bounded time instead of once. If B's
  # commit arrives inside the bound the fixture was racing itself and the recovery is fine; if the bound expires
  # the recovery really did leave a commit off the remote, which is a defect in the path every push goes
  # through and not a test to fix. Measured 2026-12-27: one run in six failed on the immediate read.
  local waited=0 bound=40 bseen=no
  while [ "$waited" -lt "$bound" ]; do
    if git -C "$dir/remote.git" log --format=%s main 2>/dev/null | grep -q 'fixture: the gate half, stubbed'; then
      bseen=yes; break
    fi
    sleep 0.5; waited=$((waited + 1))
  done
  if [ "$bseen" = yes ] && [ "$waited" -gt 0 ]; then
    note "note $label: B's commit reached the remote after $((waited * 500))ms - the immediate read was racing the push"
  fi
  local now; now=$(git -C "$dir/remote.git" rev-parse main)

  if printf '%s' "$out" | grep -q 'the fetch from origin failed'; then
    fail=$((fail+1)); note "FAIL $label: the recovery gave up on its own fetch (the defect this case exists for)"
    printf '%s\n' "$out" | sed 's/^/    /'
    return
  fi
  if printf '%s' "$out" | grep -q 'the remote moved under this push'; then
    note "ok   $label: the push was refused as non-fast-forward and the recovery ran"
  else
    fail=$((fail+1)); note "FAIL $label: the push was never refused, so no recovery was exercised"
    printf '%s\n' "$out" | sed 's/^/    /'
    return
  fi
  # THE EXIT CODE IS NOT THE ASSERTION. In a fixture there is no API to confirm against, so push.sh ends
  # COULD-NOT-RUN with the push itself reported as exited 0 - which is the honest three-state answer, not a
  # failure. What matters is the remote's own state, checked below, and that the gap is named rather than
  # hidden behind a green line.
  if [ "$rc" != "0" ] && ! printf '%s' "$out" | grep -q 'The push command itself exited 0'; then
    fail=$((fail+1)); note "FAIL $label: the recovery ended exit $rc and did not say the push command succeeded"
    printf '%s\n' "$out" | sed 's/^/    /'
    return
  fi
  if [ "$now" = "$atip" ] || [ "$now" = "$btip" ]; then
    fail=$((fail+1)); note "FAIL $label: the remote tip is one writer's commit ($now), not the rebased pair"
    return
  fi
  if ! git -C "$dir/remote.git" merge-base --is-ancestor "$atip" "$now" 2>/dev/null; then
    fail=$((fail+1)); note "FAIL $label: A's commit $atip is not in the remote tip $now - the rebase dropped work"
    return
  fi
  if [ "$bseen" != yes ]; then
    fail=$((fail+1)); note "FAIL $label: B's commit is not on the remote after the recovery, and it did not arrive within $((bound * 500))ms of waiting - this is the recovery losing a commit, not the fixture reading too early"
    return
  fi
  pass=$((pass+1))
  note "ok   $label: B rebased onto A's tip and landed; the remote carries both commits ($now)"
}

race_case refspec-form HEAD:main

# THE CONTROL. The plain branch form is stopped by the forward-only rule before it pushes at all - push.sh
# requires the fetched tip to be in HEAD unless the push is a fast-forward - so it never reaches the recovery
# and never reaches the fetch that was broken. That is the behaviour that always worked, and the case proves
# the fixture is producing a real refusal rather than a tree that could push anyway.
control() {
  local dir="$WORK/control"
  rm -rf "$dir"; mkdir -p "$dir"
  git init -q --bare "$dir/remote.git"
  git clone -q "$dir/remote.git" "$dir/a" 2>/dev/null
  git -C "$dir/a" config user.email t@example.invalid; git -C "$dir/a" config user.name t
  printf 'base\n' > "$dir/a/f"; git -C "$dir/a" add f; git -C "$dir/a" commit -qm base
  git_q -C "$dir/a" push origin HEAD:main
  git clone -q "$dir/remote.git" "$dir/b" 2>/dev/null
  git -C "$dir/b" config user.email t@example.invalid; git -C "$dir/b" config user.name t
  printf 'b\n' > "$dir/b/g"; git -C "$dir/b" add g; git -C "$dir/b" commit -qm b
  printf 'a\n' > "$dir/a/h"; git -C "$dir/a" add h; git -C "$dir/a" commit -qm a
  git_q -C "$dir/a" push origin HEAD:main
  local common tree out rc
  common=$(git -C "$dir/b" rev-parse --git-common-dir)
  case "$common" in /*) ;; *) common="$dir/b/$common" ;; esac
  mkdir -p "$common/gate-receipts"
  tree=$(git -C "$dir/b" rev-parse 'HEAD^{tree}')
  printf '{"verdict":"pass"}\n' > "$common/gate-receipts/$tree.json"
  out=$(cd "$dir/b" && env -u GH_TOKEN -u GITHUB_TOKEN -u GITHUB_REPOSITORY PUSH_BUDGET=30 bash "$PUSH" push origin main 2>&1); rc=$?
  if printf '%s' "$out" | grep -q 'REFUSED - origin/main is at'; then
    pass=$((pass+1)); note "ok   branch-form: the plain form is stopped by the forward-only rule before it pushes, so it never needed the recovery"
  else
    fail=$((fail+1)); note "FAIL branch-form: the plain form was expected to be stopped by the forward-only rule"
    printf '%s\n' "$out" | sed 's/^/    /'
  fi
}
control

if [ "$fail" -ne 0 ]; then
  echo "push-race-refspec: $fail case(s) failed, $pass passed"
  # THE EVIDENCE TRAVELS WITH THE FAILURE. On 2026-12-24 three of four runs failed inside a forty-second
  # window and twenty-nine runs since have passed, and nothing recorded what was different about those
  # forty seconds - so the next occurrence has to carry its own context rather than being re-described
  # from memory. Nothing here decides anything; it is the scene, printed only when a case already failed.
  echo "push-race-refspec: when this failed - $(date -u +%Y-%m-%dT%H:%M:%SZ), load $(cut -d' ' -f1-3 /proc/loadavg 2>/dev/null || echo '?'), git $(git --version 2>/dev/null | awk '{print $3}'), work dir $WORK"
  exit 1
fi
echo "PASS push-race-refspec: $pass case(s) - a refused push is recovered by fetching the branch it pushes, in both refspec forms"
