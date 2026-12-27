#!/usr/bin/env bash
# THE DOWNLOAD LINK MUST HAND PEOPLE THIS RELEASE, NOT THE ONE BEFORE IT.
#
# Measured 2026-12-27: alhayat-room-desktop-v1.5.318 went public at 21:19 and /latest/alhayat-room/windows
# kept serving the 1.5.315 installer until the feed rebuild landed at about 21:32. Nothing failed in those
# thirteen minutes - the feed poke that runs after a publish ends `exit 0` on purpose, because a queued
# regeneration is the schedule's business - so a published release and a pointer handing out the previous
# build were both "green". That is the defect this asserts against.
#
# The rule, for every platform the release actually carries: /latest/<slug>/<os> must resolve to this tag.
# A platform the release does not carry is NAMED in the output rather than quietly left pointing at an
# older build, because "macOS is not built" and "macOS is two versions behind" are different facts and the
# second one is a lie when nobody says it.
#
#   latest-pointer-assert.sh --slug alhayat-room --tag <tag> --version <version> [--base URL] [--wait SECONDS]
#   latest-pointer-assert.sh --self-test
#
# Exit: 0 every carried platform resolves to this tag; 1 at least one does not (both versions printed);
#       3 could not measure (the pointer did not answer at all).
set -uo pipefail

BASE_DEFAULT="https://datum-dl.pages.dev"

resolve() {  # $1 url -> prints the effective URL, empty when nothing answered
  curl -sS -L -o /dev/null -w '%{http_code} %{url_effective}' --max-time 20 "$1" 2>/dev/null || true
}

assert_pointer() {  # $1 base, $2 slug, $3 os, $4 tag, $5 wait
  local url="$1/latest/$2/$3" waited=0 out code eff
  while :; do
    out=$(resolve "$url"); code=${out%% *}; eff=${out#* }
    if [ "$code" = "200" ] && [ -n "$eff" ]; then
      if printf '%s' "$eff" | grep -q -- "/$4/"; then
        echo "PASS: /latest/$2/$3 hands people $4 ($eff)"
        return 0
      fi
      # The previous build's tag is in the path; say both, so the sentence names what a person got.
      prev=$(printf '%s' "$eff" | sed -n 's#.*/\([^/]*\)/[^/]*$#\1#p')
      if [ "$waited" -ge "$5" ]; then
        echo "FAIL: /latest/$2/$3 hands people ${prev:-something that is not this tag}, and this release is $4 - a published release whose download link serves the build before it. Resolves to: $eff"
        return 1
      fi
    else
      if [ "$waited" -ge "$5" ]; then
        echo "COULD-NOT-RUN: /latest/$2/$3 answered '${code:-nothing}' for ${5}s, so whether the pointer names $4 was not measured"
        return 3
      fi
    fi
    sleep 5; waited=$((waited + 5))
  done
}

if [ "${1:-}" = "--self-test" ]; then
  rc=0
  # The decision is a function of the resolved URL, so the fixtures are URLs, not a live pointer.
  decides() { printf '%s' "$1" | grep -q -- "/$2/"; }
  decides "https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe" "alhayat-room-desktop-v1.5.318" && echo "PASS self-test: this release's tag is accepted" || { echo "FAIL self-test: this release's tag was refused"; rc=1; }
  decides "https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe" "alhayat-room-desktop-v1.5.318" && { echo "FAIL self-test: the previous release's tag was accepted"; rc=1; } || echo "PASS self-test: the previous release's tag is refused"
  prev=$(printf '%s' "https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe" | sed -n 's#.*/\([^/]*\)/[^/]*$#\1#p')
  [ "$prev" = "alhayat-room-desktop-v1.5.315" ] && echo "PASS self-test: the sentence can name the build a person actually got" || { echo "FAIL self-test: the previous tag was not extracted ('$prev')"; rc=1; }
  exit $rc
fi

SLUG=""; TAG=""; VERSION=""; BASE="$BASE_DEFAULT"; WAIT=45
while [ $# -gt 0 ]; do
  case "$1" in
    --slug) SLUG=$2; shift 2 ;;
    --tag) TAG=$2; shift 2 ;;
    --version) VERSION=$2; shift 2 ;;
    --base) BASE=$2; shift 2 ;;
    --wait) WAIT=$2; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$SLUG" ] && [ -n "$TAG" ] && [ -n "$VERSION" ] || { echo "COULD-NOT-RUN: --slug, --tag and --version are required; nothing was read"; exit 3; }

worst=0
for os in ${OSES:-windows linux mac}; do
  case "$os" in
    mac)   [ "${CARRY_MAC:-}" = "1" ] || { echo "note: macOS: not built on $TAG - declared missing rather than asserted, and the release body names it"; continue; } ;;
    windows) [ "${CARRY_WINDOWS:-1}" = "1" ] || { echo "note: windows: not carried on $TAG - not asserted"; continue; } ;;
    linux) [ "${CARRY_LINUX:-1}" = "1" ] || { echo "note: linux: not carried on $TAG - not asserted"; continue; } ;;
  esac
  assert_pointer "$BASE" "$SLUG" "$os" "$TAG" "$WAIT" || { r=$?; [ "$r" -gt "$worst" ] && worst=$r; }
done
exit "$worst"
