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
# --mask-key <file>:<json key> compares that file with the line carrying the key removed. One field cannot be
# carried by a commit at all: a commit cannot name itself, so cortex's version.json.source_commit is written by
# the build and is always the parent commit's sha in a tree that is about to be committed. Every other field of
# that file is compared, because they are the build's answer about the source and a stale one is a real drift -
# the site deploy makes exactly this distinction (`git diff` excluding version.json, then a field-by-field
# comparison of version.json with source_commit dropped) and a pre-push rule that disagreed with it would either
# block a correct push or pass a stale stamp.
#
# usage: generator-current.sh <directory the generator writes> [--mask-key <file>:<key>]... -- <command...>
#   0 the directory already holds what the generator produces
#   1 the generator changed it, and the paths are named with the command that fixes it
#   3 the generator could not run, so nothing was measured
set -uo pipefail
tree=${1:-}
[ -n "$tree" ] && shift
mask_specs=()
while [ "$#" -gt 0 ]; do
  case "$1" in
    --mask-key) mask_specs+=("${2:-}"); shift 2 ;;
    --) shift; break ;;
    *) break ;;
  esac
done
if [ -z "$tree" ] || [ "$#" -eq 0 ]; then
  echo "usage: generator-current.sh <directory the generator writes> [--mask-key <file>:<key>]... -- <command...>"
  exit 3
fi

# The digest of one file, with a masked key's line dropped when the caller asked for it. Runs with the tree as
# its working directory, so the relative path is the whole name.
file_digest() {
  local rel=$1 spec
  for spec in ${mask_specs[@]+"${mask_specs[@]}"}; do
    [ -n "$spec" ] || continue
    if [ "${spec%%:*}" = "$rel" ]; then
      grep -v "\"${spec#*:}\"" "$rel" 2>/dev/null | sha256sum | cut -d' ' -f1
      return 0
    fi
  done
  sha256sum "$rel" 2>/dev/null | cut -d' ' -f1
}

list_tree() {
  if [ ! -d "$tree" ]; then return 0; fi
  ( cd "$tree" || exit 0
    find . -type f -print0 2>/dev/null | sort -z | while IFS= read -r -d '' f; do
      rel=${f#./}
      printf '%s  %s\n' "$(file_digest "$rel")" "$rel"
    done ) | sort -k2
}

before_hash=$(list_tree | sha256sum | cut -d' ' -f1)
before_list=$(list_tree)

out=$("$@" 2>&1); rc=$?
if [ "$rc" -ne 0 ]; then
  echo "COULD-NOT-RUN: the generator for $tree exited $rc, so whether the tree matches it was not measured:"
  printf '%s\n' "$out" | tail -15 | sed 's/^/    /'
  exit 3
fi

after_list=$(list_tree)
after_hash=$(printf '%s\n' "$after_list" | sha256sum | cut -d' ' -f1)
if [ "$before_hash" != "$after_hash" ]; then
  echo "FAIL: $tree is not what its generator produces. Running '$*' changed it:"
  diff <(printf '%s\n' "$before_list") <(printf '%s\n' "$after_list") \
    | grep -E '^[<>]' | sed -E 's/^[<>] [0-9a-f]+  /    /' | head -20
  echo "  the command above is the one that writes these files; commit its output and push again."
  exit 1
fi
echo "PASS: $tree already carries what its generator produces"
