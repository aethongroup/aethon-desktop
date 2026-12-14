#!/usr/bin/env bash
# generator-current.sh - did this push leave a generated tree behind?
#
# Three trees went red tonight for one reason: a generator writes into the tree it ships from, CI runs it, and
# the result is committed by hand in a later step somebody forgets. CORTEX's site deploy refused at 1e91087
# with "the build wrote files this commit does not carry, so the deploy would publish bytes no commit
# describes"; the same shape hit cortex/site-src for the i18n files and lucid-web for the stamp. The refusal was
# right every time and always arrived after the commit existed and a deploy was already failing.
#
# This runs the generator and refuses when the directory it writes is not what the tree now holds. A generator
# with its own --check is called with it and does not need this; this is for the ones that only write.
#
# The comparison is a hash of the directory's files, not `git status`: a lane's own uncommitted work in the same
# tree would make a status-based check either pass over a real drift or fail on something the generator did not
# touch. Contents are the fact.
#
# usage: generator-current.sh <directory the generator writes> -- <command...>
#   0 the directory already holds what the generator produces
#   1 the generator changed it, and the paths are named with the command that fixes it
#   3 the generator could not run, so nothing was measured
set -uo pipefail
tree=${1:-}
[ -n "$tree" ] && shift
[ "${1:-}" = "--" ] && shift
if [ -z "$tree" ] || [ "$#" -eq 0 ]; then
  echo "usage: generator-current.sh <directory the generator writes> -- <command...>"
  exit 3
fi

hash_tree() {
  if [ ! -d "$tree" ]; then printf 'absent\n'; return 0; fi
  ( cd "$tree" && find . -type f -print0 2>/dev/null | sort -z | xargs -0 -r sha256sum 2>/dev/null ) | sha256sum | cut -d' ' -f1
}
list_tree() {
  if [ ! -d "$tree" ]; then return 0; fi
  ( cd "$tree" && find . -type f -print0 2>/dev/null | sort -z | xargs -0 -r sha256sum 2>/dev/null ) | sort
}

before_hash=$(hash_tree)
before_list=$(list_tree)

out=$("$@" 2>&1); rc=$?
if [ "$rc" -ne 0 ]; then
  echo "COULD-NOT-RUN: the generator for $tree exited $rc, so whether the tree matches it was not measured:"
  printf '%s\n' "$out" | tail -15 | sed 's/^/    /'
  exit 3
fi

after_hash=$(hash_tree)
if [ "$before_hash" != "$after_hash" ]; then
  echo "FAIL: $tree is not what its generator produces. Running '$*' changed it:"
  diff <(printf '%s\n' "$before_list") <(list_tree) \
    | grep -E '^[<>]' | sed 's/^[<>] /    /' | head -20
  echo "  the command above is the one that writes these files; commit its output and push again."
  exit 1
fi
echo "PASS: $tree already carries what its generator produces"
