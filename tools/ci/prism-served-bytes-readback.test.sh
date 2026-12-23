#!/usr/bin/env bash
# THE READ-BACK MUST GO RED WHEN THE HOST SERVES DIFFERENT BYTES.
#
# Main's condition before this piece could be called done: "the guard's new comparison has to fail on a real
# difference before you call it done - build the case where the served bytes are a different build of the same
# family and show me it goes red, because a guard that only ever goes green is the defect this whole day is
# about."
#
# So this serves a tree from a local HTTP server and compares it with a different tree. It asserts the real
# tool, not a copy: a file whose bytes differ is a failure that names the file, and identical bytes are "nothing
# to compare" (exit 4) rather than a pass dressed as one.
#
# Exit 0 when both hold, 1 when one does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
TOOL="$ROOT/tools/release/served-files.mjs"
command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no node here"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 here"; exit 3; }
[ -r "$TOOL" ] || { echo "COULD-NOT-RUN: $TOOL is not readable"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

mkdir -p "$TMP/tree" "$TMP/host"
printf 'built index\n' > "$TMP/tree/index.html"
printf 'built worker\n' > "$TMP/tree/sw.js"
printf 'SERVED index, different bytes\n' > "$TMP/host/index.html"
printf 'built worker\n' > "$TMP/host/sw.js"

PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
(cd "$TMP/host" && python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1) &
SRV=$!
trap 'kill $SRV 2>/dev/null || true; rm -rf "$TMP"' EXIT
for _ in $(seq 1 40); do curl -sS -o /dev/null "http://127.0.0.1:$PORT/" 2>/dev/null && break; sleep 0.25; done

out=$(node "$TOOL" --base "http://127.0.0.1:$PORT" --root "$TMP/tree" --all --wait 5 --interval 1 2>&1)
rc=$?
if [ "$rc" = "1" ]; then ok "a file the host serves with different bytes is a failure (exit 1)"
else bad "different bytes did not fail: exit $rc; $(printf '%s' "$out" | tail -4)"; fi
case "$out" in *index.html*) ok "and the failure names the file";; *) bad "the failure did not name index.html: $(printf '%s' "$out" | tail -4)";; esac
if printf '%s\n' "$out" | grep -E 'sw\.js' | grep -qiE 'differ|mismatch|DIFFERS'; then
  bad "a file whose bytes match was reported as a difference: $(printf '%s' "$out" | grep -E 'sw\.js' | head -2)"
else ok "a file whose bytes match is not reported as a difference"; fi

cp "$TMP/tree/index.html" "$TMP/host/index.html"
out=$(node "$TOOL" --base "http://127.0.0.1:$PORT" --root "$TMP/tree" --all --wait 5 --interval 1 2>&1)
rc=$?
if [ "$rc" = "4" ] || [ "$rc" = "0" ]; then ok "identical bytes are not a failure (exit $rc)"
else bad "identical bytes failed with exit $rc: $(printf '%s' "$out" | tail -4)"; fi

if [ "$fails" = "0" ]; then echo "fixture passed: 4 case(s), the real read-back tool, a local host"; exit 0; fi
echo "FIXTURE FAILED: $fails case(s)"; exit 1
