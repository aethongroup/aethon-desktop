#!/usr/bin/env bash
# Run wrangler at the fleet pin, after asserting the node floor that pin declares.
#
# usage: wrangler3.sh <wrangler args...>
# The version comes from tools/release/wrangler.env - the one place it is named. This script exists
# so a workflow never spells a wrangler version itself: a bump is one line there, not thirty files here.
# Exit 3 is the could-not-run class: the instrument is the runner's node or this file, not the site.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
ENVF="$HERE/wrangler.env"
if [ ! -r "$ENVF" ]; then
  echo "COULD NOT LOOK: $ENVF is missing, so the pinned wrangler version is unknown and nothing was run."
  exit 3
fi
# shellcheck disable=SC1090
. "$ENVF"
VERSION="${WRANGLER3_VERSION:-}"; FLOOR="${WRANGLER3_NODE_FLOOR:-}"
if [ -z "$VERSION" ] || [ -z "$FLOOR" ]; then
  echo "COULD NOT LOOK: $ENVF names no WRANGLER3_VERSION or no WRANGLER3_NODE_FLOOR, so the pin is"
  echo "      incomplete and nothing was run. A tool with no named floor cannot be checked."
  exit 3
fi
bash "$HERE/toolchain-floor.sh" --node-floor "$FLOOR" --tool "wrangler@$VERSION" || exit 3
exec npx --yes "wrangler@$VERSION" "$@"
