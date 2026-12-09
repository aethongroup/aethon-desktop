#!/usr/bin/env bash
# Pull a product's web build from its live site into a package.
# Usage: pull-live-web.sh <base-url> <dest-dir> <manifest> [--strict]
# The manifest lists the files the app needs at runtime, one path per line.
# index.html is fetched from the site root, which is what the browser actually gets.
# A missing or empty file fails the build in strict mode: a package must never
# silently ship a stale or partial web build.
set -euo pipefail
base="${1:?base url}"; dest="${2:?dest dir}"; man="${3:?manifest}"; strict="${4:-}"
mkdir -p "$dest"
ok=0; miss=0
# A static site serves index.html at its root, and that is what the browser gets, so that is tried first.
# A raw repository tree and a plain directory server do not answer a directory with an index, and a
# package built from one used to fail on a 404 for the one file that matters most. Fall back to the
# file name; whichever answers, the packaged bytes are the same file.
fetch() { # fetch <path> <dest-file>
  local p="$1" out="$2" url alt
  url="$base/$p"; alt=""
  if [ "$p" = "index.html" ]; then url="$base/"; alt="$base/index.html"; fi
  if curl -fsSL --retry 3 --retry-all-errors --retry-delay 3 --retry-max-time 45 "$url" -o "$out" && [ -s "$out" ]; then return 0; fi
  if [ -n "$alt" ] && curl -fsSL --retry 3 --retry-all-errors --retry-delay 3 --retry-max-time 45 "$alt" -o "$out" && [ -s "$out" ]; then return 0; fi
  return 1
}
while IFS= read -r p; do
  [ -z "$p" ] && continue
  case "$p" in \#*) continue;; esac
  mkdir -p "$dest/$(dirname "$p")"
  # -L is load-bearing too: auditor.html and auditor-portal.html answer 308 to a directory form, and
  # without following the redirect curl wrote an empty file that strict mode then reported as missing.
  # --retry-all-errors is the load-bearing flag: without it curl does not retry an HTTP error at all,
  # so a 404 from one edge of the site's CDN was a hard build failure with three retries configured
  # and never used. (Both live in fetch().)
  if fetch "$p" "$dest/$p"; then
    ok=$((ok+1))
  else
    miss=$((miss+1)); echo "MISSING $p"
  fi
done < "$man"
# A second pass over whatever the first one missed, once, after a pause: the site's edge answers a file
# it does not hold in one location and does hold in another, and a package that fails on that is
# reporting the CDN's mood rather than the app's content.
if [ "$miss" -gt 0 ]; then
  echo "second pass for $miss missing file(s) after 10s"
  sleep 10
  miss2=0
  while IFS= read -r p; do
    [ -z "$p" ] && continue
    case "$p" in \#*) continue;; esac
    [ -s "$dest/$p" ] && continue
    mkdir -p "$dest/$(dirname "$p")"
    if fetch "$p" "$dest/$p"; then
      ok=$((ok+1)); echo "RECOVERED $p"
    else
      miss2=$((miss2+1)); echo "STILL MISSING $p"
    fi
  done < "$man"
  miss=$miss2
  echo "after the second pass: $ok pulled, $miss missing"
fi
echo "pulled $ok files from $base, $miss missing"
if [ "$strict" = "--strict" ] && [ "$miss" -gt 0 ]; then echo "FAIL: the live web did not serve every file the package needs"; exit 1; fi
