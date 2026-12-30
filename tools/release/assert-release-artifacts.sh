#!/usr/bin/env bash
# A VERSION DOES NOT SHIP WITHOUT ITS CHANGELOG AND ITS COMPLETE ZIP, ON ANY PATH THAT SHIPS IT.
#
# The check existed and had no seat: release-artifacts.mjs refused CORTEX 5.162.44 for a missing changelog and
# a missing zip at 11:01Z, and the release had published at 07:55Z. A check that runs after the publish is a
# post-mortem. This is the one command every publishing path calls, before it publishes: it packs the zip, then
# refuses unless both artifacts exist.
#
# Usage:
#   tools/release/assert-release-artifacts.sh <tree> <out-dir> [--zip-prefix CORTEX] [--version V]
#   tools/release/assert-release-artifacts.sh cortex/site-src "$RUNNER_TEMP/artifacts"
#
# --plant is for the proof runs, and for nothing else: no-changelog moves the entry aside, no-zip skips packing.
# A planted run must fail here, and every caller refuses to publish when it is planted.
set -uo pipefail
TREE="${1:?tree}"; OUT="${2:?out dir}"; shift 2
PREFIX="CORTEX"; VERSION=""; PLANT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --zip-prefix) PREFIX="$2"; shift 2;;
    --version) VERSION="$2"; shift 2;;
    --plant) PLANT="$2"; shift 2;;
    *) echo "unknown argument: $1"; exit 2;;
  esac
done
mkdir -p "$OUT"
[ -n "$VERSION" ] || VERSION=$(node -p "require('./$TREE/package.json').version")
echo "release artifacts: $TREE at $VERSION, prefix $PREFIX"
case "$PLANT" in
  no-changelog)
    echo "PLANT: moving $TREE/CHANGELOG-v${VERSION}.md aside, so this release has no changelog"
    mv "$TREE/CHANGELOG-v${VERSION}.md" "$OUT/planted-changelog.md" ;;
  no-zip)
    echo "PLANT: the zip is deliberately not packed" ;;
  "") node tools/release/pack-source.mjs --tree "$TREE" --out "$OUT" --zip-prefix "$PREFIX" --version "$VERSION" ;;
  *) echo "unknown plant: $PLANT"; exit 2;;
esac
node tools/release/release-artifacts.mjs --tree "$TREE" --dir "$OUT" --version "$VERSION" --zip-prefix "$PREFIX"
