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
while IFS= read -r p; do
  [ -z "$p" ] && continue
  case "$p" in \#*) continue;; esac
  mkdir -p "$dest/$(dirname "$p")"
  if [ "$p" = "index.html" ]; then url="$base/"; else url="$base/$p"; fi
  if curl -fsS --retry 3 --retry-delay 2 "$url" -o "$dest/$p" && [ -s "$dest/$p" ]; then
    ok=$((ok+1))
  else
    miss=$((miss+1)); echo "MISSING $p"
  fi
done < "$man"
echo "pulled $ok files from $base, $miss missing"
if [ "$strict" = "--strict" ] && [ "$miss" -gt 0 ]; then echo "FAIL: the live web did not serve every file the package needs"; exit 1; fi
