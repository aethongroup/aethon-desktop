#!/usr/bin/env bash
# install-pre-push-hook.sh - one command, once per clone, so the consistency gates run before the push
# instead of after it.
#
# Why a hook: tools/ci/pre-push-consistency.sh only helps a lane that remembers to run it. A hook runs it
# at the moment the lane is actually about to send the change, which is the only moment the answer
# changes what happens.
#
#   bash tools/ci/install-pre-push-hook.sh            # install (or refresh) the hook in this clone
#   bash tools/ci/install-pre-push-hook.sh --uninstall
#   bash tools/ci/install-pre-push-hook.sh --status
#
# It also installs a pre-commit hook that re-stamps a web tree whose bytes moved, in the commit that moved
# them. A fill that leaves the stamp behind is a tree that cannot name its own build: it happened twice on
# 2026-12-13 and cost two hand re-stamps and a red deploy. A gate catches that after the fact; a hook that
# writes the stamp into the same commit makes it not happen. The hook stages only the files it wrote.
#
# It will not overwrite a pre-push or pre-commit hook it did not write. Two hooks in one file is how a check
# silently stops running, so it refuses and says what is in the way.
#
# Skipping it once is `git push --no-verify`. That is allowed and it is visible: the check then runs
# nowhere, and the fleet finds out instead. Say so when you skip.
set -uo pipefail
MARK='# installed by tools/ci/install-pre-push-hook.sh'
CHECK="tools/ci/pre-push-consistency.sh"
RESTAMP="tools/release/restamp-stale-trees.mjs"

