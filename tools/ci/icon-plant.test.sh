#!/usr/bin/env bash
# THE PLANT IS NOW ONE SCRIPT TEN WORKFLOWS DEPEND ON, so it needs the fixture more than any single workflow does.
#
# What must never happen quietly: a plant that paints nothing (the comparison is then given an identical tree and
# a green proves the opposite of what it says), a plant that changes the tree it was pointed at beyond the pixel,
# or a plant reported as made when the rasteriser did nothing. Each has a case below, and the rasteriser case is
# proved with a fake `magick` that exits 0 and writes nothing - the exact shape of a paint that silently fails.
#
#   bash tools/ci/icon-plant.test.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
PLANT="$REPO/tools/release/icon-plant.sh"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
ran=0; bad=0
t() { ran=$((ran+1)); if [ "$1" = "0" ]; then echo "PASS: $2"; else echo "FAIL: $2"; bad=$((bad+1)); fi; }
code_of() { "$@" >/dev/null 2>&1; echo $?; }

[ -x "$PLANT" ] || { echo "FAIL: $PLANT is not executable"; exit 1; }

# a real two-by-two PNG, written without any library so the fixture needs nothing on the machine
mkpng() {
  python3 - "$1" <<'PY'
import sys, zlib, struct
w = h = 2
raw = b"".join(b"\x00" + b"\xff\x00\x00\xff" * w for _ in range(h))
def chunk(t, d):
    c = t + d
    return struct.pack(">I", len(d)) + c + struct.pack(">I", zlib.crc32(c) & 0xffffffff)
png = (b"\x89PNG\r\n\x1a\n"
       + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
       + chunk(b"IDAT", zlib.compress(raw))
       + chunk(b"IEND", b""))
open(sys.argv[1], "wb").write(png)
PY
}

mk_tree() { rm -rf "$1"; mkdir -p "$1/mipmap-xxxhdpi" "$1/mipmap-hdpi"; mkpng "$1/mipmap-xxxhdpi/ic_launcher_foreground.png"; mkpng "$1/mipmap-hdpi/ic_launcher.png"; }

# 1. no --plant changes nothing and says so
mk_tree "$TMP/a"
before=$(cd "$TMP/a" && sha256sum $(find . -name '*.png' | sort) | sha256sum)
out=$(bash "$PLANT" --tree "$TMP/a"); c=$?
after=$(cd "$TMP/a" && sha256sum $(find . -name '*.png' | sort) | sha256sum)
t "$([ "$c" = "0" ] && [ "$before" = "$after" ] && printf 0 || printf 1)" "without --plant nothing is painted and the exit is 0"

# 2. --plant changes exactly one file, and picks the highest-density foreground
mk_tree "$TMP/b"
b1=$(sha256sum "$TMP/b/mipmap-xxxhdpi/ic_launcher_foreground.png" | cut -d' ' -f1)
b2=$(sha256sum "$TMP/b/mipmap-hdpi/ic_launcher.png" | cut -d' ' -f1)
out=$(bash "$PLANT" --tree "$TMP/b" --plant); c=$?
a1=$(sha256sum "$TMP/b/mipmap-xxxhdpi/ic_launcher_foreground.png" | cut -d' ' -f1)
a2=$(sha256sum "$TMP/b/mipmap-hdpi/ic_launcher.png" | cut -d' ' -f1)
t "$([ "$c" = "0" ] && printf 0 || printf 1)" "a plant exits 0"
t "$([ "$b1" != "$a1" ] && printf 0 || printf 1)" "the planted file's bytes changed"
t "$([ "$b2" = "$a2" ] && printf 0 || printf 1)" "no other file in the tree was touched"
t "$(printf '%s' "$out" | grep -q 'PLANTED: one pixel painted at 0,0 of .*mipmap-xxxhdpi/ic_launcher_foreground.png' && printf 0 || printf 1)" "the line names the pixel and the file it painted"

# 3. a tree with no PNG is a refusal, not a silent success
mkdir -p "$TMP/c"
c=$(code_of bash "$PLANT" --tree "$TMP/c" --plant)
t "$([ "$c" = "3" ] && printf 0 || printf 1)" "a tree with no PNG is could-not-run (3)"

# 4. a named file that is not there is a refusal
c=$(code_of bash "$PLANT" --tree "$TMP/a" --plant --file mipmap-xxhdpi/absent.png)
t "$([ "$c" = "3" ] && printf 0 || printf 1)" "a named file that the tree does not carry is could-not-run (3)"

# 5. THE PAINTER THAT DOES NOTHING. This is the failure the digest check exists for: a paint that exits 0 and
#    writes nothing would otherwise be reported as PLANTED and the comparison would be handed an identical tree.
#    The plant no longer needs ImageMagick - it paints with the standard library - so the fake is python3.
mkdir -p "$TMP/fakebin"
printf '#!/bin/sh\nexit 0\n' > "$TMP/fakebin/python3"; chmod +x "$TMP/fakebin/python3"
mk_tree "$TMP/d"
out=$(PATH="$TMP/fakebin:$PATH" bash "$PLANT" --tree "$TMP/d" --plant 2>&1); c=$?
t "$([ "$c" = "3" ] && printf 0 || printf 1)" "a rasteriser that changes no bytes is could-not-run (3), never a plant"
t "$(printf '%s' "$out" | grep -q 'its bytes did not change' && printf 0 || printf 1)" "the refusal says the bytes did not change"

# 6. the pixel lands where it was asked to, on a tree whose file is named by the caller
mk_tree "$TMP/e"
out=$(bash "$PLANT" --tree "$TMP/e" --plant --file mipmap-hdpi/ic_launcher.png --point 1,1); c=$?
t "$([ "$c" = "0" ] && printf '%s' "$out" | grep -q 'at 1,1 of .*mipmap-hdpi/ic_launcher.png' && printf 0 || printf 1)" "a named file and a named pixel are the ones painted"

echo "icon-plant: $ran case(s), $bad failed"
[ "$bad" = "0" ] || exit 1
