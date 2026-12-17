#!/usr/bin/env bash
# Does a deployed Pages site answer an API path as an API, or with the shell HTML?
#
# Deploying a Pages site from the repository root uploads the static files and no Functions bundle, and
# the site then answers /api/* with index.html: a 200, alive-looking, wrong, and no error anywhere. Seen
# twice on 2026-12-08/09 in different products. One request per deploy closes the class, because the
# shape of the wrong answer is unmistakable - it is the page, not data.
#
# The check does not trust the status code and does not trust the content-type alone: a misconfigured
# site can serve the shell as application/json. It fails on a 5xx, on a text/html content-type, and on a
# body whose opening bytes are an HTML document.
#
# The control route, added 2026-12-13: a 404 from a missing Functions bundle and a 404 from an
# account-wide Functions outage are the same bytes. On 2026-12-13 the account's Functions stopped
# answering - the control route cortex-datum.pages.dev/api/health answered its site's HTML - and this
# check read that as "the deploy carried no bundle" and redded ORION's deploy, which had uploaded its
# bundle ten lines earlier and whose 966 files were byte-identical on production. So when the target
# does not answer as data, one request goes to an independent route on the same account. If that route
# is not answering as data either, the account is the reason and nothing about the deployment was
# measured: COULD NOT MEASURE, exit 3, naming the account and printing both readings. The target is
# graded normally once the account answers as data, and a pass never consults the control at all - a
# deploy whose own path answered as data needs no alibi.
#
# usage: assert-pages-api.sh <base-url> <api-path> [--expect-json] [--control <url>] [--no-control]
#        assert-pages-api.sh --self-test
# exit:  0 the path answered as data | 1 it did not | 3 could not measure (account down, throttle, no
#        curl) - 3 is never a pass and never a verdict on the deployment.
set -euo pipefail

