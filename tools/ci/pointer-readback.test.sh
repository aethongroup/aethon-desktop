#!/usr/bin/env bash
# The retry's three behaviours, driven by a fake host and a stub gh, in seconds.
#
# THE CASES ARE THE POINT. The retry in tools/ci/pointer-readback.sh has three behaviours a real run can only show
# by waiting for a release to go wrong: it asks twice, it dispatches exactly once between the two asks, and it
# never asks a third time. Waiting for a fault is not a proof plan, so the host is faked here and the dispatch is
# a stub that records itself.
#
# Case 1: the host already names the release - no retry, no dispatch.
# Case 2: the host flips only after the retry - one dispatch, and the SECOND read is the one that passes.
# Case 3: the host never flips - one dispatch, then a failure. Not two dispatches: that is what stops a retry
#         becoming a loop.
set -uo pipefail
cd "$(dirname "$0")/../.."
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin"

cat > "$TMP/bin/gh" <<'STUB'
#!/usr/bin/env bash
echo "$*" >> "$GH_LOG"
exit 0
STUB
chmod +x "$TMP/bin/gh"

cat > "$TMP/host.mjs" <<'JS'
import http from 'node:http';
const [port, flipAfter] = process.argv.slice(2).map(Number);
const start = Date.now();
http.createServer((req, res) => {
  const flipped = flipAfter >= 0 && (Date.now() - start) / 1000 >= flipAfter;
  const body = flipped
    ? { versionName: '1.5.339', versionCode: 10839, size: 7264010, sha256: 'a'.repeat(64) }
    : { versionName: '1.5.338', versionCode: 10838, size: 7263523, sha256: 'b'.repeat(64) };
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}).listen(port, '127.0.0.1');
JS

bad=0
case_run () { # name port flip window want_exit want_dispatches
  local name="$1" port="$2" flip="$3" win="$4" want_exit="$5" want_disp="$6"
  export GH_LOG="$TMP/dispatches-$port.log"
  : > "$GH_LOG"
  node "$TMP/host.mjs" "$port" "$flip" >/dev/null 2>&1 &
  local hp=$!
  sleep 1
  PATH="$TMP/bin:$PATH" HOST="http://127.0.0.1:$port" WANT=1.5.339 VC=10839 WINDOW="$win" \
    bash tools/ci/pointer-readback.sh > "$TMP/out-$port.txt" 2>&1
  local rc=$?
  local disp; disp=$(wc -l < "$GH_LOG" | tr -d ' ')
  kill $hp 2>/dev/null; wait $hp 2>/dev/null
  if [ "$rc" = "$want_exit" ] && [ "$disp" = "$want_disp" ]; then
    echo "ok    $name: exit $rc, $disp dispatch(es)"
  else
    echo "FAIL  $name: exit $rc (want $want_exit), $disp dispatch(es) (want $want_disp)"
    sed 's/^/        /' "$TMP/out-$port.txt"
    bad=$((bad + 1))
  fi
}

case_run "the host already names the release"      9311 0  3 0 0
case_run "the host flips after the retry"          9312 4  3 0 1
case_run "the host never flips, and there is no third attempt" 9313 -1 2 1 1

if [ "$bad" -eq 0 ]; then echo "self-test: 3 cases hold"; exit 0; fi
echo "self-test: $bad of 3 cases do not hold"
exit 1
