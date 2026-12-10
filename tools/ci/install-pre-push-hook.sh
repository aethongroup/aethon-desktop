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
# It will not overwrite a pre-push hook it did not write. Two hooks in one file is how a check silently
# stops running, so it refuses and says what is in the way.
#
# Skipping it once is `git push --no-verify`. That is allowed and it is visible: the check then runs
# nowhere, and the fleet finds out instead. Say so when you skip.
set -uo pipefail
MARK='# installed by tools/ci/install-pre-push-hook.sh'
CHECK="tools/ci/pre-push-consistency.sh"

ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "FAIL: this is not a git clone, so there is nowhere to install a hook"; exit 1; }
# core.hooksPath wins over .git/hooks, and a clone that sets it to a non-directory is a clone where git
# runs no hooks at all - which is exactly the state that looks like "the hook is installed and nothing ever
# fails". So it is read rather than assumed, and an unusable value is refused by name.
HP=$(git config --get core.hooksPath 2>/dev/null || true)
if [ -n "$HP" ]; then
  case "$HP" in /*) HOOKS=$HP ;; *) HOOKS="$ROOT/$HP" ;; esac
  if [ ! -d "$HOOKS" ]; then
    echo "FAIL: this clone sets core.hooksPath=$HP, which is not a directory, so git runs no hooks here and a hook installed into .git/hooks would never fire. Run \`git config --unset core.hooksPath\` (or point it at a real directory) and run this again. Until then, run bash $CHECK yourself before pushing."
    exit 1
  fi
  WHERE="core.hooksPath"
else
  HOOKS=$(git rev-parse --git-path hooks 2>/dev/null) || { echo "FAIL: git could not name this clone's hooks directory"; exit 1; }
  case "$HOOKS" in /*) ;; *) HOOKS="$ROOT/$HOOKS" ;; esac
  WHERE=".git/hooks"
fi
HOOK="$HOOKS/pre-push"

[ -f "$ROOT/$CHECK" ] || { echo "FAIL: $CHECK is not in this clone, so a hook would have nothing to run"; exit 1; }

case "${1:-}" in
  --uninstall)
    if [ -f "$HOOK" ] && grep -q "$MARK" "$HOOK"; then rm -f "$HOOK"; echo "removed $HOOK"; else echo "nothing to remove: $HOOK is not a hook this installed"; fi
    exit 0 ;;
  --status)
    if [ -f "$HOOK" ] && grep -q "$MARK" "$HOOK"; then echo "installed: $HOOK ($WHERE) runs $CHECK before every push from this clone"; exit 0; fi
    echo "not installed: a push from this clone runs no consistency check"; exit 1 ;;
  "") ;;
  *) echo "unknown argument: $1"; exit 2 ;;
esac

if [ -e "$HOOK" ] && ! grep -q "$MARK" "$HOOK"; then
  echo "FAIL: $HOOK already exists and this did not write it. Not touching it - two hooks in one file is how a check quietly stops running. Move it aside, then run this again."
  exit 1
fi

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
echo "installed: $HOOK ($WHERE) runs $CHECK before every push from this clone"
echo "it exits 1 and stops the push when a rule fails, printing the gate's own reason; exit 3 means a tool was missing, not a defect"
echo "to skip once: git push --no-verify - and say so, because a skipped check is a check nobody made"
