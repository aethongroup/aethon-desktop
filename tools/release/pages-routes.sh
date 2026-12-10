#!/usr/bin/env bash
# How Cloudflare Pages serves a web tree - one map, shared by every check that compares a tree against
# the deployment.
#
# Two checks did this differently and disagreed about the same deployment on 10 Dec 2026:
#   - the deploy workflow's per-file comparison skipped the four build control files by name, compared
#     index.html at the root, and followed the .html redirect: it read 247 identical, 0 not served.
#   - payload-freshness.sh fetched every path literally, so it read 7 files "not served" on a
#     byte-perfect deployment and refused to pack a payload that would have been correct.
# Both were measuring the same thing. The fix is not to teach the second one the same facts twice; it is
# to keep the facts in one place, so they cannot drift apart again.
#
# The facts, and why each one is true:
#   * _worker.js, _headers, _routes.json, _redirects are build control files. Pages reads them and never
#     serves them as files: requesting one answers 404 with the site's own 404 page.
#   * index.html is the root. GET / returns it; GET /index.html answers 308 to /.
#   * any other .html path answers 308 to the extensionless route (404.html -> /404, viewer.html ->
#     /viewer), which serves the same bytes. Fetch with -L and the file compares like any other.
#
# Usage:
#   . tools/release/pages-routes.sh
#   pages_is_control_file "$rel" && { skipped=$((skipped+1)); continue; }
#   url=$(pages_url "$SITE" "$rel"); curl -sL -o "$out" -w '%{http_code}' "$url"
#
# Self-test: bash tools/release/pages-routes.sh --self-test

PAGES_SKIP="_worker.js _headers _routes.json _redirects"

# pages_is_control_file <tree-relative path>; 0 when Pages never serves it as a file.
pages_is_control_file() {
  case " $PAGES_SKIP " in *" $1 "*) return 0 ;; esac
  return 1
}

# pages_url <site> <tree-relative path>; prints the URL that serves that file's bytes.
pages_url() {
  local site=${1%/} rel=$2
  # A local fixture has no routes and no server: the path is the file. Without this the self-tests in
  # payload-freshness.sh would ask curl for a directory.
  case "$site" in file://*) printf '%s/%s\n' "$site" "$rel"; return 0 ;; esac
  case "$rel" in
    index.html) printf '%s/\n' "$site" ;;   # the root IS index.html; /index.html answers 308
    *)          printf '%s/%s\n' "$site" "$rel" ;;
  esac
}

pages_self_test() {
  local fails=0 got
  for f in _worker.js _headers _routes.json _redirects; do
    pages_is_control_file "$f" || { echo "self-test FAILED: $f is a control file and was not recognised"; fails=$((fails+1)); }
  done
  for f in index.html viewer.html sw.js l/ar.js; do
    pages_is_control_file "$f" && { echo "self-test FAILED: $f is served and was called a control file"; fails=$((fails+1)); }
  done
  got=$(pages_url "https://example.pages.dev" index.html); [ "$got" = "https://example.pages.dev/" ] || { echo "self-test FAILED: index.html maps to $got, not the root"; fails=$((fails+1)); }
  got=$(pages_url "https://example.pages.dev/" viewer.html); [ "$got" = "https://example.pages.dev/viewer.html" ] || { echo "self-test FAILED: viewer.html maps to $got"; fails=$((fails+1)); }
  got=$(pages_url "file:///tmp/x/live" index.html); [ "$got" = "file:///tmp/x/live/index.html" ] || { echo "self-test FAILED: a file:// fixture must keep the path: $got"; fails=$((fails+1)); }
  if [ "$fails" -gt 0 ]; then echo "pages-routes self-test: $fails failure(s)"; return 1; fi
  echo "pages-routes self-test: ok (4 control files skipped, index.html at the root, .html paths fetched as they are, file:// keeps its path)"
  return 0
}

if [ "${BASH_SOURCE[0]}" = "$0" ] && [ "$1" = "--self-test" ]; then
  pages_self_test
  exit $?
fi
