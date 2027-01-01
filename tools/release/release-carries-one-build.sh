#!/usr/bin/env bash
# release-carries-one-build.sh - one version may not carry two builds.
#
# WHY. Measured 2027-01-01: cortex-desktop-v5.162.45 was created by one run, and a later run at a different
# commit published into it. The only thing that refused the second run was the object's TARGET COMMIT - a sha,
# which is a proxy for content and not content. For this product the version is a counter bumped by hand in
# cortex/desk-src/package.json, so two different payload builds can carry one version quite legitimately, and
# nothing refused them. A number a person reads must name the bytes it was cut from; this is the check that says
# so at the moment a leg fills an existing release.
#
# WHAT IT READS. Each leg writes build-identity-<platform>.json, and that document names the web build it
# packaged (its "build" field, from cortex/desk-src/app/PAYLOAD-STAMP.json, which desk-tree-matches-site.sh
# proved equal to the live site before anything was packaged). So the release itself already records the builds
# it was cut from: this compares this run's build against every document on the object, and refuses when they
# disagree, naming both ids and the documents that carry them.
#
# Usage:  release-carries-one-build.sh <tag> --repo OWNER/NAME --build <build-id> [--platform <name>]
# Needs:  GH_TOKEN in the environment.
# Exit:   0  nothing recorded yet, or every recorded build is this one
#         1  the release already carries a different build - a different cut under the same version
#         3  the question could not be answered (no token, unreadable release, unparseable document)
set -uo pipefail

TAG="${1:-}"; [ -n "$TAG" ] || { echo "usage: release-carries-one-build.sh <tag> --repo OWNER/NAME --build ID" >&2; exit 2; }
shift || true
REPO=""; BUILD=""; PLATFORM=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:-}"; shift 2 ;;
    --build) BUILD="${2:-}"; shift 2 ;;
    --platform) PLATFORM="${2:-}"; shift 2 ;;
    *) echo "usage: release-carries-one-build.sh <tag> --repo OWNER/NAME --build ID" >&2; exit 2 ;;
  esac
done
[ -n "$REPO" ] || { echo "usage: release-carries-one-build.sh <tag> --repo OWNER/NAME --build ID" >&2; exit 2; }
[ -n "$BUILD" ] || { echo "COULD-NOT-RUN: no --build was given, so there is nothing to compare the release against"; exit 3; }
[ -n "${GH_TOKEN:-}${GITHUB_TOKEN:-}" ] || { echo "COULD-NOT-RUN: gh has no token in this step, so what $TAG already carries was not measured"; exit 3; }

GH_BIN=${RELEASE_GH:-gh}
err=$(mktemp); tmpd=$(mktemp -d); trap 'rm -rf "$tmpd" "$err"' EXIT

# A RELEASE THAT DOES NOT EXIST YET HAS RECORDED NOTHING, which is not a disagreement: this leg is the first.
if ! "$GH_BIN" release view "$TAG" --repo "$REPO" --json assets --jq '.assets[].name' > "$tmpd/assets.txt" 2>"$err"; then
  if grep -qi 'not found\|could not find' "$err"; then
    echo "no release $TAG yet: nothing has been cut for this version, so this leg records the first build"
    exit 0
  fi
  echo "COULD-NOT-RUN: could not read the assets of $TAG, so what it already carries was not measured: $(head -1 "$err")"
  exit 3
fi

grep -E '^build-identity-.*\.json$' "$tmpd/assets.txt" > "$tmpd/identities.txt" || true
if [ ! -s "$tmpd/identities.txt" ]; then
  echo "$TAG carries no build-identity document yet, so no build is recorded on it: this leg records the first one"
  exit 0
fi

if ! "$GH_BIN" release download "$TAG" --repo "$REPO" --pattern 'build-identity-*.json' -D "$tmpd/docs" --clobber >/dev/null 2>"$err"; then
  echo "COULD-NOT-RUN: the build-identity documents on $TAG could not be downloaded, so which build it carries was not measured: $(head -1 "$err")"
  exit 3
fi

mismatch=0
while read -r doc; do
  [ -n "$doc" ] || continue
  got=$(python3 - "$tmpd/docs/$doc" <<'PY'
import json,sys
try:
    d=json.load(open(sys.argv[1],encoding='utf-8'))
except Exception:
    print(''); raise SystemExit(0)
b=d.get('build') or d.get('build_id') or ''
print(b if isinstance(b,str) else '')
PY
)
  if [ -z "${got:-}" ]; then
    echo "COULD-NOT-RUN: $doc on $TAG names no build, so whether it agrees with this run was not measured"
    exit 3
  fi
  if [ "$got" != "$BUILD" ]; then
    echo "  $doc records build $got"
    mismatch=$((mismatch+1))
  else
    echo "  $doc records build $got, which is this run's"
  fi
done < "$tmpd/identities.txt"

if [ "$mismatch" -gt 0 ]; then
  echo "RELEASE CARRIES A DIFFERENT BUILD: $TAG already names build(s) that are not ${BUILD}${PLATFORM:+ (this leg: $PLATFORM)}, and a version names one build. Two cuts under one number is what makes a download page serve bytes nobody chose. Cut the new build under its own version, or say which build this version means before filling it."
  exit 1
fi
echo "PASS: every build recorded on $TAG is $BUILD, which is the build this run packages"
exit 0
