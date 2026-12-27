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
# IT WAITS, AND THE WAIT HAS A CEILING THAT IS NAMED HERE. Main, 2026-12-27: an assertion that tells you
# afterwards that you lied to whoever clicked is better than nothing and still worse than not lying. So the
# pointer is asked again every POLL_SECONDS for up to CEILING_SECONDS, and the run says how long it waited:
#   - it moves inside the ceiling: the release continues, and the line says "after Ns";
#   - the ceiling passes: the assertion decides, with the same sentence naming the build a person got;
#   - the pointer document cannot be read at all: COULD-NOT-RUN, its own line, never green.
# The ceiling is 900s because the measured lag was thirteen minutes (21:19 to 21:32 on 2026-12-27); a ceiling
# shorter than the thing it waits for would turn tonight's case red for being exactly as slow as it was.
# A caller must pass it: --ceiling is required, so the wait is a decision at the call site and not a default
# nobody read.
#
#   latest-pointer-assert.sh --slug alhayat-room --tag <tag> --version <version> --ceiling SECONDS [--base URL]
#   latest-pointer-assert.sh --self-test
#
# Exit: 0 every carried platform resolves to this tag; 1 at least one does not (both versions printed, after
#       the ceiling); 3 could not measure (the pointer did not answer at all inside the ceiling).
set -uo pipefail

BASE_DEFAULT="https://datum-dl.pages.dev"
POLL_SECONDS=${POLL_SECONDS:-5}

resolve() {  # $1 url -> prints "<http code> <effective url>", or "<code or nothing> " when nothing answered
  # RESOLVE_CMD exists for one reason: the wait is a behaviour, and a behaviour cannot be proved by a fixture
  # that only checks a string comparison. The self-test sets it to a fixture that moves the pointer, or refuses
  # to, and then measures what this loop actually does with that.
  if [ -n "${RESOLVE_CMD:-}" ]; then
    sh -c "$RESOLVE_CMD" "$1" 2>/dev/null || true
    return 0
  fi
  # THE FIRST HOP, NOT THE LAST. Measured 2026-12-27 on this very script: with -L the effective URL is the
  # signed release-assets.githubusercontent.com URL, which carries no tag at all, so a correct pointer was read
  # as "hands people 1475921676" and refused - a red on every good release. The tag is in the Location the
  # router answers, so that is what is read, and the asset host is never visited.
  curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 20 "$1" 2>/dev/null || true
}

assert_pointer() {  # $1 base, $2 slug, $3 os, $4 tag, $5 ceiling seconds
  local url="$1/latest/$2/$3" waited=0 out code eff prev
  while :; do
    out=$(resolve "$url"); code=${out%% *}; eff=${out#* }
    case "$code" in 200|301|302|303|307|308) reached=1 ;; *) reached=0 ;; esac
    if [ "$reached" = "1" ] && [ -n "$eff" ]; then
      if printf '%s' "$eff" | grep -q -- "/$4/"; then
        if [ "$waited" -gt 0 ]; then
          echo "PASS: /latest/$2/$3 hands people $4 after ${waited}s - the pointer moved while this release waited, inside the ${5}s ceiling ($eff)"
        else
          echo "PASS: /latest/$2/$3 hands people $4 ($eff)"
        fi
        return 0
      fi
      # The previous build's tag is in the path; say both, so the sentence names what a person got.
      prev=$(printf '%s' "$eff" | sed -n 's#.*/\([^/]*\)/[^/]*$#\1#p')
      if [ "$waited" -ge "$5" ]; then
        echo "FAIL: /latest/$2/$3 hands people ${prev:-something that is not this tag}, and this release is $4 - a published release whose download link serves the build before it. It was asked every ${POLL_SECONDS}s for ${waited}s. Resolves to: $eff"
        return 1
      fi
    else
      if [ "$waited" -ge "$5" ]; then
        echo "COULD-NOT-RUN: /latest/$2/$3 answered '${code:-nothing}' on every ask for ${waited}s, so whether the pointer names $4 was not measured"
        return 3
      fi
    fi
    sleep "$POLL_SECONDS"; waited=$((waited + POLL_SECONDS))
  done
}