# --self-test: the states this gate has to tell apart, planted on local servers. The one that matters is
# the second case - an account that answers its own HTML must not be readable as a missing bundle - and
# the third proves the control is never consulted for a pass, so a healthy deploy cannot be made
# unmeasurable by an unhealthy control.
run_self_test() {
  command -v python3 >/dev/null 2>&1 || { echo "self-test: no python3, so the planted states cannot be served and this is unmeasured, not a pass"; exit 3; }
  local tmp; tmp=$(mktemp -d)
  cat > "$tmp/serve.py" <<'PY'
import http.server, socketserver, sys, json
mode = sys.argv[2]; port = int(sys.argv[1])
hits = []
HTML = b'<!doctype html><html><body>not found</body></html>'
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, ctype, body):
        self.send_response(code); self.send_header('content-type', ctype)
        self.send_header('content-length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        p = self.path.split('?')[0]
        if p == '/api/health' and mode == 'up': return self.send(200, 'application/json', json.dumps({"ok": 1}).encode())
        if p == '/probe' and mode == 'data':    return self.send(200, 'application/json', b'{"ok":1}')
        if p == '/probe' and mode == 'flip':
            hits.append(1)
            if len(hits) > 1: return self.send(200, 'application/json', b'{"ok":1}')
            return self.send(404, 'text/html; charset=utf-8', HTML)
        if p == '/txt':                         return self.send(200, 'text/plain', b'ok')
        if p == '/err':                         return self.send(500, 'text/html', HTML)
        return self.send(404, 'text/html; charset=utf-8', HTML)
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('127.0.0.1', port), H) as s: s.serve_forever()
PY
  # The retry window is real in a run and must not make the planted cases take two minutes each, so the
  # self-test asks for the same loop with no delay and three attempts. A case that never answers as data
  # still has to come back FAIL, which is what keeps the retry from swallowing a real failure.
  ASSERT_PAGES_API_ATTEMPTS=3 ASSERT_PAGES_API_DELAY=0
  export ASSERT_PAGES_API_ATTEMPTS ASSERT_PAGES_API_DELAY
  local p1 p2 p3 p4
  free_port() { python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()'; }
  local UP DOWN DATA FLIP; UP=$(free_port); DOWN=$(free_port); DATA=$(free_port); FLIP=$(free_port)
  python3 "$tmp/serve.py" "$UP" up & p1=$!
  python3 "$tmp/serve.py" "$DOWN" down & p2=$!
  python3 "$tmp/serve.py" "$DATA" data & p3=$!
  python3 "$tmp/serve.py" "$FLIP" flip & p4=$!
  # cleanup only: the servers may have exited already, and a failing kill here must not decide the run
  cleanup() { kill $p1 $p2 $p3 $p4 2>/dev/null; :; rm -rf "$tmp"; }
  trap cleanup EXIT
  local i
  for i in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:$UP/api/health" && break; sleep 0.1; done
  local fails=0 got want name out
  check() {
    name=$1; want=$2; shift 2
    got=0; out=$(bash "$0" "$@" 2>&1) || got=$?
    if [ "$got" = "$want" ]; then echo "PASS self-test: $name (exit $got)"; else
      echo "FAIL self-test: $name - expected exit $want, got $got"; printf '%s\n' "$out" | sed 's/^/    /'; fails=$((fails+1)); fi
  }
  check "a target serving HTML while the account answers as data is a FAIL" 1 "http://127.0.0.1:$UP" /probe --control "http://127.0.0.1:$UP/api/health"
  check "a target serving HTML while the account is down is a COULD NOT MEASURE, not a FAIL" 3 "http://127.0.0.1:$DOWN" /probe --control "http://127.0.0.1:$DOWN/api/health"
  check "a target answering as data passes without consulting the control at all" 0 "http://127.0.0.1:$DATA" /probe --control "http://127.0.0.1:$DOWN/api/health"
  check "a control that is the target's own URL does not launder a real failure" 1 "http://127.0.0.1:$DOWN" /probe --control "http://127.0.0.1:$DOWN/probe"
  check "a target answering 5xx while the account answers as data is a FAIL" 1 "http://127.0.0.1:$UP" /err --control "http://127.0.0.1:$UP/api/health"
  check "--expect-json still refuses a 200 text/plain body" 1 "http://127.0.0.1:$UP" /txt --expect-json --control "http://127.0.0.1:$UP/api/health"
  # the could-not-measure sentence has to carry what it measured, or the next reader cannot tell a guess
  out=$(bash "$0" "http://127.0.0.1:$DOWN" /probe --control "http://127.0.0.1:$DOWN/api/health" 2>&1) || :
  case "$out" in
    *"CANNOT MEASURE"*"content-type"*"bytes"*) echo "PASS self-test: the could-not-measure names its measurements" ;;
    *) echo "FAIL self-test: the could-not-measure sentence does not print what it measured"; printf '%s\n' "$out" | sed 's/^/    /'; fails=$((fails+1)) ;;
  esac
  # The refusal has to fire, or the requirement is a sentence. Unset here on purpose, and pointed at a file
  # with no control entry, because the route now lives in tools/ci/surfaces.json: a runner that happened to
  # export the variable, or a reader that quietly fell back to the repo's entry, would otherwise make this case
  # pass without the code that matters.
  got=0; out=$(env -u ASSERT_PAGES_API_CONTROL ASSERT_PAGES_API_CONTROL_FILE=/dev/null bash "$0" "http://127.0.0.1:$DATA" /probe 2>&1) || got=$?
  if [ "$got" = 3 ]; then
    case "$out" in
      *ASSERT_PAGES_API_CONTROL*) echo "PASS self-test: no control declared is a COULD NOT RUN that names the variable (exit 3)" ;;
      *) echo "FAIL self-test: the refusal did not name ASSERT_PAGES_API_CONTROL, so the reader cannot act on it"; printf '%s\n' "$out" | sed 's/^/    /'; fails=$((fails+1)) ;;
    esac
  else echo "FAIL self-test: no control declared exited $got, expected 3"; printf '%s\n' "$out" | sed 's/^/    /'; fails=$((fails+1)); fi
  # and the explicit opt-out still grades the path, so a lane with no second route is not blocked
  check "--no-control grades the path alone instead of refusing" 0 "http://127.0.0.1:$DATA" /probe --no-control
  # THE CASE THIS RETRY EXISTS FOR. A Functions bundle attaches a few seconds after the deployment document
  # appears, so the first reading after an upload can be the shell's 404 while the second is data. Measured
  # 2026-12-17 on orion-web run 49973367109: 404 text/html 13 seconds after the upload, 200 JSON a minute
  # later, with the bundle named in the upload log.
  check "a first reading that is not data and a second that is is a pass" 0 "http://127.0.0.1:$FLIP" /probe --control "http://127.0.0.1:$UP/api/health"
  # and the same retry must not rescue a target that never answers as data: the HTML case above is that,
  # and it is checked again here with the retry window in force rather than beside it.
  check "a target that never answers as data still fails with the retry in force" 1 "http://127.0.0.1:$UP" /probe --control "http://127.0.0.1:$UP/api/health"
  if [ "$fails" -gt 0 ]; then echo "SELFTEST FAIL: $fails case(s)"; exit 1; fi
  echo "self-test: 9 cases, each state told apart from the others"
  exit 0
}

