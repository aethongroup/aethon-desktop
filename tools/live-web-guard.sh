#!/usr/bin/env bash
# Fail a package build when the live web is older than the version about to ship.
# Usage: live-web-guard.sh <product> <minimum-web-version>
# Prints the live version it found. Exit 1 if the live web is older or unreadable.
set -euo pipefail
product="${1:?product}"; want="${2:?minimum version}"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT

# A rate limit or a timeout is not a version verdict. This used to pipe curl straight into grep under
# `set -e -o pipefail`, so a 429 and a page that simply carried no version string both ended the script
# with exit 1 and no message at all - a red that named nothing. Now the fetch is its own step: a status
# that is not an answer about the site is COULD-NOT-RUN (3), and only bytes the site actually served can
# produce a version verdict.
fetch() { # fetch <url> <dest> <what>
  local url=$1 dest=$2 what=$3 code
  code=$(curl -sS --retry 3 --retry-delay 5 --max-time 60 -o "$dest" -w '%{http_code}' "$url") || code=000
  case "$code" in
    2*) return 0 ;;
    429|5*|000)
      echo "COULD-NOT-RUN: could not read the live $product web - $what answered HTTP $code after three retries."
      echo "  That is a rate limit, a server error or no connection, so there is no version to compare."
      exit 3 ;;
    *)
      echo "FAIL: the live $product web answers HTTP $code for $what, so it is not serving what the package pins"
      exit 1 ;;
  esac
}

case "$product" in
  eon)    base="https://aethon-eon.pages.dev"
          fetch "$base/eon.js" "$TMP/eon.js" "eon.js"
          live=$(grep -o "VER='[0-9.]*'" "$TMP/eon.js" | head -1 | tr -d "VER='" || true) ;;
  lucid)  base="https://lucid-aethon.pages.dev"
          fetch "$base/sw.js" "$TMP/sw.js" "sw.js"
          live=$(grep -oE 'v[0-9]{1,3}' "$TMP/sw.js" | head -1 | tr -d 'v' || true) ;;
  cortex) base="https://cortex-datum.pages.dev"
          fetch "$base/" "$TMP/index.html" "the site index"
          live=$(grep -oE 'app\.js\?v=[0-9]+' "$TMP/index.html" | head -1 | sed 's/.*v=//' || true) ;;
  *) echo "unknown product: $product"; exit 2 ;;
esac
[ -n "${live:-}" ] || { echo "FAIL: $product serves a page with no version string in it, so the package cannot be pinned to a web build"; exit 1; }
echo "live web for $product is $live, package needs at least $want"
if ! awk -v a="$live" -v b="$want" 'BEGIN{exit !(a+0 >= b+0)}'; then
  echo "FAIL: the live web ($live) is older than the version being published ($want); refusing to package a trailing web build"
  exit 1
fi
echo "OK: live web is current"
