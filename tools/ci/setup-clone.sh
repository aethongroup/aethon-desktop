#!/usr/bin/env bash
# setup-clone.sh - the one command a new clone runs before it changes anything.
#
# Why a script and not a line in a document. The hooks that catch a tree which cannot name its own build are
# installed per clone, and a lane that never installs them falls back to the push-time gate: the same
# checks, but after the push instead of before it, and a red on main that somebody else has to read. A step
# a person has to remember from a document is a step half the clones skip. So the step lives here, and the
# README points at this file as the first thing to run.
#
# What it does: installs the pre-commit hook (re-stamp a web tree in the commit that moved its bytes) and
# the pre-push hook (the cheap consistency gates), then says what it found. It writes nothing outside this
# clone's hooks directory.
#
#   bash tools/ci/setup-clone.sh            install, then report
#   bash tools/ci/setup-clone.sh --check    report only, change nothing
#
# Exit 0 the hooks are in place; 3 they could not be installed here and why (a sandbox that runs git with
# hooks disabled is the common case, and it is not a defect in the clone); 1 something is missing that a
# lane needs before it starts.
set -uo pipefail

# --- self-test: one case per refusal, each one required to fail ------------------------------
#
# A refusal nobody has seen fire may not work, so every branch below is exercised here and the case fails
# if the refusal stops firing or stops saying why. Run: bash tools/ci/setup-clone.sh --self-test
if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so no case was exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  HERE=$(cd "$(dirname "$0")" && pwd)
  bad=0; n=0
  case_run() { # <name> <want-rc> <want-text> <command...>
    local name=$1 want_rc=$2 want_text=$3; shift 3
    local out rc
    out=$("$@" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" = "$want_rc" ] && printf '%s' "$out" | grep -qF "$want_text"; then
      echo "PASS self-test: $name -> exit $rc, and it said: $want_text"
    else
      bad=$((bad+1))
      echo "SELF-TEST FAIL: $name -> exit $rc (wanted $want_rc), text wanted [$want_text]"
      printf '%s\n' "$out" | sed 's/^/    /' | head -6
    fi
  }

  # 1. Not a git clone: nothing to set up, and saying so is the point. Ceiling directories stop git from
  #    walking up into whatever repository this clone happens to sit inside.
  mkdir -p "$st/notaclone"
  case_run "not a git clone" 1 "not a git clone" \
    env GIT_CEILING_DIRECTORIES="$st" bash -c "cd '$st/notaclone' && bash '$HERE/setup-clone.sh'"

  # 2. A program the gates call is missing: named, and the run stops before claiming anything is set up.
  # The case has to run inside a clone, or the first thing the script says is "not a git clone" and the
  # missing-program branch is never reached. Both of the two cases below were red for that reason: they
  # ran from whatever directory the self-test was started in, and this file is not a repository.
  mkdir -p "$st/bin"
  for t in bash git node; do ln -sf "$(command -v "$t")" "$st/bin/$t"; done
  mkdir -p "$st/clone" && git -C "$st/clone" init -q
  case_run "a gate program is missing" 1 "install what is missing above" \
    env PATH="$st/bin" GIT_CEILING_DIRECTORIES="$st" bash -c "cd '$st/clone' && bash '$HERE/setup-clone.sh'"

  # 3. Git here runs no hooks, so the hooks cannot be installed: exit 3 with the commands to run by hand,
  #    which is a state of the clone and not a defect in it. core.hooksPath is the exact condition the
  #    installer refuses on, so it is set here rather than described.
  mkdir -p "$st/repo/tools/ci" "$st/repo/tools/release"
  cp "$HERE/setup-clone.sh" "$HERE/install-pre-push-hook.sh" "$st/repo/tools/ci/"
  : > "$st/repo/tools/release/restamp-stale-trees.mjs"
  git -C "$st/repo" init -q
  case_run "git runs no hooks in this clone" 3 "the hooks could not be installed in this clone" \
    env GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null \
        bash -c "cd '$st/repo' && bash tools/ci/setup-clone.sh"

  echo "SELF-TEST $([ "$bad" = 0 ] && echo PASS || echo FAIL): $((n-bad)) of $n case(s) held"
  [ "$bad" = 0 ] || exit 1
  exit 0
fi

CHECK_ONLY=0
[ "${1:-}" = "--check" ] && CHECK_ONLY=1
ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "FAIL: this is not a git clone, so there is nothing to set up"; exit 1; }
cd "$ROOT" || { echo "FAIL: cannot enter $ROOT"; exit 1; }

missing=0
for t in git node python3 bash; do
  if command -v "$t" >/dev/null 2>&1; then
    printf 'ok    %-8s %s\n' "$t" "$(command -v "$t")"
  else
    printf 'MISSING %-6s the gates call it\n' "$t"
    missing=1
  fi
done
[ "$missing" = 0 ] || { echo "FAIL: install what is missing above, then run this again"; exit 1; }

echo "node $(node --version), python $(python3 --version 2>&1 | awk '{print $2}')"

if [ "$CHECK_ONLY" = 1 ]; then
  bash tools/ci/install-pre-push-hook.sh --status
  exit $?
fi

if bash tools/ci/install-pre-push-hook.sh; then
  echo
  echo "setup: done. Every commit from this clone re-stamps a moved web tree; every push runs the cheap gates."
  exit 0
fi

# The installer refuses, with its own reason, when git here runs no hooks at all. That is worth saying
# plainly rather than as a failure of the clone: the work is still safe, the check just happens later.
cat <<'NOTE'

setup: the hooks could not be installed in this clone, and the reason is printed above.
  The checks still exist - they run in CI on the push - but nothing runs before it here.
  Run them by hand before you push:
    bash tools/ci/pre-push-consistency.sh        the same gates the pre-push hook would run
    node tools/release/restamp-stale-trees.mjs   re-stamp a web tree whose bytes moved
NOTE
exit 3
