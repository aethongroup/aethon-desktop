#!/usr/bin/env bash
# Fail a package build when the live web is older than the version about to ship.
# Usage: live-web-guard.sh <product> <minimum-web-version>
# Prints the live version it found. Exit 1 if the live web is older or unreadable.
set -euo pipefail
product="${1:?product}"; want="${2:?minimum version}"
case "$product" in
  eon)    base="https://aethon-eon.pages.dev";  live=$(curl -fsS --retry 3 "$base/eon.js" | grep -o "VER='[0-9.]*'" | head -1 | tr -d "VER='") ;;
  lucid)  base="https://lucid-aethon.pages.dev"; live=$(curl -fsS --retry 3 "$base/sw.js" | grep -oE 'v[0-9]{1,3}' | head -1 | tr -d 'v') ;;
  cortex) base="https://omniverse-6av.pages.dev"; live=$(curl -fsS --retry 3 "$base/" | grep -oE 'app\.js\?v=[0-9]+' | head -1 | sed 's/.*v=//') ;;
  *) echo "unknown product: $product"; exit 2 ;;
esac
[ -n "${live:-}" ] || { echo "FAIL: could not read the live web version for $product"; exit 1; }
echo "live web for $product is $live, package needs at least $want"
if ! awk -v a="$live" -v b="$want" 'BEGIN{exit !(a+0 >= b+0)}'; then
  echo "FAIL: the live web ($live) is older than the version being published ($want); refusing to package a trailing web build"
  exit 1
fi
echo "OK: live web is current"
