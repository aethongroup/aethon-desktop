#!/usr/bin/env bash
# Does this payload's page belong to the same build as its own assets?
#
# Why this is a tool and not four lines in a workflow: on 2026-12-21 prism-build-desktop.yml compared the
# SERVED page against the payload's assets, so it could only pass when the site was already serving the
# build being packaged - which is the next deploy by definition. Run 50776077381 refused a payload packed
# from the tree (ve41c407) because the site still served vd120999, and the site could not move because its
# gate refuses a version with no installable build behind it. The check had been asking one output about
# another output instead of asking both about the source they came from.
#
# The source is the payload: it is built from this repository's tree. So the page and the service worker
# inside it must name one build, and a payload assembled from two commits is the thing to refuse. What the
# site currently serves is a READING, printed beside it, because a site one deploy behind is the normal
# state and not a reason to block a release.
#
#   prism-payload-page.sh --payload DIR [--served FILE]
#   prism-payload-page.sh --selftest
#
# Exit 0 the payload's page and its own assets name one build (warnings printed for a differing site).
# Exit 1 the payload was assembled from two commits - the defect this exists for.
# Exit 3 nothing could be measured: no page stamp or no cache name in the files it was given.

set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STAMP_ID="$HERE/stamp-id.mjs"

page_id() {
  node "$STAMP_ID" --page "$1" 2>/dev/null
}

sw_id() {
  node "$STAMP_ID" --sw "$1" 2>/dev/null
}

compare() {
  local dir="$1" served="${2:-}"
  local page="$dir/index.html" sw="$dir/sw.js"
  [ -f "$page" ] || { echo "COULD-NOT-RUN: no page at $page"; return 3; }
  [ -f "$sw" ] || { echo "COULD-NOT-RUN: no service worker at $sw"; return 3; }
  local pid sid
  pid=$(page_id "$page")
  sid=$(sw_id "$sw")
  [ -n "$pid" ] || { echo "COULD-NOT-RUN: $page carries no build id"; return 3; }
  [ -n "$sid" ] || { echo "COULD-NOT-RUN: $sw carries no cache build id"; return 3; }
  echo "payload page $pid, payload assets $sid"
  if [ -n "$served" ] && [ -s "$served" ]; then
    local sstamp
    sstamp=$(page_id "$served")
    if [ -n "$sstamp" ] && [ "$sstamp" != "$pid" ]; then
      echo "WARNING: the site serves $sstamp and this payload's page is $pid - the site is one deploy behind this package, which is the normal state until its own deploy runs. The package carries the payload's page."
    elif [ -n "$sstamp" ]; then
      echo "the site serves $pid, the same build this payload carries"
    fi
  else
    echo "WARNING: the served page was not readable, so whether the site is behind this payload is unknown (not a verdict on the package)"
  fi
  if [ "$pid" != "$sid" ]; then
    echo "FAIL: the payload's page is build $pid and its own assets are $sid. This package would wrap one build's page over another's files: the payload was assembled from two commits. Make it from one tree."
    return 1
  fi
  echo "PASS: the payload's page and its own assets are one build, $pid"
  return 0
}

selftest() {
  local tmp rc fails=0
  tmp=$(mktemp -d)
  # Case 1: one build in both files - passes.
  printf '<html><head><meta name="build" content="vabc1234"></head></html>' > "$tmp/index.html"
  printf 'var CACHE="prism-static-vabc1234";\n' > "$tmp/sw.js"
  compare "$tmp" >/dev/null 2>&1; rc=$?
  [ "$rc" = 0 ] && echo "ok   one build in the page and the assets passes" || { echo "FAIL case 1 exited $rc"; fails=$((fails+1)); }
  # Case 2: the page from one commit, the assets from another - the defect. Must be refused.
  printf 'var CACHE="prism-static-vdef5678";\n' > "$tmp/sw.js"
  compare "$tmp" >/dev/null 2>&1; rc=$?
  [ "$rc" = 1 ] && echo "ok   a payload assembled from two commits is refused" || { echo "FAIL case 2 exited $rc, wanted 1"; fails=$((fails+1)); }
  # Case 3: a site that serves the same build is not a warning.
  printf 'var CACHE="prism-static-vabc1234";\n' > "$tmp/sw.js"
  printf '<html><head><meta name="build" content="vabc1234"></head></html>' > "$tmp/served.html"
  out=$(compare "$tmp" "$tmp/served.html" 2>&1); rc=$?
  { [ "$rc" = 0 ] && ! printf '%s' "$out" | grep -q WARNING; } && echo "ok   a site serving the same build prints no warning" || { echo "FAIL case 3 exited $rc or warned: $out"; fails=$((fails+1)); }
  # Case 4: a site one deploy behind is a warning, not a refusal - the loop that started this.
  printf '<html><head><meta name="build" content="v9999999"></head></html>' > "$tmp/served.html"
  out=$(compare "$tmp" "$tmp/served.html" 2>&1); rc=$?
  { [ "$rc" = 0 ] && printf '%s' "$out" | grep -q "WARNING: the site serves v9999999"; } && echo "ok   a site one deploy behind warns and does not refuse" || { echo "FAIL case 4 exited $rc without the warning: $out"; fails=$((fails+1)); }
  # Case 5: a page with no stamp cannot be measured, and that is 3, never a pass.
  printf '<html><head></head></html>' > "$tmp/index.html"
  compare "$tmp" >/dev/null 2>&1; rc=$?
  [ "$rc" = 3 ] && echo "ok   a page with no build id is COULD-NOT-RUN, not a pass" || { echo "FAIL case 5 exited $rc, wanted 3"; fails=$((fails+1)); }
  rm -rf "$tmp"
  [ "$fails" = 0 ] || { echo "selftest: $fails case(s) failed"; return 1; }
  echo "selftest: 5 cases, a matching payload passes, a two-commit payload refuses, a lagging site warns, an unreadable page refuses to measure"
  return 0
}

if [ "${1:-}" = "--selftest" ]; then selftest; exit $?; fi

DIR=""; SERVED=""
while [ $# -gt 0 ]; do
  case "$1" in
    --payload) DIR="$2"; shift 2 ;;
    --served) SERVED="$2"; shift 2 ;;
    *) echo "usage: prism-payload-page.sh --payload DIR [--served FILE] | --selftest"; exit 2 ;;
  esac
done
[ -n "$DIR" ] || { echo "usage: prism-payload-page.sh --payload DIR [--served FILE] | --selftest"; exit 2; }
compare "$DIR" "$SERVED"
