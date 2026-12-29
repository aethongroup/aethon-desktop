#!/usr/bin/env bash
# Make a generated PNG's bytes depend on its pixels and nothing else.
#
# WHY. The icons are generated into a tracked res directory, so the gate
# (tools/release/icon-tree-clean.sh) compares committed bytes against the bytes the
# build produces. The runner's ImageMagick stamps the moment of generation into the
# file: a tIME chunk and date:create / date:modify tEXt chunks. Measured 2026-12-30 on
# the nur-regenerated-icons artifact of run 52625409411:
#     IHDR cHRM bKGD tIME tEXt tEXt tEXt IDAT IEND      (runner, 2094 bytes)
# against the same generator outside the runner:
#     IHDR cHRM bKGD IDAT IEND                          (2356 bytes)
# So two builds of the same commit produced different icons, the gate failed every
# time, and committing the artifact's own bytes could not fix it because the next
# build stamped a new time.
#
# This rewrite drops those chunks and re-encodes from the pixels, so a rebuild an hour
# later is the same file.
#
# EXIT: 0 every file given is clean or was made clean; 1 a file still carries a date or
# time chunk after the rewrite (named); 3 the check could not look.
#
# usage: png-canonical.sh <png> [<png> ...]
#        png-canonical.sh --check <png> [<png> ...]   (assert only, rewrite nothing)
set -uo pipefail
MAGICK=$(command -v magick || command -v convert) || {
  echo "COULD-NOT-RUN: no ImageMagick, so the generated icons were not canonicalised"; exit 3; }

mode=fix
[ "${1:-}" = "--check" ] && { mode=check; shift; }

# A date or time chunk is the whole defect; anything else the encoder writes is stable.
# IT READS THE CHUNKS, NOT IMAGEMAGICK'S PROPERTIES. The first version asked `identify -verbose` for
# date:create / date:modify / date:timestamp, and ImageMagick reports those three for EVERY image it
# reads: they are its own properties, stamped when it opened the file, not chunks in it. So the guard said
# "still carries a generation timestamp" about a file whose chunks were IHDR IDAT IEND, the fixture's own
# canonicalised case could never pass, and the scan would have failed every icon in every tree forever for
# a reason no commit could fix. Measured 2026-12-30: a magick-written 8x8 PNG went from
# IHDR cHRM PLTE tIME tEXt tEXt tEXt IDAT IEND to IHDR IDAT IEND through this script, and identify still
# printed all three date: properties afterwards. The chunk stream is the thing that travels, so the chunk
# stream is what is read.
#
# READING THE CHUNKS IS THE MEASUREMENT; ASKING THE READER WHAT IT THINKS IS THE GUESS. The next person to
# touch this file will reach for `identify` again, because it is one line and it is already imported here -
# and it will answer about its own properties every time. The same reason is why the encoder below is chosen
# from the file's own channels rather than assumed: both are the file's facts, not the tool's opinion of it.
#
# 0 the file carries a tIME chunk or a date text chunk; 1 it does not; 3 the file could not be read as a PNG.
stamped() { # <file>
  python3 - "$1" <<'PYCHUNKS'
import struct, sys
try:
    d = open(sys.argv[1], 'rb').read()
except OSError:
    sys.exit(3)
if d[:8] != b'\x89PNG\r\n\x1a\n':
    sys.exit(3)
i, hit = 8, False
while i + 8 <= len(d):
    n = struct.unpack('>I', d[i:i + 4])[0]
    t = d[i + 4:i + 8]
    body = d[i + 8:i + 8 + n]
    if t == b'tIME':
        hit = True
    elif t in (b'tEXt', b'iTXt', b'zTXt'):
        key = body.split(b'\x00', 1)[0].strip().lower()
        if key.startswith(b'date') or b'date:' in key:
            hit = True
    i += 12 + n
sys.exit(0 if hit else 1)
PYCHUNKS
}

n=0; bad=0
for f in "$@"; do
  [ -f "$f" ] || { echo "COULD-NOT-RUN: $f is not here, so whether it carries a timestamp was not measured"; exit 3; }
  if [ "$mode" = fix ]; then
    tmp="$f.canon"
    # The encoder is chosen from the file's own channels: forcing png: on an RGBA icon let ImageMagick
    # pick a palette (IHDR PLTE tRNS), which is a different picture, and forcing PNG32 on the background
    # layer would give a PNG24 an alpha channel. Neither is a rewrite; both are a re-render.
    case "$("$MAGICK" identify -format '%[channels]' "$f")" in
      *a*) fmt=PNG32 ;;
      *)   fmt=PNG24 ;;
    esac
    "$MAGICK" "$f" -strip -define png:exclude-chunk=date,time "$fmt:$tmp" || {
      echo "FAIL: ImageMagick could not rewrite $f"; exit 1; }
    mv "$tmp" "$f"
  fi
  stamped "$f"; src=$?
  case "$src" in
    0) echo "FAIL: $f still carries a generation timestamp, so two builds of this commit would differ"
       bad=1 ;;
    1) : ;;
    *) echo "COULD-NOT-RUN: $f is not a PNG this check could read, so whether it carries a timestamp was not measured"; exit 3 ;;
  esac
  n=$((n + 1))
done

if [ "$bad" != 0 ]; then exit 1; fi
if [ "$mode" = fix ]; then
  echo "canonicalised $n icon file(s): no date or time chunk survives, so a rebuild produces the same bytes"
else
  echo "PASS: $n icon file(s) carry no generation timestamp"
fi
