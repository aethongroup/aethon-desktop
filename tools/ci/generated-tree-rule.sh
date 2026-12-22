#!/usr/bin/env bash
# generated-tree-rule.sh - is this tree what its generator produces, and can it be asked at all?
#
# tools/ci/generator-current.sh answers 0 (the tree is current), 1 (it is not, paths named) and 3 (the
# generator could not run). Those three are right for the generator and wrong for a push: the rule's
# question is "is this tree what its build produces", and "I could not build it" is not an answer to it.
# pre-push-consistency.sh counts a 3 as could-not-run rather than a failure - its own self-test enforces
# that, and it is the right rule for a check that measured nothing - so a tree that moved while its
# generator could not run passed every rule that was asked.
#
# Measured 2026-12-22: on a machine without cortex/site-src/node_modules the generator dies with
# "ERR_MODULE_NOT_FOUND: Cannot find package 'esbuild'", the rule exits 3, and commit 0dde373f3 moved
# CORTEX's version from 5.162.21 to 5.162.22 without rebuilding the site. Nothing refused it.
#
# AND THE COMPARISON ITSELF, measured the same night on a fresh checkout of the restamped tree: hashing the
# directory before and after the generator counts the files the build creates that git ignores. CORTEX's
# public/i18n/*.js are generated from the tracked *.json packs and gitignored (cortex/site-src/.gitignore:10),
# so on a clean checkout the first run reported "changed it" and listed 104 i18n packs, and the second run -
# with those files now on disk - printed "already carries what its generator produces". A rule whose verdict
# depends on whether somebody built in that directory before is a rule that refuses on every clean runner and
# passes on the machine that has been building all week. So the comparison here is what a commit would carry:
# the tracked files the generator changed, plus any file it created that is not gitignored. Ignored outputs are
# named as generated rather than counted as drift.
#
#   bash tools/ci/generated-tree-rule.sh cortex/site-src/public --range origin/main..HEAD \
#     --install cortex/site-src --mask-key version.json:source_commit -- \
#     sh -c 'cd cortex/site-src && node build.mjs'
#
#   0  the tree is what its generator produces
#   1  it is not, or it changed and the generator could not run - the message says which
#   3  nothing under the tree changed in the range, so there was nothing to regenerate
#
# ONE RULE, ONE PRODUCT, FOR NOW. tools/ci/version-owes-build.json maps two products, but the only build in the
# fleet that refuses a dirty tree - and therefore the only one that needs a wrapper to tell a refusal from a
# crash - is CORTEX's, so this file names cortex/site-src/public at its call sites. The day a second product
# grows a dirty-tree guard, this file either takes the product as an argument and generalises, or it becomes two
# rules with the same name; two rules with one name is how a fleet ends up with two behaviours under one word.
# That note lives here rather than in a todo because whoever adds the second guard is editing this file.
set -uo pipefail

tree=${1:-}
[ -n "$tree" ] && shift
range=
install=
mask_note=
while [ "$#" -gt 0 ]; do
  case "$1" in
    --range) range=${2:-}; shift 2 ;;
    --install) install=${2:-}; shift 2 ;;
    --mask-key) mask_note=${2:-}; shift 2 ;;
    --) shift; break ;;
    *) break ;;
  esac
done

if [ -z "$tree" ] || [ -z "$range" ] || [ "$#" -eq 0 ]; then
  echo "COULD-NOT-RUN: usage is generated-tree-rule.sh <tree> --range <range> [--install <dir>] [--mask-key f:k]... -- <generator...>"
  exit 3
fi
[ -n "$mask_note" ] && echo "note: $mask_note is written by the generator and compared like any other tracked file; a commit cannot name its own sha, so a tree that masks it here must mask it in the deploy too"

changed=$(git diff --name-only "$range" -- "$tree" 2>/dev/null)
if [ $? -ne 0 ]; then
  echo "COULD-NOT-RUN: git could not list what changed under $tree in $range, so whether it needs regenerating was not measured"
  exit 3
fi
if [ -z "$changed" ]; then
  echo "nothing under $tree changed in $range, so there was nothing to regenerate"
  exit 3
fi
echo "$tree changed in $range: $(printf '%s\n' "$changed" | wc -l | tr -d ' ') file(s), so the generator must run"

# What the generator needs, installed rather than assumed. A rule that reports "not measured" because a
# dependency was never installed is a rule that only works on the machine that installed it by hand.
install_note=
if [ -n "$install" ]; then
  if ! ( cd "$install" && npm ci --no-audit --no-fund > /tmp/generated-tree-npm.log 2>&1 ); then
    install_note="; npm ci in $install failed, and its last line was: $(tail -1 /tmp/generated-tree-npm.log 2>/dev/null | cut -c1-200)"
  fi
fi

"$@" > /tmp/generated-tree-generator.log 2>&1
gen_rc=$?
if [ "$gen_rc" -ne 0 ]; then
  tail -3 /tmp/generated-tree-generator.log | sed 's/^/  /'
  # WHICH KIND OF NOT-RUNNING. A generator that refuses the tree on purpose - CORTEX's build refuses a dirty
  # tree, because an id stamped over uncommitted bytes names bytes no commit describes - is not a missing
  # dependency, and sending the reader to npm ci is a report about the wrong object. Measured 2026-12-22: the
  # first version of this message said "install the generator's dependencies" for a tree that was simply dirty.
  # The hint is offered only when the log carries the signature of a module that is not there; otherwise the
  # sentence quotes what the generator itself said and stops guessing.
  if grep -qiE "ERR_MODULE_NOT_FOUND|Cannot find (package|module)|command not found|No such file or directory" /tmp/generated-tree-generator.log; then
    echo "FAIL: NOT MEASURED - $tree changed in $range and its generator could not start (exit $gen_rc), so whether the tree is what its build produces was never answered. Install what it needs and run it, or do not ship the change.$install_note"
  else
    echo "FAIL: NOT MEASURED - $tree changed in $range and its generator refused to run on this tree (exit $gen_rc); its own words are the lines above. A tree its own build will not build is not a tree that passed - commit the tree the generator produces, or say why the generator should not run here."
  fi
  exit 1
fi

# What a commit would carry: tracked files the generator changed, and files it created that git does not ignore.
# An ignored output is the build's own working file and is named, not counted - otherwise every clean checkout
# refuses for files the repository has decided never to carry.
mapfile -t tracked_changed < <(git diff --name-only -- "$tree" 2>/dev/null)
mapfile -t untracked_new < <(git ls-files --others --exclude-standard -- "$tree" 2>/dev/null)
mapfile -t ignored_new < <(git ls-files --others --ignored --exclude-standard -- "$tree" 2>/dev/null)

if [ "${#ignored_new[@]}" -gt 0 ]; then
  echo "generated, gitignored and therefore not drift: ${#ignored_new[@]} file(s), for example $(printf '%s' "${ignored_new[0]}")"
fi

if [ "${#tracked_changed[@]}" -eq 0 ] && [ "${#untracked_new[@]}" -eq 0 ]; then
  echo "PASS: $tree already carries what its generator produces"
  exit 0
fi

echo "FAIL: $tree is not what its generator produces. Running '$*' changed it:"
printf '%s\n' "${tracked_changed[@]:-}" "${untracked_new[@]:-}" | sed '/^$/d' | head -20 | sed 's/^/  /'
echo "  the command above is the one that writes these files; commit its output and push again."
exit 1
