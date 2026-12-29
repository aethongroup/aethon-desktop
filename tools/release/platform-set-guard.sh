#!/bin/bash
# Say whether a release's platform set names a platform that is missing.
#
#   tools/release/platform-set-guard.sh <tag> [--repo owner/repo]
#
#   0  the set is there and names nothing missing - the block is printed so the log carries it
#   1  the set names a missing platform - the block is printed, and the caller must not publish
#   3  the body could not be read - the reason is printed, and nothing about the release was measured
#
# THE TAG ENDPOINT CANNOT SEE A DRAFT, AND A DRAFT IS EXACTLY WHAT THIS GUARD RUNS AGAINST. Measured
# 2026-12-30 on run 52632875260, nur-android-v1.0.21's first cut: the publish step created the release as a
# draft, uploaded the signed APK and its digest, wrote the platform set onto it, and then read the body back
# through `gh api repos/.../releases/tags/<tag>`. That endpoint answers 404 for a draft - the draft has no
# published tag to resolve - so the read failed and the step exited 3 with "the body could not be read". The
# build was finished, gated and signed; the only thing wrong was that the guard could not look at the record
# the run itself had just written. tools/release/publish-platforms.sh has resolved the release by databaseId
# for exactly this reason since it was written; this guard reads the body through `gh release view`, which is
# the same reader annotate-platforms.sh and rewrite-body.sh use to write and read the same draft.
#
# IT IS STILL A GUARD. A read that fails exits 3 with its reason rather than passing: the failure mode this
# replaced was a `grep -q MISSING` over an empty string reading as "no platform is missing".
set -uo pipefail
tag="${1:?usage: tools/release/platform-set-guard.sh <tag> [--repo owner/repo]}"
shift
repo=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo="${2:-}"; shift 2 ;;
    *) shift ;;
  esac
done

err=$(mktemp)
body=$(gh release view "$tag" ${repo:+--repo "$repo"} --json body --jq '.body' 2>"$err")
rc=$?
if [ "$rc" != 0 ]; then
  echo "COULD-NOT-RUN: the body of $tag could not be read ($(tail -1 "$err" 2>/dev/null || echo no reason)), so whether its platform set names a missing platform was not established"
  rm -f "$err"
  exit 3
fi
rm -f "$err"
if [ -z "$body" ]; then
  echo "COULD-NOT-RUN: the body of $tag read as empty, so whether its platform set names a missing platform was not established. An empty answer is not a set with nothing missing"
  exit 3
fi
block=$(printf '%s\n' "$body" | sed -n "/platform-set:start/,/platform-set:end/p")
if printf '%s\n' "$block" | grep -q MISSING; then
  printf '%s\n' "$block"
  echo "FAIL: $tag's platform set names a missing platform, so the release is incomplete"
  exit 1
fi
printf '%s\n' "$block"
exit 0
