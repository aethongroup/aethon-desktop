#!/usr/bin/env bash
# The not-found verdict may answer PASS, LAG, FAIL or COULD-NOT-MEASURE - and each one must be distinguishable
# from the others by its exit code AND by its sentence.
#
# The cases drive the real tools/release/not-found-verdict.sh against local hosts, including the lag case: a
# host whose build id changes between the first read and the last, which is the deploy caught mid-rollout that
# produced the false red this classifier exists for. That case cannot be produced on demand against a real
# site, which is why it lives here rather than in a workflow that has to publish something to run.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
VERDICT="$ROOT/tools/release/not-found-verdict.sh"
TMP=$(mktemp -d)
SERVERS=""
cleanup() { for p in $SERVERS; do kill "$p" 2>/dev/null || true; done; rm -rf "$TMP"; }
trap cleanup EXIT
fails=0

cat > "$TMP/host.py" <<'PY'
import json, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
MODE = sys.argv[1]
N = 400
DATA = ["/nope-xyz.js", "/missing/app.js", "/api/nope", "/nope.json"]
seen = {"build": 0}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, ctype, body):
        self.send_response(code); self.send_header("content-type", ctype)
        self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        p = self.path.split("?")[0]
        if p == "/build.json":
            seen["build"] += 1
            if MODE == "nobuild":
                self.send(500, "text/plain", b"no"); return
            if MODE == "lag":
                bid = "aaa111" if seen["build"] == 1 else "bbb222"
            elif MODE == "wrong":
                bid = "ccc333"
            else:
                bid = "ddd444"
            self.send(200, "application/json", json.dumps({"build_id": bid, "bytes": N}).encode()); return
        if p in DATA:
            if MODE == "good":
                self.send(404, "application/json; charset=utf-8", json.dumps({"error": "not found"}).encode())
            else:
                self.send(200, "text/html; charset=utf-8", b"<!doctype html><html><body>the shell</body></html>")
            return
        self.send(200, "text/html; charset=utf-8", b"x" * N)
s = HTTPServer(("127.0.0.1", 0), H)
print(s.server_port, flush=True)
s.serve_forever()
PY

start() { # start <mode> -> sets PORT
  local mode=$1 log="$TMP/serve-$1.log"
  python3 "$TMP/host.py" "$mode" > "$log" 2>&1 &
  SERVERS="$SERVERS $!"
  for _ in $(seq 1 50); do
    PORT=$(head -1 "$log" 2>/dev/null)
    [ -n "$PORT" ] && return 0
    sleep 0.1
  done
  echo "fixture: the $mode host never printed a port"; return 1
}

# 1. A host that meets the contract: PASS, exit 0, and no failure sentence anywhere in it.
start good && PORT_GOOD=$PORT
out=$(bash "$VERDICT" --base "http://127.0.0.1:$PORT_GOOD" --deadline 4 --interval 1 --page /some-page --page-bytes 400 2>&1); rc=$?
[ $rc -eq 0 ] && printf '%s' "$out" | grep -q '^PASS: the contract held' && ! printf '%s' "$out" | grep -q '^FAIL:' \
  && echo "ok 1 - a host that answers data passes, exit 0" || { echo "FAIL 1 (rc=$rc): $out"; fails=$((fails+1)); }

# 2. THE LAG CASE: the contract never holds, and the host's build id moves between the first read and the last.
#    Exit 0, both ids named, and it says to read again - the false red that started this.
start lag && PORT_LAG=$PORT
out=$(bash "$VERDICT" --base "http://127.0.0.1:$PORT_LAG" --deadline 4 --interval 1 2>&1); rc=$?
[ $rc -eq 0 ] && printf '%s' "$out" | grep -q '^LAG:' && printf '%s' "$out" | grep -q 'aaa111' && printf '%s' "$out" | grep -q 'bbb222' \
  && printf '%s' "$out" | grep -q 'Read it again after the next deploy settles' && ! printf '%s' "$out" | grep -q '^FAIL:' \
  && echo "ok 2 - the site moved under the check: LAG, both ids, exit 0, not a failure" || { echo "FAIL 2 (rc=$rc): $out"; fails=$((fails+1)); }

# 3. THE SAME ID AND STILL WRONG: this is the deploy's own answer. Exit 1, the id named, and - the point of this
#    case - the sentence must not tell the reader to wait for a deploy that is not coming.
start wrong && PORT_WRONG=$PORT
out=$(bash "$VERDICT" --base "http://127.0.0.1:$PORT_WRONG" --deadline 4 --interval 1 2>&1); rc=$?
[ $rc -eq 1 ] && printf '%s' "$out" | grep -q '^FAIL:' && printf '%s' "$out" | grep -q 'ccc333' \
  && ! printf '%s' "$out" | grep -q 'Read it again' && printf '%s' "$out" | grep -q 'nothing to wait for' \
  && echo "ok 3 - one build id across the deadline: FAIL, exit 1, and it does not say to read again" || { echo "FAIL 3 (rc=$rc): $out"; fails=$((fails+1)); }

# 4. build.json does not answer: lag and broken cannot be told apart, so it says so. Exit 3, never a pass.
start nobuild && PORT_NOBUILD=$PORT
out=$(bash "$VERDICT" --base "http://127.0.0.1:$PORT_NOBUILD" --deadline 4 --interval 1 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-MEASURE' && printf '%s' "$out" | grep -q 'NOT MEASURED' \
  && ! printf '%s' "$out" | grep -q '^PASS' \
  && echo "ok 4 - an unreadable build.json is could-not-measure, exit 3, not a pass" || { echo "FAIL 4 (rc=$rc): $out"; fails=$((fails+1)); }

# 5. No --base at all: nothing was asked anything, so nothing is graded.
out=$(bash "$VERDICT" 2>&1); rc=$?
[ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-MEASURE' \
  && echo "ok 5 - no base is could-not-measure, exit 3" || { echo "FAIL 5 (rc=$rc): $out"; fails=$((fails+1)); }

[ $fails -eq 0 ] && echo "not-found-verdict: 5 case(s) ok" || { echo "not-found-verdict: $fails case(s) failed"; exit 1; }