if [ "${1:-}" = "--self-test" ]; then
  run_self_test
fi

bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install curl \
  || { echo "CANNOT MEASURE: this gate cannot measure anything without curl, and that is not a verdict on the site"; exit 3; }

BASE=${1:?usage: assert-pages-api.sh <base-url> <api-path> [--expect-json] [--control <url>] [--no-control]}
APIPATH=${2:?usage: assert-pages-api.sh <base-url> <api-path> [--expect-json] [--control <url>] [--no-control]}
shift 2
EXPECT_JSON=""
# An independent route on the same account: if this one cannot answer as data, no Function on the
# account can, and the target's HTML says nothing about the deployment.
#
# Where the route lives, decided 2026-12-16: in the repository, not in the account's settings. It was a
# repository variable only, and the consequence was a gate that could not run at all until a person typed a
# value into a settings page - the same defect as a hand-stamped id one level up, because a value the fleet
# cannot work without should be reviewable in a diff. tools/ci/surfaces.json carries it under "control", with
# the reason beside it; ASSERT_PAGES_API_CONTROL stays as the override for a run that needs a different control,
# and ASSERT_PAGES_API_CONTROL_FILE as the way a test can point the reader at a file with no entry. A caller that
# genuinely has no independent route says so with --no-control and loses the distinction.
CONTROL_FILE="${ASSERT_PAGES_API_CONTROL_FILE:-$(dirname "$0")/../ci/surfaces.json}"
if [ -z "${ASSERT_PAGES_API_CONTROL:-}" ] && [ -f "$CONTROL_FILE" ]; then
  ASSERT_PAGES_API_CONTROL=$(python3 - "$CONTROL_FILE" <<'PYCONTROL' 2>/dev/null
import json, sys
try:
    d = json.load(open(sys.argv[1], encoding="utf-8"))
    print(((d.get("control") or {}).get("route") or "").strip())
except Exception:
    print("")
PYCONTROL
)
fi
CONTROL="${ASSERT_PAGES_API_CONTROL:-}"
NO_CONTROL=0
while [ $# -gt 0 ]; do
  case "$1" in
    --expect-json) EXPECT_JSON="--expect-json" ;;
    --control) CONTROL=${2:?--control needs a URL}; shift ;;
    --no-control) CONTROL=""; NO_CONTROL=1 ;;
    *) echo "usage: assert-pages-api.sh <base-url> <api-path> [--expect-json] [--control <url>] [--no-control]" >&2; exit 3 ;;
  esac
  shift
done
# The control is not optional machinery: without it a 404 or an HTML page from the target cannot be
# told apart from the same bytes served by an account-wide outage, and this gate would grade the first
# as a red on the deployment. Refuse instead of guessing, and name the variable so the reader knows
# what to set.
if [ -z "$CONTROL" ] && [ "$NO_CONTROL" = 0 ]; then
  echo "COULD-NOT-RUN: no control route was read - tools/ci/surfaces.json has no control.route (or the file is not there, or ASSERT_PAGES_API_CONTROL overrides it with something empty), and without an independent route on the same account this gate cannot tell an account-wide outage from a missing Functions bundle: the target's 404 or HTML page is the same bytes either way. Put the route in tools/ci/surfaces.json under control.route with the reason beside it, or pass --control <url>, or pass --no-control to grade the path alone and accept that it cannot make that distinction." >&2
  exit 3
