#!/usr/bin/env bash
# THE PAYLOAD A VERSION WAS PACKED INTO, FOUND BY THE PRODUCT'S OWN TAG FORMAT.
#
# Two callers need this and they must not drift: tools/release/chain-run.sh, which dispatches the legs from a
# shell, and .github/workflows/release-chain.yml, which calls them. A second copy of "find the payload" is how
# one of them ends up waiting for a name the other never published.
#
# Prints the tag on stdout. Exits 1 with a sentence when there is none, or when the product's format is a
# counter that cannot be derived from a version.
# --prefix PRINTS THE NAME THE NEXT PAYLOAD WILL HAVE, WITHOUT REQUIRING THAT IT EXISTS. The release chain
# needs it for one case only: when the payload leg is IN the plan, the plan cannot demand the release that leg
# creates. The caller must then read the created tag back and refuse when it does not match this prefix -
# predicting is not assuming, and the read-back is what keeps the two apart.
usage() { echo "usage: payload-tag.sh <product> <version> [--repo owner/repo] [--prefix]"; }
set -uo pipefail
product="${1:-}"; version="${2:-}"; shift 2 2>/dev/null || true
repo=""; prefix_only=0
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo="${2:-}"; shift 2 ;;
    --prefix) prefix_only=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "FAIL: unknown argument $1"; usage; exit 1 ;;
  esac
done
[ -n "$product" ] && [ -n "$version" ] || { echo "FAIL: payload-tag.sh needs a product and a version"; usage; exit 1; }
repo="${repo:-${GITHUB_REPOSITORY:-}}"
[ -n "$repo" ] || { echo "FAIL: no repository: pass --repo or set GITHUB_REPOSITORY"; exit 1; }

products="$(dirname "$0")/products.json"
[ -f "$products" ] || { echo "FAIL: $products is not here, so the tag format for $product cannot be read"; exit 1; }
fmt=$(jq -r --arg p "$product" '.[$p].payload_tag // empty' "$products" 2>/dev/null)
[ -n "$fmt" ] || { echo "FAIL: $product declares no payload_tag format in tools/release/products.json, so its payload tag cannot be derived from a version"; exit 1; }
case "$fmt" in
  *"{next}"*) echo "FAIL: $product's payload tags are counted, not derived from a version, so this cannot name one; pass --payload-tag"; exit 1 ;;
esac
prefix="${fmt//\{version\}/$version}"
prefix="${prefix%%\{site_build\}*}"
if [ "$prefix_only" = 1 ]; then echo "$prefix"; exit 0; fi
# mawk has no interval expressions, so the build segment is spelled out: v followed by hex, to the end.
tag=$(gh release list --repo "$repo" --limit 100 --json tagName --jq '.[].tagName' 2>/dev/null \
  | awk -v p="$prefix" 'index($0,p)==1 && $0 ~ /-v[0-9a-f][0-9a-f]*$/' | tail -1)
[ -n "$tag" ] || { echo "FAIL: no ${prefix}<build> release exists on $repo, so the linux and mac legs have nothing to take their web tree from"; exit 1; }
echo "$tag"
