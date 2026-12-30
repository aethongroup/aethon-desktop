#!/usr/bin/env bash
# Pack CORTEX's complete source as one zip that the same commit reproduces byte for byte.
#
# Written 2026-12-30 from the zip that exists (CORTEX-v5.162.44-source.zip, 9,672,193 bytes, 1,332 files) so a
# release can be refused when its changelog and its zip are not both there, rather than remembered to be.
#
# WHAT GOES IN: cortex/site-src alone, packed from its own directory - package.json, public/, src/, scripts/ and
# the rest at the root of the zip, with no product folder and no version folder above them. Nothing else from the
# repository: not cortex/desk-src, not tools/.
#
# WHY THE BUILD RUNS FIRST: 104 generated language packs under public/i18n and the identity document
# public/version.json are gitignored, so a clone does not have them and the product does not run without them. A
# zip packed before the build is a source tree nobody can run.
#
# WHY IT IS REPRODUCIBLE: zip -X omits the extra fields (uid/gid, atimes) that otherwise differ between two packs
# of the same tree, and every file's mtime is set to the commit's own timestamp first, so the same commit packs to
# the same bytes on any machine. Measured before this script existed: two packs a second apart on one machine were
# already identical; the mtimes are what make that true across machines.
#
# usage: tools/release/pack-cortex-source.sh [OUTPUT_DIR]
#   prints the zip's path, its size and its sha256, and nothing else on success.
set -euo pipefail

ROOT=$(git rev-parse --show-toplevel)
SRC="$ROOT/cortex/site-src"
OUT_DIR=${1:-$PWD}

[ -d "$SRC" ] || { echo "pack-cortex-source: no cortex/site-src under $ROOT" >&2; exit 3; }
command -v zip >/dev/null || { echo "pack-cortex-source: no zip on PATH, so nothing was packed" >&2; exit 3; }
command -v node >/dev/null || { echo "pack-cortex-source: no node on PATH, so the build cannot run" >&2; exit 3; }

VERSION=$(node -p "require('$SRC/package.json').version")
[ -n "$VERSION" ] || { echo "pack-cortex-source: cortex/site-src/package.json names no version" >&2; exit 1; }

# The commit's own timestamp, so every file inside carries the same time on any machine.
COMMIT_TS=$(git -C "$ROOT" log -1 --format=%cI)

( cd "$SRC" && node build.mjs >/dev/null ) || {
  echo "pack-cortex-source: the build failed, so the tree that would be packed is not the one this commit makes" >&2
  exit 1
}

PACKS=$(ls "$SRC"/public/i18n/*.js 2>/dev/null | wc -l | tr -d ' ')
[ "$PACKS" -ge 100 ] || {
  echo "pack-cortex-source: the build left $PACKS language packs under public/i18n, and the product needs the 104 it generates - refusing to pack a tree nobody can run" >&2
  exit 1
}
[ -f "$SRC/public/version.json" ] || {
  echo "pack-cortex-source: the build wrote no public/version.json, so the zip would carry no identity document" >&2
  exit 1
}

NAME="CORTEX-v${VERSION}-source.zip"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# A copy, so the mtimes inside the archive are set without touching the working tree the build just wrote.
cp -a "$SRC" "$TMP/site-src"
# one touch per batch rather than one per file: 1,332 separate execs is minutes of syscalls for nothing
find "$TMP/site-src" -print0 | xargs -0 -r touch -h -d "$COMMIT_TS"

rm -f "$OUT_DIR/$NAME"
( cd "$TMP/site-src" && zip -X -q -r "$OUT_DIR/$NAME" . -x 'node_modules/*' '.git/*' )

BYTES=$(wc -c < "$OUT_DIR/$NAME" | tr -d ' ')
[ "$BYTES" -gt 1000000 ] || {
  echo "pack-cortex-source: the zip is $BYTES bytes, which is not a complete source tree - refusing it" >&2
  exit 1
}

echo "$OUT_DIR/$NAME"
echo "bytes: $BYTES"
echo "sha256: $(shasum -a 256 "$OUT_DIR/$NAME" | cut -d' ' -f1)"
echo "files: $(unzip -l "$OUT_DIR/$NAME" | tail -1 | awk '{print $2}')"
