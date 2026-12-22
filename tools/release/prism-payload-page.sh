#!/usr/bin/env bash
# Does this payload belong to the build the site serves, and is its page the same build as its own assets?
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
# site currently serves is a READING beside it.
#
# TWO QUESTIONS, TWO DIFFERENT ANSWERS. A site one deploy behind is the normal state and must not block a
# release: the package is the release being named and the site moves when its own deploy runs. But a site
# serving the SAME VERSION with a DIFFERENT BUILD is not a lag, it is a collision - the label is already
# spent on bytes the package does not contain, and the two would carry one name while running different
# code. That is the state 1.0.149 shipped in on 2026-12-21: the desktop package wrapped ve41c407 while the
# site served v7ccba8a under the same 1.0.149. LUCID's web-bytes-guard.sh has refused this at the site's
# edge since 2026-12-16 ("different build, same version -> FAIL"); the package legs never had it, so the
# same fault walked in through the door the site guard does not cover.
#
#   prism-payload-page.sh --payload DIR [--served FILE] [--payload-version V --site-version V]
#   prism-payload-page.sh --selftest
#
# Exit 0 the payload is one build and either the site names a different version or the same build.
# Exit 1 the payload was assembled from two commits, or the site already serves another build under the
#        version this package claims.
# Exit 3 nothing could be measured: no page stamp, no cache name, or a version comparison was asked for and
#        one of the two versions could not be read.

set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STAMP_ID="$HERE/read-build-id.mjs"

page_id() {
  node "$STAMP_ID" --page "$1" 2>/dev/null
}

sw_id() {
  node "$STAMP_ID" --sw "$1" 2>/dev/null
}

