#!/usr/bin/env bash
# Assert the runtime this step will actually use clears the floor its tool declares.
#
# A tool that refuses to start is not a build that is wrong, and a red run that shows the tool's own
# refusal reads exactly like a red build. Measured 2026-12-22: datumhq-deploy ran `npx wrangler@4`
# on a runner pinned to node 20 and wrangler answered "Wrangler requires at least Node.js v22.12.0.
# You are using v20.20.2" - the site's own gates had all passed above it, and the run said nothing
# about a toolchain. So the floor is asserted here, before the tool runs, with a named verdict.
#
# usage: toolchain-floor.sh --node-floor 22.12 --tool 'wrangler@4'
# exit 3 is the could-not-run class: the instrument is the runner's node, not the thing being built.
set -u
NODE_FLOOR=""; TOOL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --node-floor) NODE_FLOOR="${2:-}"; shift 2 ;;
    --tool)       TOOL="${2:-}";       shift 2 ;;
    *) echo "usage: toolchain-floor.sh --node-floor X.Y[.Z] --tool NAME"; exit 2 ;;
  esac
done
[ -n "$NODE_FLOOR" ] && [ -n "$TOOL" ] || { echo "usage: toolchain-floor.sh --node-floor X.Y[.Z] --tool NAME"; exit 2; }

if ! command -v node >/dev/null 2>&1; then
  echo "TOOLCHAIN BELOW FLOOR: $TOOL declares Node >= $NODE_FLOOR and this runner has no node on PATH,"
  echo "      so the tool cannot start. This is a fact about the runner, not about what is being built."
  exit 3
fi
NODE_PATH_RESOLVED=$(command -v node)
have=$(node -p 'process.versions.node' 2>/dev/null) || have=""
if [ -z "$have" ]; then
  echo "TOOLCHAIN BELOW FLOOR: $TOOL declares Node >= $NODE_FLOOR and the node at $NODE_PATH_RESOLVED"
  echo "      would not report its version, so the floor cannot be checked. The instrument is the node"
  echo "      on PATH; a tool refusing after this point would be indistinguishable from a bad build."
  exit 3
fi
# NO COMMENT INSIDE THE AWK PROGRAM, AND NO APOSTROPHE ANYWHERE IN IT. The program is a single-quoted shell
# string, so one apostrophe in a comment ends the string early and awk is handed a fragment: measured 2026-12-30 on
# lucid-web deploy run 52662977908, where the comment read "the adapter's code", awk answered "source files /
# command-line arguments must contain complete functions or rules", this script reported TOOLCHAIN BELOW FLOOR
# about node v22.24.0 clearing a 22.12.0 floor, and a site went a cut stale with nothing on the run page.
if ! awk -v h="$have" -v n="$NODE_FLOOR" 'BEGIN{
      split(h,a,"."); split(n,b,".");
      for (i=1;i<=3;i++){ x=a[i]+0; y=b[i]+0; if (x>y) exit 0; if (x<y) exit 1 }
      exit 0 }'; then
  echo "TOOLCHAIN BELOW FLOOR: $TOOL declares Node >= $NODE_FLOOR; this runner resolves node v$have"
  echo "      at $NODE_PATH_RESOLVED. The tool will refuse when it starts, and that refusal is not a"
  echo "      finding about the build. Move the runner's node up, or pin a tool version whose floor it clears."
  # gate-exit-bypass: declared 2026-12-30 - this 3 is a could-not-measure about the RUNNER (no node above the
  # tool's floor), not a gate that was skipped: nothing below it claims the build was measured, and the sentence
  # above says the tool never started. Re-judge when the floor comparison stops being the only thing between a
  # missing toolchain and a green run.
  exit 3
fi
# STDERR, because this line is a status message and its callers capture stdout as data. Measured 2026-12-24:
# lucid-spend-report.sh read this sentence in front of wrangler's JSON and answered COULD-NOT-RUN - "Expecting
# value: line 1 column 1" - so a working query looked like a broken one. A diagnostic that lands in the stream
# the caller parses is the same defect as a log line that reads like a result.
echo "toolchain: node v$have at $NODE_PATH_RESOLVED clears the $TOOL floor of $NODE_FLOOR" >&2
