#!/bin/bash
# wsfix.sh [extra wsfix-test.mjs flags] - does the files column survive its own actions?
#
# Serves the app, starts a headless browser with a fresh profile, and drives the workspace panel the way a thumb does:
# open the files column, press «ملف جديد», and look at the naming field. The browser and the server come from
# browser-run.sh, the same launcher boxes.sh uses, so there is one place that knows how to start them. The test takes
# its url as its first argument, which is why the command is wrapped rather than called directly.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
exec "$HERE/browser-run.sh" bash -c 'node "$0" "$BROWSER_URL" "$@"' "$HERE/wsfix-test.mjs" "$@"
