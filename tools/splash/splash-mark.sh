#!/usr/bin/env bash
# Cut a product's opening mark from the icon its own site serves, with nothing behind it.
#
#   splash-mark.sh <icon-512.png> <res-dir> [ink-dp] [canvas-dp] [cover-dp]
#
# Why this exists: a committed splash_mark drifts from the icon the page shows, so the cut is made from
# the same file the page serves and the two are the same picture by construction.
#
# WHY THE CUT IS NOT IMAGEMAGICK ANY MORE. This used to call `magick -resize` and write PNG32 with no
# canonicalisation and no version pin, so its output depended on which ImageMagick build was installed.
# Measured 2026-12-30: two runs on one box were byte-identical, a run against the commit differed on the
# five splash_mark.png files, and the runner's own run differed on nine, the four splash_icon.png
# included. A generator whose output depends on the toolchain cannot be the thing a commit's bytes are
# compared against - ident's step 17 compares the regenerated set with the commit, so the red moved with
# the runner instead of the code. The cut is tools/splash/splash-mark.py now: standard library only,
# Lanczos-3 with fixed weights, the same geometry (fit inside the box, keep the aspect ratio, centre on a
# transparent canvas), and byte-identical on any machine.
#
# The plate test is not here: splash-check.sh judges the whole mask, out of the built APK.
set -euo pipefail
src=${1:?icon}; res=${2:?res dir}; dp=${3:-108}; canvas_dp=${4:-288}; cover_dp=${5:-$dp}

here=$(cd "$(dirname "$0")" && pwd)
python3 "$here/splash-mark.py" "$src" "$res" "$dp" "$canvas_dp" "$cover_dp"