fi
URL="${BASE%/}/${APIPATH#/}"
hdr=$(mktemp); body=$(mktemp)
trap 'rm -f "$hdr" "$body"' EXIT
# Redirects are followed, and the body that is judged is the one at the end of the chain. The mirror
# answers /version/* and /sha256/* with a 302 to the Worker on purpose - it stopped being a second source
# of truth on 2026-12-11 - so a check that refused a 302 was asserting the thing that had just been
# decided against. What this gate cares about is unchanged: the path ends somewhere that answers data,
# not the shell page. On 2026-12-11 a 302 with a 78-byte text/plain body was reported as "the API path
# did not return JSON", which named a content problem where the answer was a deliberate redirect.
# One probe, so a throttle can be retried without a second copy of this block drifting from the first,
# and it takes the URL to read, so the control route is read by this same code and cannot drift from it.
code=""; ctype=""; bytes=0; head512=""
probe() {
local purl=$1
res=$(curl -sS -L --max-redirs 5 -D "$hdr" -o "$body" -w '%{http_code} %{num_redirects} %{url_effective}' --retry 3 --retry-all-errors "$purl" 2>/dev/null) || res="000 0 $purl"
code=$(printf '%s' "$res" | cut -d' ' -f1)
hops=$(printf '%s' "$res" | cut -d' ' -f2)
final=$(printf '%s' "$res" | cut -d' ' -f3-)
# curl prints its -w string even when the transfer failed, so `|| echo 000` appended a second 000 and the
# sentinel below never matched: an unreachable site was reported as "did not return JSON" and sent the
# next reader after a content-type problem that did not exist. The code is assigned once, and empty means
# the same thing as 000.
# defaulted-input-ok: 000 is curl's own failure sentinel, not a measurement, and the next statement
# below fails the run when it appears - nothing compares 000 as if it were an HTTP status.
code=${code:-000}
# no-fail: a response with no content-type header is a fact to report as 'none', not a failed read
ctype=$(grep -i '^content-type:' "$hdr" 2>/dev/null | tail -1 | tr -d '\r' | sed 's/^[^:]*:[[:space:]]*//' || true)
bytes=$(stat -c%s "$body" 2>/dev/null || echo 0)
head512=$(head -c 512 "$body" 2>/dev/null | tr -d '\000' || true)
if [ "${hops:-0}" -gt 0 ]; then echo "  $purl -> $code after $hops redirect(s), landing on ${final:-?}"; else echo "  $purl -> $code"; fi
echo "    content-type '${ctype:-none}', $bytes bytes"
}

# Does this reading look like data, or like the site's own page? The same tests the target is judged by,
# applied to the control, so a control serving HTML cannot pass as evidence that the account is healthy.
answers_as_data() {
  case "$1" in 2*) ;; *) return 1 ;; esac
  case "$2" in *text/html*|*text/xhtml*) return 1 ;; esac
  printf '%s' "$3" | grep -qiE '<!doctype[[:space:]]+html|<html[ >]' && return 1
  return 0
}

# A FUNCTIONS BUNDLE ATTACHES A FEW SECONDS AFTER THE DEPLOYMENT DOCUMENT APPEARS, so the first reading of a
# fresh deployment can be the shell page's 404 while the bundle is still landing. Measured 2026-12-17 on
# orion-web run 49973367109: the probe ran 13 seconds after the upload, the upload log named the bundle
# ("Uploading Functions bundle"), /api/probe answered 404 text/html, and the same URL answered 200 JSON a
# minute later. So a reading that is not data is taken again over a bounded window - the same shape
# verify-live already uses for the old bytes still being served - and the grade afterwards is unchanged: a
# deployment that still answers the shell page when the window closes is a FAIL, and the control decides
# whether that FAIL is about the deployment or about the account. A 429 is left to its own retry below,
# because a throttle is a different fact and it is answered with a different sentence.
probe "$URL"
t_code=$code; t_ctype=$ctype; t_bytes=$bytes; t_head=$head512
if ! answers_as_data "$t_code" "$t_ctype" "$t_head" && [ "$t_code" != "429" ]; then
  RETRY_ATTEMPTS=${ASSERT_PAGES_API_ATTEMPTS:-8}
  RETRY_DELAY=${ASSERT_PAGES_API_DELAY:-15}
  for attempt in $(seq 1 "$RETRY_ATTEMPTS"); do
    echo "  retry $attempt of $RETRY_ATTEMPTS: $t_code with '${t_ctype:-none}' is not data yet, and a Functions bundle attaches a few seconds after the deployment document appears"
    sleep "$RETRY_DELAY"
    probe "$URL"
    t_code=$code; t_ctype=$ctype; t_bytes=$bytes; t_head=$head512
    answers_as_data "$t_code" "$t_ctype" "$t_head" && break
  done
