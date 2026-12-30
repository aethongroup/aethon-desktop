#!/usr/bin/env bash
# The bundler versions a build actually used, printed so a byte comparison can be read back to the tools that made it.
#
# A COMPARISON THAT DOES NOT NAME ITS INSTRUMENTS CANNOT BE ACTED ON. dl-worker-readback compares the live script with a
# bundle this tree builds and says DIFFER with two hashes - and on 2026-12-30 those hashes differed by 66 bytes with a
# blank line in one and not the other, which is the shape of two bundlers rather than of two sources. Neither side
# printed which wrangler or which esbuild produced its bytes, so the one fact that would settle it was not in the log.
#
# usage: wrangler-versions.sh [--pin]
#   --pin   assert the pinned version (tools/release/wrangler.env) is what runs, and exit 3 if it is not
#
# Exit 3 is could-not-run: a version that cannot be read is not a version that matches.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$HERE/wrangler.env" 2>/dev/null || { echo "COULD-NOT-RUN: $HERE/wrangler.env is missing, so no version is pinned"; exit 3; }
PIN="${WRANGLER3_VERSION:-}"
[ -n "$PIN" ] || { echo "COULD-NOT-RUN: wrangler.env names no WRANGLER3_VERSION"; exit 3; }

GOT=$(npx --yes "wrangler@$PIN" --version 2>/dev/null | tail -1 | tr -d '\r')
echo "wrangler: ${GOT:-unreadable} (pin ${PIN})"

# ESBUILD IS THE THING THAT FORMATS THE BYTES, and wrangler depends on it rather than bundling it. npx installs the
# package into its own cache, so the version is read from there rather than from this repository, which carries none.
CACHE=$(npm config get cache 2>/dev/null || echo "${HOME:-/root}/.npm")
EB=""
for f in "$CACHE"/_npx/*/node_modules/esbuild/package.json; do
  [ -f "$f" ] || continue
  V=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("version",""))' "$f" 2>/dev/null || true)
  [ -n "$V" ] && EB="$V"
done
echo "esbuild:  ${EB:-unresolved from the npx cache}"

if [ "${1:-}" = "--pin" ] && [ "${GOT:-}" != "$PIN" ]; then
  echo "COULD-NOT-RUN: wrangler ran as ${GOT:-nothing} and the pin is $PIN, so these bytes were not made by the pinned tool"
  exit 3
fi
exit 0
