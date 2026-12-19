#!/usr/bin/env bash
# Cut a release so the tree and the dispatch cannot disagree.
#
# The failure this exists for (17 Dec): nur-android-src/app/build.gradle said 10006 / "1.0.6" while the
# published APK was 10013 / "1.0.13", because the workflow stamps the tree in the runner's workspace and
# never commits it. The tree is the record a person reads before the next release, and it was three
# releases behind. This is the half that moves it: one command, in the commit that cuts the release, and
# the dispatch values it prints are read from the tree it just wrote, not typed.
#
# THE CUT IS THE LAST STEP OF A BATCH, NOT THE FIRST STEP OF A RELEASE. Anything that changes the page's
# bytes - a translation fill, a copy fix, a bidi or legibility change, an asset - lands before the cut.
# Measured twice on 2026-12-19: PRISM 1.0.142 was cut and published, then the translation fill moved the
# page, so one number named two pages; and 1.0.143 was cut, then the RTL timecode fix arrived, which cost
# 1.0.144. If a fix arrives after a cut it waits for the next batch rather than forcing a number.
#
# usage: cut-release.sh --tree PATH --version V --version-code C [--format gradle|properties|json]
#                        [--name-key K] [--code-key K] [--product LABEL] [--push]
#
# A tree that keeps its number in a package.json (IDENT's sentrix-desk-src) passes --format json
# --name-key version; a tree that keeps it in a gradle.properties passes --format properties.
#
# It writes the tree, stages only that file, commits, and prints the dispatch inputs. It does not push
# unless --push is given: a cut that lands on main before the dispatch is what makes the guard in front
# of the build a check rather than an obstacle, and a helper that pushes by surprise is a helper nobody
# trusts twice.
#
# Exit 0 the tree carries the version (committed, or already carried it), 1 the write failed, 3 the tree
# could not be read.
set -uo pipefail

TREE=""; VERSION=""; VCODE=""; LABEL=""; PUSH=0; FORMAT="gradle"; NAME_KEY=""; CODE_KEY=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tree) TREE="$2"; shift 2 ;;
    --version) VERSION="$2"; shift 2 ;;
    --version-code) VCODE="$2"; shift 2 ;;
    --product) LABEL="$2"; shift 2 ;;
    --format) FORMAT="$2"; shift 2 ;;
    --name-key) NAME_KEY="$2"; shift 2 ;;
    --code-key) CODE_KEY="$2"; shift 2 ;;
    --push) PUSH=1; shift ;;
    *) echo "unknown argument: $1"; exit 3 ;;
  esac
done
[ -n "$TREE" ] && [ -n "$VERSION" ] && [ -n "$VCODE" ] || {
  echo "COULD-NOT-RUN: --tree, --version and --version-code are all required, so nothing was cut"; exit 3; }

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
[ -n "$LABEL" ] || LABEL=$(basename "$TREE" | sed 's/\.gradle$//')

EXTRA=(--format "$FORMAT")
[ -n "$NAME_KEY" ] && EXTRA+=(--name-key "$NAME_KEY")
[ -n "$CODE_KEY" ] && EXTRA+=(--code-key "$CODE_KEY")
rc=0
python3 "$HERE/version-agrees.py" --tree "$TREE" --version "$VERSION" --version-code "$VCODE" --set "${EXTRA[@]}" || rc=$?
if [ "$rc" = 3 ]; then exit 3; fi
if [ "$rc" = 1 ]; then
  # Already carried it: nothing to commit, and the dispatch values below are still the tree's own.
  python3 "$HERE/version-agrees.py" --tree "$TREE" --version "$VERSION" --version-code "$VCODE" "${EXTRA[@]}" || exit $?
  echo "the tree already carries $VERSION / $VCODE, so there was nothing to commit"
else
  git add -- "$TREE" || { echo "FAIL: could not stage $TREE"; exit 1; }
  git -c user.name="${GIT_AUTHOR_NAME:-aethon-ci-agent}" -c user.email="${GIT_AUTHOR_EMAIL:-ci@aethon.group}" \
      commit -q -m "$LABEL $VERSION: the tree carries the version the release ships

The dispatch takes its version as an input, so a tree nobody moves is a tree that drifts while every
run reads green - measured on NUR today: the tree said 1.0.6 while the published APK was 1.0.13. The
commit that cuts a release now carries the tree, and the build refuses a dispatch the tree disagrees
with (tools/release/version-agrees.py), so the two cannot part company again." || {
    echo "FAIL: could not commit $TREE"; exit 1; }
  echo "committed: $(git log --oneline -1)"
fi

echo
echo "dispatch with these, read from the tree rather than typed:"
echo "  version:      $VERSION"
echo "  version_code: $VCODE"
if [ "$PUSH" = 1 ]; then
  git push origin HEAD || { echo "FAIL: the cut did not push, so the build would refuse the dispatch"; exit 1; }
  echo "pushed plain: $(git log --oneline -1)"
else
  echo "push plain before dispatching, or the build will refuse a tree that does not carry this version"
fi