compare() {
  local dir="$1" served="${2:-}" pver="${3:-}" sver="${4:-}"
  local page="$dir/index.html" sw="$dir/sw.js"
  [ -f "$page" ] || { echo "COULD-NOT-RUN: no page at $page"; return 3; }
  [ -f "$sw" ] || { echo "COULD-NOT-RUN: no service worker at $sw"; return 3; }
  local pid sid
  pid=$(page_id "$page")
  sid=$(sw_id "$sw")
  [ -n "$pid" ] || { echo "COULD-NOT-RUN: $page carries no build id"; return 3; }
  [ -n "$sid" ] || { echo "COULD-NOT-RUN: $sw carries no cache build id"; return 3; }
  echo "payload page $pid, payload assets $sid"

  # The site, when the caller asked for the comparison rather than only for the reading.
  local sstamp="" site_rc=0
  if [ -n "$served" ] && [ -s "$served" ]; then
    sstamp=$(page_id "$served")
  else
    site_rc=3
  fi
  if [ -n "$pver" ] || [ -n "$sver" ]; then
    # A version comparison was asked for. Both halves must be readable or nothing was compared.
    if [ -z "$pver" ] || [ -z "$sver" ]; then
      echo "COULD-NOT-RUN: this run asked whether the site already serves this package's version, but it read payload version '${pver:-<none>}' and site version '${sver:-<none>}'. Nothing was compared."
      return 3
    fi
    if [ "$site_rc" = 3 ]; then
      echo "COULD-NOT-RUN: this run asked whether the site already serves this package's version $pver, and the served page could not be read, so the question was not answered."
      return 3
    fi
    if [ -z "$sstamp" ]; then
      echo "COULD-NOT-RUN: the served page carries no build id, so whether it already serves version $pver as build $pid was not measured."
      return 3
    fi
    if [ "$sver" = "$pver" ] && [ "$sstamp" != "$pid" ]; then
      echo "FAIL: the site serves $sstamp and this package wraps $pid, and both are labelled $pver."
      echo "      An installed app compares versions, so a person on this desktop build and the page they came from"
      echo "      would both be told they are on $pver while running different bytes - two things with one name."
      echo "      $pver is spent: it is public on a package that carries other bytes. Bump the family version, cut the"
      echo "      payload from the commit the site will serve, and ship both under the new number."
      return 1
    fi
    if [ "$sver" = "$pver" ]; then
      echo "the site serves $sstamp at version $pver, the same build this payload carries"
    else
      echo "the site serves $sstamp at version $sver and this package names $pver - a release being named, not a lag; the site moves when its own deploy runs"
    fi
  elif [ -n "$sstamp" ] && [ "$sstamp" != "$pid" ]; then
    echo "WARNING: the site serves $sstamp and this payload's page is $pid - the site is one deploy behind this package, which is the normal state until its own deploy runs. The package carries the payload's page."
  elif [ -n "$sstamp" ]; then
    echo "the site serves $pid, the same build this payload carries"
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
  local tmp rc fails=0 out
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
  # Case 6: THE ONE THIS EXISTS FOR. Same version, different build: the label is spent and the package
  # would reach people as one name over other bytes. Must refuse, and must name both ids and the version.
  printf '<html><head><meta name="build" content="vabc1234"></head></html>' > "$tmp/index.html"
  printf 'var CACHE="prism-static-vabc1234";\n' > "$tmp/sw.js"
  printf '<html><head><meta name="build" content="v7ccba8a"></head></html>' > "$tmp/served.html"
  out=$(compare "$tmp" "$tmp/served.html" "1.0.149" "1.0.149" 2>&1); rc=$?
  { [ "$rc" = 1 ] && printf '%s' "$out" | grep -q "v7ccba8a" && printf '%s' "$out" | grep -q "vabc1234" && printf '%s' "$out" | grep -q "1.0.149 is spent"; } \
    && echo "ok   the same version over different bytes is refused, and the refusal names both builds and the spent number" \
    || { echo "FAIL case 6 exited $rc without naming both builds and the spent version: $out"; fails=$((fails+1)); }
  # Case 7: a release being named - the site is on an older version - passes and says so.
  out=$(compare "$tmp" "$tmp/served.html" "1.0.150" "1.0.149" 2>&1); rc=$?
  { [ "$rc" = 0 ] && printf '%s' "$out" | grep -q "a release being named"; } && echo "ok   a package naming a newer version than the site passes and says it is a release being named" || { echo "FAIL case 7 exited $rc: $out"; fails=$((fails+1)); }
  # Case 8: asked to compare versions, and one of them was not read - 3, never a pass.
  out=$(compare "$tmp" "$tmp/served.html" "1.0.150" "" 2>&1); rc=$?
  { [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "Nothing was compared"; } && echo "ok   a version comparison with one version unreadable is COULD-NOT-RUN" || { echo "FAIL case 8 exited $rc: $out"; fails=$((fails+1)); }
  # Case 9: asked to compare, and the served page could not be read at all - 3.
  out=$(compare "$tmp" "$tmp/missing.html" "1.0.150" "1.0.149" 2>&1); rc=$?
  [ "$rc" = 3 ] && echo "ok   an unreadable site when the comparison was asked for is COULD-NOT-RUN" || { echo "FAIL case 9 exited $rc, wanted 3: $out"; fails=$((fails+1)); }
  rm -rf "$tmp"
  [ "$fails" = 0 ] || { echo "selftest: $fails case(s) failed"; return 1; }
  echo "selftest: 9 cases - a matching payload passes, a two-commit payload refuses, a lagging site warns, a spent version over other bytes refuses, a release being named passes, and the unmeasurable cases are 3 rather than passes"
  return 0
}

if [ "${1:-}" = "--selftest" ]; then selftest; exit $?; fi

DIR=""; SERVED=""; PVER=""; SVER=""
while [ $# -gt 0 ]; do
  case "$1" in
    --payload) DIR="$2"; shift 2 ;;
    --served) SERVED="$2"; shift 2 ;;
    --payload-version) PVER="$2"; shift 2 ;;
    --site-version) SVER="$2"; shift 2 ;;
    *) echo "usage: prism-payload-page.sh --payload DIR [--served FILE] [--payload-version V --site-version V] | --selftest"; exit 2 ;;
  esac
done
[ -n "$DIR" ] || { echo "usage: prism-payload-page.sh --payload DIR [--served FILE] [--payload-version V --site-version V] | --selftest"; exit 2; }
compare "$DIR" "$SERVED" "$PVER" "$SVER"
