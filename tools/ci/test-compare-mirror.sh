#!/usr/bin/env bash
# The fixture for tools/release/compare-mirror.sh: a quota answer must come out unverified, never as drift
# and never as a pass.
#
# WHY THIS EXISTS. On 2026-12-22 run 3310 went red at this comparison with "one of the two hosts is not
# answering" while the mirror was answering 429 with a quota page - a sentence about the mirror that the step
# had not measured, and the sixth tool that day to grade a quota answer as a verdict. The step now reads the
# status. A step that only ever runs against a healthy fleet proves nothing about that, so this starts two
# stub hosts and shows all three outcomes.
#
#   A. both hosts refuse with 429            -> exit 3, "unverified, not drift"
#   B. one row refused, the other compared   -> exit 0, "UNVERIFIED: 1 row(s) unmeasured"
#   C. both hosts answer, different versions  -> exit 1, drift
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
script="$root/tools/release/compare-mirror.sh"
fail=0

command -v jq >/dev/null || { echo "SELFTEST FAIL: jq is not installed, so the comparison cannot be tested"; exit 1; }

tmpd=$(mktemp -d)
stub="$tmpd/stub.py"
cat > "$stub" <<'PY'
import http.server, json, socketserver, sys, threading

MODE = sys.argv[1]
BODY_OK = {"version": "0.8.57", "sha256": "a" * 64}

class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?")[0]
        product = path.split("/")[2] if path.count("/") >= 3 else ""
        if MODE == "quota" or (MODE == "mixed" and product != "redline"):
            body = b"<html><body>error 1027: you have exceeded your daily request quota</body></html>"
            self.send_response(429)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        doc = dict(BODY_OK)
        if MODE == "drift":
            doc["version"] = "0.8.56"
            doc["sha256"] = "b" * 64
        body = json.dumps(doc).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass

with socketserver.TCPServer(("127.0.0.1", 0), H) as srv:
    print(srv.server_address[1], flush=True)
    srv.serve_forever()
PY

start() {  # start <mode> -> sets PORT<n>
  python3 "$stub" "$1" > "$tmpd/port.$1.$RANDOM" 2>"$tmpd/err.$1" &
  echo $!
}

case_run() {  # case_run <label> <modeA> <modeB> <want_code> <want_text>
  label=$1; ma=$2; mb=$3; want=$4; text=$5
  pa_file="$tmpd/pa"; pb_file="$tmpd/pb"; rm -f "$pa_file" "$pb_file"
  python3 "$stub" "$ma" > "$pa_file" 2>"$tmpd/ea" & pid_a=$!
  python3 "$stub" "$mb" > "$pb_file" 2>"$tmpd/eb" & pid_b=$!
  for _ in $(seq 1 50); do [ -s "$pa_file" ] && [ -s "$pb_file" ] && break; sleep 0.1; done
  pa=$(head -1 "$pa_file"); pb=$(head -1 "$pb_file")
  if [ -z "$pa" ] || [ -z "$pb" ]; then
    echo "SELFTEST FAIL: $label - the stub hosts did not start"
    kill "$pid_a" "$pid_b" 2>/dev/null; fail=1; return
  fi
  out=$(DEPLOYED_AT="http://127.0.0.1:$pa" MIRROR="http://127.0.0.1:$pb" \
        COMPARE_RETRY_SLEEP=0 COMPARE_RETRIES=2 bash "$script" 2>&1)
  code=$?
  kill "$pid_a" "$pid_b" 2>/dev/null; wait "$pid_a" "$pid_b" 2>/dev/null
  if [ "$code" != "$want" ]; then
    echo "SELFTEST FAIL: $label - exited $code, wanted $want"
    printf '%s\n' "$out" | sed 's/^/    /'
    fail=1
  elif ! printf '%s' "$out" | grep -qF "$text"; then
    echo "SELFTEST FAIL: $label - exited $want but never said '$text'"
    printf '%s\n' "$out" | sed 's/^/    /'
    fail=1
  else
    echo "ok $label: exit $code, $(printf '%s' "$out" | grep -E 'COULD-NOT-MEASURE|UNVERIFIED|FAIL' | head -1)"
  fi
}

case_run "A both hosts refuse with 429"        quota quota 3 "unverified, not drift"
case_run "B one row refused, one compared"     ok    mixed 0 "UNVERIFIED: 1 row(s) unmeasured"
case_run "C the mirror really drifts"          ok    drift 1 "A mirror that drifts"

rm -rf "$tmpd"
if [ "$fail" != 0 ]; then
  echo "SELFTEST FAIL: the mirror comparison does not tell a quota answer from drift"
  exit 1
fi
echo "SELFTEST OK: a quota answer on both hosts is COULD-NOT-MEASURE (exit 3), one refused row among compared ones is UNVERIFIED with the count (exit 0), and a real version difference is drift (exit 1)"