# --- self-test: one case per refusal added with the pre-commit hook --------------------------
#
# The two refusals this file gained when it started installing a pre-commit hook are exercised here, plus the
# one that matters most: a clone where git runs no hooks at all must refuse rather than report success over a
# hook that can never fire. Run: bash tools/ci/install-pre-push-hook.sh --self-test
if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so no case was exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  HERE=$(cd "$(dirname "$0")" && pwd)
  bad=0; n=0
  case_run() { # <name> <want-rc> <want-text> <env-assignments...> -- <command...>
    local name=$1 want_rc=$2 want_text=$3; shift 3
    local envs=() cmd=() seen=0
    for a in "$@"; do
      if [ "$a" = "--" ]; then seen=1; continue; fi
      if [ "$seen" = 0 ]; then envs+=("$a"); else cmd+=("$a"); fi
    done
    local out rc
    out=$(env "${envs[@]}" "${cmd[@]}" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" = "$want_rc" ] && printf '%s' "$out" | grep -qF "$want_text"; then
      echo "PASS self-test: $name -> exit $rc, and it said: $want_text"
    else
      bad=$((bad+1))
      echo "SELF-TEST FAIL: $name -> exit $rc (wanted $want_rc), text wanted [$want_text]"
      printf '%s\n' "$out" | sed 's/^/    /' | head -6
    fi
  }
  mkclone() { # <dir> - a clone-shaped repo with the two files the installer runs
    mkdir -p "$1/tools/ci" "$1/tools/release"
    cp "$HERE/install-pre-push-hook.sh" "$HERE/pre-push-consistency.sh" "$1/tools/ci/" 2>/dev/null
    : > "$1/tools/release/restamp-stale-trees.mjs"
    git -C "$1" init -q
  }

  # 1. A hook this did not write: two hooks in one file is how a check quietly stops running, so it refuses
  #    and names the file instead of overwriting it.
  mkclone "$st/foreign"
  mkdir -p "$st/foreign/.git/hooks"
  printf '#!/bin/sh\n# somebody else\n' > "$st/foreign/.git/hooks/pre-commit"
  # The ambient environment may itself carry a core.hooksPath override (these sandboxes run git with
  # core.hooksPath=/dev/null on every call), so each case clears it and states the one it means. A case that
  # inherits the ambient value tests the ambient value.
  case_run "a foreign pre-commit hook is in the way" 1 "already exists and this did not write it" \
    -u GIT_CONFIG_PARAMETERS -- bash -c "cd '$st/foreign' && bash tools/ci/install-pre-push-hook.sh"

  # 2. No restamp tool in the clone: the pre-commit hook would have nothing to run, so it stops before
  #    installing a hook that cannot work.
  mkclone "$st/nore"
  rm -f "$st/nore/tools/release/restamp-stale-trees.mjs"
  case_run "the restamp tool is missing from the clone" 1 "so the pre-commit hook would have nothing to run" \
    -u GIT_CONFIG_PARAMETERS -- bash -c "cd '$st/nore' && bash tools/ci/install-pre-push-hook.sh"

  # 3. Git here runs no hooks: installing into .git/hooks would look like success and fire never.
  mkclone "$st/nohooks"
  case_run "git runs no hooks in this clone" 1 "which is not a directory, so git runs no hooks here" \
    -u GIT_CONFIG_PARAMETERS GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null \
    -- bash -c "cd '$st/nohooks' && bash tools/ci/install-pre-push-hook.sh"

  # 4. The positive case: a clone with everything in place installs both hooks and says so.
  mkclone "$st/good"
  case_run "a clone that can run hooks installs both" 0 "re-stamps a stale web tree into the commit that moved it" \
    -u GIT_CONFIG_PARAMETERS -- bash -c "cd '$st/good' && bash tools/ci/install-pre-push-hook.sh"
  n=$((n+1))
  if [ -x "$st/good/.git/hooks/pre-commit" ] && [ -x "$st/good/.git/hooks/pre-push" ]; then
    echo "PASS self-test: both hook files exist and are executable"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL: the run said it installed both hooks and one of them is not there"
  fi

  echo "SELF-TEST $([ "$bad" = 0 ] && echo PASS || echo FAIL): $((n-bad)) of $n case(s) held"
  [ "$bad" = 0 ] || exit 1
  exit 0
fi


ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "FAIL: this is not a git clone, so there is nowhere to install a hook"; exit 1; }
# core.hooksPath wins over .git/hooks, and a clone that sets it to a non-directory is a clone where git
# runs no hooks at all - which is exactly the state that looks like "the hook is installed and nothing ever
# fails". So it is read rather than assumed, and an unusable value is refused by name.
HP=$(git config --get core.hooksPath 2>/dev/null || true)
if [ -n "$HP" ]; then
  case "$HP" in /*) HOOKS=$HP ;; *) HOOKS="$ROOT/$HP" ;; esac
  if [ ! -d "$HOOKS" ]; then
    echo "FAIL: this clone sets core.hooksPath=$HP, which is not a directory, so git runs no hooks here and a hook installed into .git/hooks would never fire. Run \`git config --unset core.hooksPath\` (or point it at a real directory) and run this again. Until then, push with bash tools/ci/push.sh, which runs the same gate itself."
    exit 1
  fi
  WHERE="core.hooksPath"
else
  HOOKS=$(git rev-parse --git-path hooks 2>/dev/null) || { echo "FAIL: git could not name this clone's hooks directory"; exit 1; }
  case "$HOOKS" in /*) ;; *) HOOKS="$ROOT/$HOOKS" ;; esac
  WHERE=".git/hooks"
fi
HOOK="$HOOKS/pre-push"
HOOKC="$HOOKS/pre-commit"

[ -f "$ROOT/$CHECK" ] || { echo "FAIL: $CHECK is not in this clone, so a hook would have nothing to run"; exit 1; }

case "${1:-}" in
  --uninstall)
    for h in "$HOOK" "$HOOKC"; do
      if [ -f "$h" ] && grep -q "$MARK" "$h"; then rm -f "$h"; echo "removed $h"; else echo "nothing to remove: $h is not a hook this installed"; fi
    done
    exit 0 ;;
  --status)
    rc=0
    if [ -f "$HOOK" ] && grep -q "$MARK" "$HOOK"; then echo "installed: $HOOK ($WHERE) runs $CHECK before every push from this clone"; else echo "not installed: a push from this clone runs no consistency check"; rc=1; fi
    if [ -f "$HOOKC" ] && grep -q "$MARK" "$HOOKC"; then echo "installed: $HOOKC ($WHERE) re-stamps a stale web tree into the commit that moved it"; else echo "not installed: a commit from this clone does not re-stamp a moved tree, so a pack fill can leave the stamp behind"; rc=1; fi
    exit $rc ;;
  "") ;;
  *) echo "unknown argument: $1"; exit 2 ;;
esac

for h in "$HOOK" "$HOOKC"; do
  if [ -e "$h" ] && ! grep -q "$MARK" "$h"; then
    echo "FAIL: $h already exists and this did not write it. Not touching it - two hooks in one file is how a check quietly stops running. Move it aside, then run this again."
    exit 1
  fi
done

mkdir -p "$HOOKS" || { echo "FAIL: cannot create $HOOKS"; exit 1; }
cat > "$HOOK" <<HOOKBODY
#!/usr/bin/env bash
$MARK
# The gates' own rules, the cheap ones, before anything leaves this clone. The repo root is resolved at
# push time rather than written here, so moving or copying the clone does not break the hook.
root=\$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "\$root" || exit 0
exec bash $CHECK
HOOKBODY
chmod +x "$HOOK" || { echo "FAIL: cannot make $HOOK executable, so it would never run"; exit 1; }

[ -f "$ROOT/$RESTAMP" ] || { echo "FAIL: $RESTAMP is not in this clone, so the pre-commit hook would have nothing to run"; exit 1; }
cat > "$HOOKC" <<HOOKCBODY
#!/usr/bin/env bash
$MARK
# The stamp goes in the same commit as the bytes that moved it. restamp-stale-trees.mjs derives each
# stamped tree's id from its own bytes, re-stamps through the product's own writeManifest when they differ,
# and prints the paths it wrote; only those are staged, so a restamp cannot sweep in unrelated work.
# Exit 1 stops the commit with the tool's own reason rather than committing a tree that cannot name itself.
root=\$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "\$root" || exit 0
paths=\$(node $RESTAMP 2>/tmp/restamp.err)
rc=\$?
cat /tmp/restamp.err >&2
[ \$rc -eq 0 ] || exit \$rc
[ -n "\$paths" ] || exit 0
echo "\$paths" | while read -r line; do
  case "\$line" in RESTAMPED\ *) git add -- "\${line#RESTAMPED }" ;; esac
done
echo "pre-commit: re-stamped a moved web tree and staged it with the change that moved it"
HOOKCBODY
chmod +x "$HOOKC" || { echo "FAIL: cannot make $HOOKC executable, so it would never run"; exit 1; }
echo "installed: $HOOKC ($WHERE) re-stamps a stale web tree into the commit that moved it"
echo "installed: $HOOK ($WHERE) runs $CHECK before every push from this clone"
echo "it exits 1 and stops the push when a rule fails, printing the gate's own reason; exit 3 means a tool was missing, not a defect"
echo "to skip once: git push --no-verify - and say so, because a skipped check is a check nobody made"
