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
    sudo apt-get update -qq >/dev/null 2>&1 || true
    sudo apt-get install -y -qq "$pkg" >/dev/null 2>&1 || echo "  apt-get install $pkg failed"
    if have_any "$pkg"; then
      echo "OK: $pkg installed ($(binaries_for "$pkg" | tr ' ' '|'))"
      continue
    fi
  fi
  missing+=("$pkg")
done

if [ ${#missing[@]} -gt 0 ]; then
  echo "FAIL: these are not installed and no step can use them: ${missing[*]}"
  echo "      Install them above this step, or stop calling them. Do not let the next step find out."
  exit 1
fi
echo "PASS: every program this workflow calls is present"