fi
# A throttle is not a verdict. On 2026-12-13 run 49107684772 this gate read the Worker host's 429
# page - HTML, because Cloudflare throttles the client and sends its own page - as "the API path
# answered with HTML, which is the shell page standing in for data", and redded a deploy that was
# fine. Cloudflare throttles per client, so the retry is short and the last word is
# COULD-NOT-MEASURE (3), not FAIL (1): nothing about the deployment was measured here.
if [ "$t_code" = "429" ]; then
  for attempt in 1 2 3; do
    sleep $((attempt * 5))
    echo "  retry $attempt: 429 is a throttle, not an answer about the deploy"
    probe "$URL"
    t_code=$code; t_ctype=$ctype; t_bytes=$bytes; t_head=$head512
    [ "$t_code" = "429" ] || break
  done
fi
if [ "$t_code" = "429" ]; then
  echo "CANNOT MEASURE: $URL answered 429 on four attempts, so whether this deployment serves data at that path was not measured. Cloudflare throttles the Worker host per client and answers with an HTML page; calling that the shell page would blame the deploy for the throttle."
  exit 3
fi

# The verdict the target alone supports, as a reason and a code. It is not printed here, because
# whether that reason is a failure or a could-not-measure depends on the control route below.
verdict() {
if [ "$t_code" = "000" ]; then echo "the site did not answer at all, so nothing about its API was measured"; return 1; fi
case "$t_code" in
  5*) echo "the API path answered $t_code, so the site is up but the path behind it is not"; return 1 ;;
  404) echo "the API path answered 404 ($t_ctype). On a site whose Functions bundle should serve it, a 404 means the deploy carried no bundle or uploaded the wrong directory"; return 1 ;;
esac
case "$t_ctype" in *text/html*|*text/xhtml*) echo "the API path answered with HTML ($t_ctype), which is the shell page standing in for data - the deploy carried no Functions bundle, or the wrong directory was uploaded"; return 1 ;; esac
if printf '%s' "$t_head" | grep -qiE '<!doctype[[:space:]]+html|<html[ >]'; then
  echo "the API path returned an HTML document (${t_ctype:-no content-type}), which is the shell page standing in for data"; return 1
fi
if [ "$EXPECT_JSON" = "--expect-json" ]; then
  printf '%s' "$t_head" | grep -qE '^[[:space:]]*[\[{]' || { echo "the API path did not return JSON, so this is not the feed"; return 1; }
fi
return 0
}

rc=0
reason=$(verdict) || rc=$?
if [ "$rc" = 0 ]; then
  echo "PASS: $URL answers as data, not as the shell page"
  exit 0
fi

# The target does not answer as data. Is that the deployment, or the account? One request to an
# independent route on the same account answers that, and this is the only question asked of it.
if [ -n "$CONTROL" ] && [ "${CONTROL%/}" = "${URL%/}" ]; then
  echo "  control: the control route is this same URL ($CONTROL), so there is no independent route here to tell an account outage from a missing bundle; grading the path itself"
  CONTROL=""
fi
if [ -n "$CONTROL" ]; then
  echo "  control (an independent route on the same account, read because the target did not answer as data):"
  probe "$CONTROL"
  if ! answers_as_data "$code" "$ctype" "$head512"; then
    echo "CANNOT MEASURE: the account is not running Pages Functions, so this is not a verdict on the deployment. The control route $CONTROL answered $code with content-type '${ctype:-none}', $bytes bytes, so the account answers every Function with its site's page, and a 404 or an HTML page from an account-wide outage is the same bytes as one from a missing bundle. What was measured here: $URL -> $t_code, content-type '${t_ctype:-none}', $t_bytes bytes. Grade this again once the account answers as data."
    exit 3
  fi
  echo "  control answers as data ($code, '${ctype:-none}', $bytes bytes), so the account is up and the target's answer is the deployment's"
fi
echo "FAIL: $reason"
exit 1
