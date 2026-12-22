#!/usr/bin/env bash
# Refuse to package a desktop build whose tree was not synced from the site build that is live now.
#
# The macOS and Linux lanes package cortex/desk-src, the desktop shell's own copy of the site. On 2026-12-19 that
# copy recorded site build v3620645 while the site served vebc445b, and it was missing decision-surface.js
# altogether: the macOS lane's payload check compared the PAYLOAD's web build with the site, both said vebc445b,
# and passed - while the tree that went into the dmg was the stale copy. A check on the record is not a check on
# the thing. This asks the copy itself.
#
# Exit 0 in step, 1 out of step naming both builds, 3 could not look (no stamp, or the site did not answer).
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of curl jq node without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq on this machine, so nothing was proved here"; exit 3; }
command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no node on this machine, so nothing was proved here"; exit 3; }
stamp_matches() { # stdin: the stamp json; $1: the live build -> 0 same, 1 different, 3 no build in the stamp
  local want="$1" got
  got=$(jq -r '.site_build // empty' 2>/dev/null)
  [ -n "$got" ] || return 3
  [ "$got" = "$want" ] && return 0
  return 1
}
ROOT=${1:-.}
STAMP="$ROOT/cortex/desk-src/app/PAYLOAD-STAMP.json"
if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  bad=0
  check() { # name expected got
    if [ "$2" = "$3" ]; then echo "  ok $1"; else echo "FAIL $1: got $3, wanted $2"; bad=$((bad+1)); fi
  }
  # The function answers with an exit code, so the harness has to read the code and not the output.
  verdict() { printf '%s' "$1" | stamp_matches "$2"; echo $?; }
  check "identical builds are in step" 0 "$(verdict '{"site_build":"vebc445b"}' vebc445b)"
  check "a stale copy is out of step" 1 "$(verdict '{"site_build":"v3620645"}' vebc445b)"
  check "a stamp with no build is could-not-run" 3 "$(verdict '{}' vebc445b)"
  if [ "$bad" -gt 0 ]; then echo "SELF-TEST FAILED: $bad case(s)"; exit 1; fi
  echo "self-test: in step, out of step, and a stamp that says nothing all answer for themselves"
  exit 0
fi
[ -f "$STAMP" ] || { echo "COULD-NOT-RUN: no $STAMP, so which site build this copy came from is unknown and nothing was packaged."; exit 3; }
SITE=$(node -p "require('./tools/release/products.json').cortex.site" 2>/dev/null)
[ -n "${SITE:-}" ] || { echo "COULD-NOT-RUN: products.json declares no site for cortex, so there is nothing to compare the copy with."; exit 3; }
LIVE=$(curl -sS --max-time 20 --connect-timeout 10 "$SITE/version.json" 2>/dev/null | jq -r .build 2>/dev/null)
[ -n "${LIVE:-}" ] && [ "$LIVE" != "null" ] || { echo "COULD-NOT-RUN: $SITE/version.json did not answer with a build id, so what the site serves now was not measured and this build is not evidence about it."; exit 3; }
COPY=$(jq -r .site_build "$STAMP" 2>/dev/null)
[ -n "${COPY:-}" ] && [ "$COPY" != "null" ] || { echo "COULD-NOT-RUN: $STAMP carries no site_build, so which tree this copy is was not measured."; exit 3; }
if [ "$COPY" != "$LIVE" ]; then
  echo "FAIL: cortex/desk-src records site build $COPY and $SITE serves $LIVE, so a package built from this copy would carry a tree that is not what the site is - under the same version number as the legs that are current. Run: node tools/release/desk-copy.mjs . --sync"
  exit 1
fi
echo "PASS: cortex/desk-src records site build $COPY, which is what $SITE serves"
