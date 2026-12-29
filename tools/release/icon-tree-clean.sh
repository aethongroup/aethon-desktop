#!/usr/bin/env bash
# Did the build change the icons this commit carries?
#
# WHY. Five Android builds generate their icons into a TRACKED res directory at build time: nur and orion write
# the launcher set the icon gate compares, and eon, ident and lucid write the opening mark. So the committed file
# is a build output that the build overwrites, and that costs two things:
#   - the package cannot be rebuilt from its commit. Check out the tag and build, and you get a different icon
#     unless you run a generator that needs ImageMagick, rsvg and the site's artwork.
#   - the icon gate compares the APK against whatever the working tree holds at that moment, which for those two
#     products is the generator's output rather than a committed fact. A gate that cannot fail for the reason it
#     exists is not a gate there.
#
# So after the generator runs, the tree must be unchanged. If it is not, the sentence names the files and says
# what to do - the gofmt pattern: the committed set is always what the generator produces, and a build that
# would ship something else stops here instead of shipping it.
#
# EXIT: 0 the generator changed nothing under the directory; 1 it changed something (named); 3 the check could
# not look (no git, not a repository, no directory), which is never reported as a pass.
#
# usage: icon-tree-clean.sh <dir> [<dir> ...]
#        icon-tree-clean.sh --self-test
set -uo pipefail

check() {
  local dir="$1"
  [ -n "$dir" ] || { echo "COULD-NOT-RUN: no directory was given, so whether the generator changed the tree is not known"; return 3; }
  [ -d "$dir" ] || { echo "COULD-NOT-RUN: $dir is not in this checkout, so whether the generator changed the tree is not known"; return 3; }
  command -v git >/dev/null || { echo "COULD-NOT-RUN: git is not installed, so whether the generator changed the tree is not known"; return 3; }
  if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    echo "COULD-NOT-RUN: this is not a git work tree, so whether the generator changed the tree is not known"; return 3
  fi
  local changed
  changed=$(git status --porcelain -- "$dir" 2>/dev/null)
  if [ -n "$changed" ]; then
    echo "FAIL: the generator produced a different icon from the committed one:"
    printf '%s\n' "$changed"
    echo "Commit the regenerated icons, or the package cannot be rebuilt from this commit."
    return 1
  fi
  echo "PASS: the generator produced exactly the icons this commit carries ($dir)"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  cd "$tmp" || exit 3
  git init -q . && git config user.email t@t && git config user.name t
  mkdir -p res/mipmap-mdpi && printf 'committed icon\n' > res/mipmap-mdpi/ic_launcher.png
  git add res && git commit -qm base
  fails=0
  ok() { if [ "$1" = "$2" ]; then echo "PASS self-test: $3"; else echo "SELF-TEST FAIL: $3 (wanted $2, got $1)"; fails=$((fails+1)); fi; }
  check res >/dev/null; ok "$?" 0 "a tree the generator did not touch passes"
  printf 'regenerated icon\n' > res/mipmap-mdpi/ic_launcher.png
  out=$(check res); rc=$?
  ok "$rc" 1 "a generator that changed a committed icon fails"
  printf '%s' "$out" | grep -q 'ic_launcher.png' && echo "PASS self-test: the refusal names the file it saw" || { echo "SELF-TEST FAIL: the refusal did not name the file"; fails=$((fails+1)); }
  git checkout -q -- res
  check res >/dev/null; ok "$?" 0 "restoring the committed bytes passes again"
  check res/does-not-exist >/dev/null; ok "$?" 3 "a directory that is not there is could-not-run, never a pass"
  ( cd / && check "$tmp/res" >/dev/null ); ok "$?" 3 "outside a work tree the check refuses rather than passing"
  [ "$fails" = 0 ] && { echo "self-test: every case behaved"; exit 0; }
  echo "self-test: $fails case(s) failed"; exit 1
fi

worst=0
for d in "$@"; do
  check "$d"; rc=$?
  [ "$rc" = 1 ] && worst=1
  [ "$rc" = 3 ] && [ "$worst" = 0 ] && worst=3
done
exit "$worst"
