#!/usr/bin/env bash
# Assert that every external program a workflow shells out to is actually installed.
#
# The reason this exists: run 48103586434 failed with "FAIL: no ImageMagick" from
# mark.sh, after two md5 checks had already passed. The runner image ships no
# magick and no convert, so a step that assumed it died at the worst moment with a
# message that reads like an app defect. Any other job that calls a binary it
# assumes is present fails the same way.
#
# usage: bash tools/ci/require-binaries.sh [--no-install] <package>...
#
#   imagemagick  magick or convert (also identify, compare)
#   ffmpeg       ffmpeg, ffprobe
#   binutils     strings, objdump, readelf
#   any other    the package's name is also the binary's name (jq, gh, zip, unzip, yq, ...)
#
# Each package is checked by binary, not by package manager state. A missing one is
# installed when apt is available, and re-checked; if it is still missing the script
# names it and exits non-zero, so the step stops before doing real work.
set -uo pipefail

if [ "${1:-}" = "--self-test" ]; then
  # Three cases, one per ending: present, missing, and called with nothing to check. A missing package is
  # exit 3 - a fact about the machine - and never 0, because a caller that reads 0 has been told the tools
  # are there. --no-install keeps the cases off apt, so this runs anywhere.
  st_n=0; st_bad=0
  st_ok() { echo "PASS self-test: $1"; }
  st_bad() { st_bad_n=$((st_bad_n+1)); echo "SELF-TEST FAIL $1 :: $2"; }
  st_bad_n=0
  st_case() { # <name> <want rc> <want text> [args...]
    _n=$1; _want=$2; _text=$3; shift 3
    st_n=$((st_n+1))
    _out=$(bash "$0" "$@" 2>&1) && _rc=0 || _rc=$?
    if [ "$_rc" != "$_want" ]; then st_bad "$_n" "exit $_rc, wanted $_want :: $_out"
    elif ! printf '%s' "$_out" | grep -qF "$_text"; then st_bad "$_n" "output does not say '$_text' :: $_out"
    else st_ok "$_n -> exit $_rc"; fi
  }
  st_case "a program that is on PATH passes" 0 "every program this workflow calls is present" --no-install jq
  st_case "a program that is not on PATH is could-not-run, naming it" 3 "COULD-NOT-RUN" --no-install a-package-that-does-not-exist-xyz
  st_case "no package name at all is a usage error" 2 "needs at least one package name"
  if [ "$st_bad_n" -ne 0 ]; then echo "SELF-TEST FAILED: $st_bad_n of $st_n case(s) did not behave"; exit 1; fi
  echo "SELF-TEST PASS: $st_n cases - a present program passes, an absent one is could-not-run naming it, and an empty call is a usage error"
  exit 0
fi

install=1
[ "${1:-}" = "--no-install" ] && { install=0; shift; }
[ $# -gt 0 ] || { echo "FAIL: require-binaries.sh needs at least one package name"; exit 2; }

binaries_for() {
  case "$1" in
    imagemagick) echo "magick convert identify compare" ;;
    ffmpeg)      echo "ffmpeg ffprobe" ;;
    binutils)    echo "strings objdump readelf" ;;
    imagemagick6) echo "convert identify compare" ;;
    *)           echo "$1" ;;
  esac
}

have_any() { # <package>
  local b
  for b in $(binaries_for "$1"); do command -v "$b" >/dev/null 2>&1 && return 0; done
  return 1
}

missing=()
for pkg in "$@"; do
  if have_any "$pkg"; then
    echo "OK: $pkg ($(binaries_for "$pkg" | tr ' ' '|') present)"
    continue
  fi
  echo "MISSING: $pkg (no $(binaries_for "$pkg" | tr ' ' '|') on PATH)"
  if [ "$install" = "1" ] && command -v apt-get >/dev/null 2>&1; then
    echo "  installing $pkg"
    # The image's package lists are usually good enough, and refreshing them first is what broke on
    # 2026-12-16: `apt-get update` failed because packages.microsoft.com answers 403 for ubuntu 26.04
    # ("no longer signed"), the install never ran, and the gate that reads a recording died 127 on
    # ffprobe. So install from the lists already there first, and only refresh if that fails.
    sudo apt-get install -y -qq "$pkg" >/dev/null 2>&1 || true
    if ! have_any "$pkg"; then
      # The refresh has to answer. A third-party list that 403s takes the whole update with it, so the
      # lists that do not answer are named and set aside for this install, on a runner that is thrown
      # away afterwards. Nothing this repository builds needs a Microsoft apt repository.
      bad=""
      for f in /etc/apt/sources.list /etc/apt/sources.list.d/*; do
        [ -f "$f" ] || continue
        if grep -qi 'packages\.microsoft\.com' "$f" 2>/dev/null; then
          bad="$bad $f"
          sudo mv "$f" "$f.off" 2>/dev/null || true
        fi
      done
      [ -n "$bad" ] && echo "  set aside for this install, because it does not answer:$bad"
      sudo apt-get update -qq >/dev/null 2>&1 || true
      sudo apt-get install -y -qq "$pkg" >/dev/null 2>&1 || echo "  apt-get install $pkg failed"
    fi
    if have_any "$pkg"; then
      echo "OK: $pkg installed ($(binaries_for "$pkg" | tr ' ' '|'))"
      continue
    fi
  fi
  missing+=("$pkg")
done

if [ ${#missing[@]} -gt 0 ]; then
  echo "COULD-NOT-RUN: these could not be provided on this runner: ${missing[*]}"
  echo "      This is a fact about the machine, not about the product: nothing was measured with them."
  echo "      A caller that can carry on without them records that as could-not-measure; a caller that"
  echo "      cannot must stop here rather than let the next step find out with a 127."
  exit 3
fi
echo "PASS: every program this workflow calls is present"