if [ "${1:-}" = "--self-test" ]; then
  rc=0
  # THE DECISION, as a function of the resolved URL.
  decides() { printf '%s' "$1" | grep -q -- "/$2/"; }
  decides "https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe" "alhayat-room-desktop-v1.5.318" && echo "PASS self-test: this release's tag is accepted" || { echo "FAIL self-test: this release's tag was refused"; rc=1; }
  decides "https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe" "alhayat-room-desktop-v1.5.318" && { echo "FAIL self-test: the previous release's tag was accepted"; rc=1; } || echo "PASS self-test: the previous release's tag is refused"
  prev=$(printf '%s' "https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe" | sed -n 's#.*/\([^/]*\)/[^/]*$#\1#p')
  [ "$prev" = "alhayat-room-desktop-v1.5.315" ] && echo "PASS self-test: the sentence can name the build a person actually got" || { echo "FAIL self-test: the previous tag was not extracted ('$prev')"; rc=1; }

  # THE WAIT ITSELF, proved against tonight's pair and the case that will actually happen: a pointer that
  # never moves inside the ceiling. The fixture is a counter in a file, so each ask reads a different answer.
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  POLL_SECONDS=1
  # (a) already this release - no wait, and the line says nothing about waiting.
  out=$(RESOLVE_CMD='printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe"' assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 5); r=$?
  [ "$r" = 0 ] && ! printf '%s' "$out" | grep -q after && echo "PASS self-test: a pointer already at this release passes without waiting" || { echo "FAIL self-test: a matching pointer did not pass cleanly ($r: $out)"; rc=1; }
  # (b) tonight's case - 1.5.315 for two asks, then 1.5.318: green, and the wait is named.
  printf '0' > "$T/n"
  out=$(RESOLVE_CMD='n=$(cat '"$T"'/n); printf "%s" $((n+1)) > '"$T"'/n; if [ "$n" -lt 2 ]; then printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe"; else printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe"; fi' assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 10); r=$?
  [ "$r" = 0 ] && printf '%s' "$out" | grep -q "after 2s" && echo "PASS self-test: a pointer that moves inside the ceiling passes and says how long it waited" || { echo "FAIL self-test: the moving pointer was not measured as a wait ($r: $out)"; rc=1; }
  # (c) the pointer never moves: red, the previous build named, the wait named.
  printf '0' > "$T/n"
  out=$(RESOLVE_CMD='n=$(cat '"$T"'/n); printf "%s" $((n+1)) > '"$T"'/n; printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe"' assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 2); r=$?
  [ "$r" = 1 ] && printf '%s' "$out" | grep -q "1.5.315" && printf '%s' "$out" | grep -q "for 2s" && echo "PASS self-test: a pointer that never moves is red, naming the build a person got and the wait" || { echo "FAIL self-test: the stuck pointer was not decided as a red ($r: $out)"; rc=1; }
  # (d) the pointer document cannot be read at all: could-not-run, never green.
  out=$(RESOLVE_CMD='printf "nothing "' assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 1); r=$?
  [ "$r" = 3 ] && printf '%s' "$out" | grep -q "COULD-NOT-RUN" && echo "PASS self-test: a pointer that never answers is could-not-run, not a pass" || { echo "FAIL self-test: an unreadable pointer was not could-not-run ($r: $out)"; rc=1; }
  exit $rc
fi

SLUG=""; TAG=""; VERSION=""; BASE="$BASE_DEFAULT"; CEILING=""
while [ $# -gt 0 ]; do
  case "$1" in
    --slug) SLUG=$2; shift 2 ;;
    --tag) TAG=$2; shift 2 ;;
    --version) VERSION=$2; shift 2 ;;
    --base) BASE=$2; shift 2 ;;
    --ceiling) CEILING=$2; shift 2 ;;
    --wait) echo "--wait is gone: the ceiling is a decision the caller makes, and a default here is how a wait nobody chose becomes a red nobody understands. Pass --ceiling SECONDS."; exit 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$SLUG" ] && [ -n "$TAG" ] && [ -n "$VERSION" ] || { echo "COULD-NOT-RUN: --slug, --tag and --version are required; nothing was read"; exit 3; }
case "${CEILING:-}" in ''|*[!0-9]*) echo "COULD-NOT-RUN: --ceiling SECONDS is required and must be a whole number; without it this would wait for a length of time nobody chose, so nothing was read"; exit 3 ;; esac

worst=0
for os in ${OSES:-windows linux mac}; do
  case "$os" in
    mac)   [ "${CARRY_MAC:-}" = "1" ] || { echo "note: macOS: not built on $TAG - declared missing rather than asserted, and the release body names it"; continue; } ;;
    windows) [ "${CARRY_WINDOWS:-1}" = "1" ] || { echo "note: windows: not carried on $TAG - not asserted"; continue; } ;;
    linux) [ "${CARRY_LINUX:-1}" = "1" ] || { echo "note: linux: not carried on $TAG - not asserted"; continue; } ;;
  esac
  assert_pointer "$BASE" "$SLUG" "$os" "$TAG" "$CEILING" || { r=$?; [ "$r" -gt "$worst" ] && worst=$r; }
done
exit "$worst"
