#!/usr/bin/env bash
# Name the build that a /latest chain ends on, from the chain itself rather than from one hop of it.
#
# Why this exists. feed-freshness.yml walked /latest/<product>/<os> and asked two questions of the
# addresses it saw: does the tag in the path match the tag the feed names, and - when there is no tag -
# does the path name the file the feed names. Both questions were asked of the wrong hop, and on
# 2026-12-16 that reported a healthy release as broken:
#
#   the chain from /latest/lucid/linux-deb ends at
#   https://release-assets.githubusercontent.com/...?filename%3Dlucid-desktop_1.10.64_amd64.deb...
#   which carries neither the tag lucid-desktop-v1.10.64 nor the file lucid-desktop_1.10.64_amd64.deb
#
# The chain for that route has three hops, and the identity is in the middle one:
#
#   1. https://datum-dl.pages.dev/latest/lucid/linux-deb        (our route, no tag)
#   2. https://github.com/aethongroup/aethon-desktop/releases/download/lucid-desktop-v1.10.64/lucid-desktop_1.10.64_amd64.deb
#   3. https://release-assets.githubusercontent.com/<opaque>?<params, the file name percent-encoded>
#
# The old check read the tag from hop 1 (our own route, which has none by construction) and the file
# name from the PATH of hop 3 (which has no path name at all - the name is in the query, encoded). So
# it could not see either fact, and said so as if the release were wrong. It was the instrument.
#
# This reads every hop. The tag is the first /releases/download/<tag>/ or /gh/<owner>/<repo>/<tag>/ in
# the chain; the file name is the wanted name appearing in any hop's path OR query, raw or decoded.
#
#   route-chain-identity.sh --chain FILE [--want NAME]
#     FILE holds one address per line, in hop order, the final address last.
#     Prints two lines:  tag=<tag or empty>   named=<yes|no|not asked>
#   route-chain-identity.sh --selftest
#     Runs the parser over recorded chains, including the one that redded the run above, and exits
#     non-zero if any of them cannot be named. A parser without this is what shipped the first time.
set -uo pipefail

decode() {
  # Percent-decode without python: printf's %b handles \xNN, so turn %XX into \xNN. Anything that is
  # not a valid escape is left alone, because a decoder that throws away what it cannot read is a
  # decoder that reports a name it did not find.
  local s=$1 out
  out=$(printf '%b' "$(printf '%s' "$s" | sed -E 's/\+/ /g; s/%([0-9A-Fa-f]{2})/\\x\1/g')")
  printf '%s' "$out"
}

# tag_from_url URL -> the tag in that address, or empty.
tag_from_url() {
  local url=$1 path after
  path=${url%%\?*}
  case "$path" in
    */releases/download/*) after=${path#*/releases/download/}; printf '%s' "${after%%/*}" ;;
    */gh/*)
      after=${path#*/gh/}
      after=${after#*/}          # owner
      after=${after#*/}          # repo
      printf '%s' "${after%%/*}" ;;
    *) printf '' ;;
  esac
}

# names_file URL NAME -> yes when that address names NAME anywhere, in the path or the query, raw or
# percent-decoded. The query is where GitHub puts it on a release-assets address.
names_file() {
  local url=$1 want=$2 dec
  [ -n "$want" ] || { printf 'no'; return; }
  case "$url" in *"$want"*) printf 'yes'; return ;; esac
  dec=$(decode "$url")
  case "$dec" in *"$want"*) printf 'yes'; return ;; esac
  printf 'no'
}

identify() {
  local chain=$1 want=${2:-} tag='' named='not asked' line
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    if [ -z "$tag" ]; then
      tag=$(tag_from_url "$line")
    fi
    if [ -n "$want" ] && [ "$named" != "yes" ]; then
      named=$(names_file "$line" "$want")
    fi
  done <"$chain"
  printf 'tag=%s\nnamed=%s\n' "$tag" "$named"
}

selftest() {
  local dir bad=0 got chain
  dir=$(mktemp -d)
  case_() {
    local label=$1 want=$2 must=$3
    got=$(identify "$chain" "$want" | tr '\n' ' ')
    case "$got" in
      *"$must"*) printf 'PASS %s -> %s\n' "$label" "$got" ;;
      *) printf 'FAIL %s -> %s (wanted %s)\n' "$label" "$got" "$must"; bad=1 ;;
    esac
  }

  # 1. The chain that redded run 49706442703. The tag is on hop 2, the name is in hop 3's query,
  #    percent-encoded, and hop 1 is our own route with neither.
  chain=$dir/lucid-linux-deb.txt
  cat >"$chain" <<'CHAIN'
https://github.com/aethongroup/aethon-desktop/releases/download/lucid-desktop-v1.10.64/lucid-desktop_1.10.64_amd64.deb
https://release-assets.githubusercontent.com/github-production-release-asset-2e65be/1234567/abcdef?sp=r&sv=2024-08-04&filename%3Dlucid-desktop_1.10.64_amd64.deb&rscd=attachment
CHAIN
  case_ "a tag on the middle hop and the name encoded in the last hop's query" \
    lucid-desktop_1.10.64_amd64.deb "tag=lucid-desktop-v1.10.64 named=yes"

  # 2. The /gh form of the same release: the tag is the third segment after /gh/.
  chain=$dir/gh.txt
  cat >"$chain" <<'CHAIN'
https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/lucid-desktop-v1.10.64/lucid-desktop_1.10.64_amd64.deb
https://release-assets.githubusercontent.com/x/y?filename=lucid-desktop_1.10.64_amd64.deb
CHAIN
  case_ "the /gh spelling of a release" lucid-desktop_1.10.64_amd64.deb "tag=lucid-desktop-v1.10.64 named=yes"

  # 3. A different build than the feed names must still be named - the tag is read, not assumed, so a
  #    stale chain reports the stale tag rather than an empty one.
  chain=$dir/stale.txt
  cat >"$chain" <<'CHAIN'
https://github.com/aethongroup/aethon-desktop/releases/download/lucid-desktop-v1.10.63/lucid-desktop_1.10.63_amd64.deb
CHAIN
  case_ "a chain that ends on an older build still names it" lucid-desktop_1.10.64 "tag=lucid-desktop-v1.10.63 named=no"

  # 4. No tag anywhere and no name anywhere: the honest answer is empty, not a guess.
  chain=$dir/nothing.txt
  cat >"$chain" <<'CHAIN'
https://example.invalid/opaque/9f3a
CHAIN
  case_ "a chain with neither fact names neither" lucid-desktop_1.10.64 "tag= named=no"

  rm -rf "$dir"
  if [ "$bad" -ne 0 ]; then
    echo "route-chain-identity self-test FAILED: the parser cannot name a chain it was given, so a"
    echo "healthy release and a stale one are the same answer here. Nothing below this may run."
    exit 1
  fi
  echo "route-chain-identity self-test: 4 chains, all named as recorded"
}

main() {
  local chain='' want=''
  while [ $# -gt 0 ]; do
    case "$1" in
      --selftest) selftest; return 0 ;;
      --chain) chain=${2:-}; shift 2 ;;
      --want) want=${2:-}; shift 2 ;;
      *) echo "route-chain-identity: unknown argument $1" >&2; return 2 ;;
    esac
  done
  [ -n "$chain" ] || { echo "route-chain-identity: --chain FILE is required" >&2; return 2; }
  [ -r "$chain" ] || { echo "route-chain-identity: cannot read $chain" >&2; return 2; }
  identify "$chain" "$want"
}

main "$@"
