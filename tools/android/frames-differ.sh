#!/bin/sh
# DID THE SCREEN MOVE BETWEEN TWO FRAMES?
#
# Why this exists: run 52074724905 tapped [data-wsnew="file"] at the point the page itself named, and the next control read
# "not on the screen" with no frame in between - so "the product ignored the tap" and "the tap opened something else" could
# not be told apart. The fix is a frame after every tap, and a frame after a tap is worth nothing unless it can be shown to
# have been taken AFTER the tap: a screenshot step that silently re-serves the previous frame looks exactly like a product
# that did nothing.
#
# So the two frames are compared by their bytes. A tap that is known to change the screen (the files toggle opens the
# column) MUST come back "changed"; if it comes back "unchanged" the frames are not fresh and the gate says so instead of
# reporting a verdict built on a stale picture.
#
#   frames-differ.sh <before.png> <after.png>
#     changed     the two frames are not the same bytes
#     unchanged   the two frames are the same bytes
#     exit 3      COULD-NOT-RUN: a frame is missing or empty, so nothing was measured
if [ "$#" -ne 2 ]; then echo "usage: frames-differ.sh <before> <after>" >&2; exit 2; fi
for f in "$1" "$2"; do
  if [ ! -s "$f" ]; then echo "COULD-NOT-RUN: $f is missing or empty, so the two frames were not compared"; exit 3; fi
done
A=$(md5sum < "$1" | cut -d' ' -f1)
B=$(md5sum < "$2" | cut -d' ' -f1)
if [ "$A" = "$B" ]; then echo "unchanged"; else echo "changed"; fi
