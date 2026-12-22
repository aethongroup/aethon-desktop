#!/usr/bin/env bash
# Production may not advertise a version with no installable build behind it.
#
# usage: site-deploy-release-guard.sh --version-file almahdy-store-src/version.json [--repo OWNER/NAME] [--tag-prefix P]
#        site-deploy-release-guard.sh --self-test
#
# Why (2026-12-22): production was deployed at 02:36 by site deploy run 50936690779, dispatched from a commit that carried
# the hold at 1.0.48 with the tree at 1.0.48 - so the hold gate correctly read it as the one move and published. The store
# then advertised 1.0.48 for ninety minutes while the download feed still offered 1.0.47. The publish job enforces "rows
# pass, then the page deploys, then the package ships" inside itself and cannot stop a dispatch of the site deploy from
# another lane, so the rule is checked at the destination instead: every path goes through this file.
#
# THREE ANSWERS, NOT TWO. The release exists -> publish. The release is missing -> refuse, naming the tag. The lookup itself
# failed - an expired token, a timeout, a rate limit - -> COULD-NOT-RUN, exit 3. A guard that reads a failed lookup as
# "nothing to object to" is the same defect as no guard, and this lane has now met that shape eight times in one night.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of python3 without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }

TAG_PREFIX=almahdy-android-v

guard() {  # $1 version file, $2 repo
  local vf=$1 repo=$2 v
  [ -f "$vf" ] || { echo "COULD-NOT-RUN: $vf does not exist, so which version this deploy would advertise was not measured"; return 3; }
  v=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("version") or "")' "$vf" 2>/dev/null)
  [ -n "$v" ] || { echo "COULD-NOT-RUN: $vf names no version, so whether a release exists for it was not measured"; return 3; }
  echo "this deploy would make production advertise $v; checking that a release exists for it first"
  local err
  if err=$(gh release view "${TAG_PREFIX}${v}" --repo "$repo" 2>&1 >/dev/null); then
    echo "PASS: ${TAG_PREFIX}${v} exists, so production may advertise a version somebody can install"
    return 0
  fi
  case "$err" in
    *"release not found"*|*"Not Found"*|*"could not find"*)
      echo "FAIL: production would advertise $v and no published release carries it - ${TAG_PREFIX}${v} does not exist. The store would offer a version nobody can install. Publish the package first, or deploy this tree to the gate store instead."
      return 1 ;;
    *)
      echo "COULD-NOT-RUN: the release ${TAG_PREFIX}${v} could not be looked up, so whether production may advertise $v was not measured:"
      printf '%s\n' "$err" | head -2
      return 3 ;;
  esac
}

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d) || exit 1
  trap 'rm -rf "$T"' EXIT
  mkdir -p "$T/bin"
  printf '{"version":"1.0.48"}\n' > "$T/version.json"
  printf '{}\n' > "$T/noversion.json"
  n=0; fail=0
  case_run() {  # name expected_rc expected_text stub_body version_file
    local name=$1 want=$2 text=$3 body=$4 vf=$5
    printf '#!/bin/sh\n%s\n' "$body" > "$T/bin/gh"; chmod +x "$T/bin/gh"
    local out rc=0
    out=$(PATH="$T/bin:$PATH" guard "$vf" o/r 2>&1) || rc=$?
    n=$((n+1))
    if [ "$rc" = "$want" ] && printf '%s' "$out" | grep -qF "$text"; then echo "ok   $name"
    else fail=$((fail+1)); echo "FAIL $name (exit $rc, wanted $want / $text)"; printf '%s\n' "$out" | sed 's/^/     /'; fi
  }
  case_run 'a published release passes' 0 'PASS: almahdy-android-v1.0.48 exists' 'exit 0' "$T/version.json"
  case_run 'a version with no release is refused, naming the tag' 1 'almahdy-android-v1.0.48 does not exist' \
    'echo "release not found" >&2; exit 1' "$T/version.json"
  case_run 'a lookup that could not be made is could-not-run, not a pass' 3 'COULD-NOT-RUN: the release almahdy-android-v1.0.48 could not be looked up' \
    'echo "HTTP 401: Bad credentials" >&2; exit 1' "$T/version.json"
  case_run 'a timeout is could-not-run too' 3 'COULD-NOT-RUN' \
    'echo "error: Post https://api.github.com: dial tcp: i/o timeout" >&2; exit 1' "$T/version.json"
  case_run 'a version file naming no version is could-not-run' 3 'names no version' 'exit 0' "$T/noversion.json"
  case_run 'a missing version file is could-not-run' 3 'does not exist' 'exit 0' "$T/none.json"
  if [ "$fail" = 0 ]; then echo "release guard self-test: $n passed"; exit 0; fi
  echo "release guard self-test: FAILED ($fail of $n)"; exit 1
fi

VF=""; REPO=${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}
while [ $# -gt 0 ]; do
  case "$1" in
    --version-file) VF=${2:-}; shift 2 ;;
    --repo) REPO=${2:-}; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ -n "$VF" ] || { echo "usage: site-deploy-release-guard.sh --version-file PATH [--repo OWNER/NAME]" >&2; exit 2; }
guard "$VF" "$REPO"
