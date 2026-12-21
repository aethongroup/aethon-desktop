#!/usr/bin/env bash
# A release's version comes from the tree, and a dispatch cannot disagree with it.
#
# On 11 Dec forge-desktop-v1.0.28 went public from a dispatch whose VER said 1.0.28 while the tree it was
# built from, d0ea67e2, said 1.0.27 in forge-desk-src/package.json. The run's own log reads "packaging
# version 1.0.28" over that tree: the packaged package.json and the app's version.json were stamped from
# the input alone, so a public release named a number the tree never carried. Same family as EON's site
# advertising a version its feed did not serve.
#
# products.json already declares where each product's desktop tree lives (desktop.dir), and that tree's
# package.json is where its version lives - true for lucid, prism, cortex and forge. A product may declare
# version_from (and version_field) instead when its number lives somewhere else. A product that declares
# neither is SKIPPED OUT LOUD, naming the product and the number it could not check: a check that cannot
# apply says so rather than passing as if it had looked.
#
# usage: tree-version.sh <product> <version the release claims>
set -euo pipefail
P=$(printf '%s' "${1:?product}" | tr '[:upper:]' '[:lower:]')
WANT="${2:?the version this release claims}"
PJ=tools/release/products.json
test -f "$PJ" || { echo "HARNESS: $PJ is missing, so nothing was compared"; exit 3; }
# A product with no entry is the same case the header already promises to SKIP OUT LOUD: there is no
# declared tree, so there is no tree version to compare against. Failing here instead made Al-Hayat, Nur and
# ORION unbuildable on 2026-12-11 - every leg of 48728863748 and 48728887601 died on this line with "has no
# entry", which is a gate refusing a product it cannot look at rather than one it caught. The gap is real
# and it is named: these three declare no desktop tree, so their release number is checked against nothing
# until products.json says where it lives.
# Three outcomes, and they must not collapse into two. 3 from jqbody means the file was missing or empty,
# which is a gate that could not look - and this branch used to answer that with SKIP and exit 0, because
# `jq -e` on an empty file exits 0 and the `!` turned it into "no entry". A products.json that failed to
# arrive would have been read as a product that declares no desktop tree: a green for a file nobody read.
_rc=0
bash "$(dirname "$0")/jqbody.sh" --file "$PJ" --arg p "$P" 'has($p)' >/dev/null 2>&1 || _rc=$?
if [ "$_rc" = 3 ]; then
  echo "COULD-NOT-RUN: $PJ is missing or empty, so whether $P declares a desktop tree was not measured. Nothing compared the release number $WANT against a tree."
  exit 3
fi
if [ "$_rc" != 0 ]; then
  echo "SKIP: $PJ has no $P entry, so $P declares no desktop tree and nothing compared the release number $WANT against a tree. Add the product's desktop.dir (or version_from) to $PJ to have this checked."
  exit 0
fi
# THE TREE CAN BE SOMEWHERE ELSE, and it is when the payload is packed from the commit the site serves:
# that commit lives in a worktree beside the checkout, so products.json's relative paths would read the
# wrong tree and the check would compare the release number against main instead of against the bytes
# being packed. TREE_ROOT prefixes every declared path; unset means the checkout, which is what every
# other caller means.
ROOT="${TREE_ROOT:-}"
FROM=$(jq -r --arg p "$P" '.[$p].version_from // (if (.[$p].desktop.dir // null) then (.[$p].desktop.dir + "/package.json") else empty end)' "$PJ")
[ -n "$ROOT" ] && [ -n "$FROM" ] && FROM="$ROOT/$FROM"
if [ -z "$FROM" ]; then
  echo "SKIP: $PJ declares no desktop tree and no version_from for $P, so there is no tree version to compare $WANT against"
  exit 0
fi
test -f "$FROM" || { echo "FAIL: $P's version is declared to live in $FROM and that file is not in this checkout, so nothing was compared"; exit 1; }
FIELD=$(jq -r --arg p "$P" '.[$p].version_field // "version"' "$PJ")
HAVE=$(jq -r --arg f "$FIELD" '.[$f] // empty' "$FROM")
test -n "$HAVE" || { echo "FAIL: $FROM carries no $FIELD, so there is no tree version to compare $WANT against"; exit 1; }
if [ "$HAVE" != "$WANT" ]; then
  echo "FAIL: this release says $WANT and $FROM says $HAVE."
  echo "      The tree is the source. Set the version in the tree, commit it, then release again."
  exit 1
fi
echo "the tree says $HAVE in $FROM, and this release agrees"
