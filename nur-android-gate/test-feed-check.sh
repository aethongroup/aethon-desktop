#!/usr/bin/env bash
# The planted cases for feed-check.sh, run with the exit codes asserted mechanically.
#
# Why this is a script and not a list in a commit message (10 Dec): a case list is a proof that expires. It
# was true when it was run and nothing runs it again, so the next person to change feed-check.sh gets no
# warning and the codes drift back one edit at a time. The codes are the fleet's: 0 pass, 1 fail, 3 could
# not measure, 2 the input or the address is wrong. Every case below names the code it expects, and a case
# that returns a different one fails the run.
#
# No network: a little HTTP server on this machine plays the feed. Exit code 0 only when every case behaves
# as its line says.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
CHECK="$HERE/feed-check.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
FAILED=0
PASSED=0

# --- the feed this test serves -------------------------------------------------------------------------
mkdir -p "$TMP/site"
cat > "$TMP/site/server.py" <<'PY'
import http.server, json, os, socketserver, sys
ROOT = sys.argv[1]
FEED = {
    # product: (version, tag, file, sha)
    'alpha':  ('1.0.0', 'alpha-android-v1.0.0', 'ALPHA-1.0.0.apk', 'a' * 64),
    'moved':  ('2.0.0', 'moved-android-v2.0.0', 'MOVED-2.0.0.apk', 'b' * 64),
}
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?', 1)[0]
        parts = [p for p in path.split('/') if p]
        body = None
        # /version/<product>/android
        if len(parts) == 3 and parts[0] == 'version' and parts[2] == 'android':
            p = {'ident': 'alpha'}.get(parts[1], parts[1])
            if p in FEED:
                v, tag, f, sha = FEED[p]
                body = json.dumps({'product': p, 'os': 'android', 'version': v, 'tag': tag,
                                   'file': f, 'sha256': 'http://127.0.0.1:%d/sha/%s' % (PORT, f)}).encode()
        # /sha/<file>
        elif len(parts) == 2 and parts[0] == 'sha':
            for v, tag, f, sha in FEED.values():
                if f == parts[1]:
                    body = ('%s  %s\n' % (sha, f)).encode()
        self.send_response(200 if body else 404)
        self.send_header('Content-Type', 'application/json' if body else 'text/html')
        self.send_header('Content-Length', str(len(body or b'not found')))
        self.end_headers()
        self.wfile.write(body or b'not found')
    def log_message(self, *a):
        pass
class S(socketserver.TCPServer):
    allow_reuse_address = True
with S(('127.0.0.1', 0), H) as httpd:
    PORT = httpd.server_address[1]
    print(PORT, flush=True)
    httpd.serve_forever()
PY
python3 "$TMP/site/server.py" "$TMP/site" > "$TMP/port" 2>/dev/null &
SERVER=$!
trap 'kill $SERVER 2>/dev/null; rm -rf "$TMP"' EXIT
for _ in $(seq 1 50); do [ -s "$TMP/port" ] && break; sleep 0.1; done
PORT=$(head -1 "$TMP/port")
if [ -z "${PORT:-}" ]; then
  echo "FAIL the test's own feed server never started, so nothing here measured anything"
  exit 3
fi
FEED="http://127.0.0.1:$PORT"

# --- the table ----------------------------------------------------------------------------------------
cat > "$TMP/match.txt" <<EOF
# app|package|tag|asset|sha256
alpha|com.test.alpha|alpha-android-v1.0.0|ALPHA-1.0.0.apk|$(printf 'a%.0s' $(seq 1 64))
EOF
cat > "$TMP/moved.txt" <<EOF
alpha|com.test.alpha|alpha-android-v1.0.0|ALPHA-1.0.0.apk|$(printf 'a%.0s' $(seq 1 64))
moved|com.test.moved|moved-android-v1.0.0|MOVED-1.0.0.apk|$(printf 'b%.0s' $(seq 1 64))
EOF
cat > "$TMP/nothing.txt" <<EOF
ghost|com.test.ghost|ghost-android-v1.0.0|GHOST-1.0.0.apk|$(printf 'c%.0s' $(seq 1 64))
EOF
printf '# only comments\n' > "$TMP/empty.txt"

case_expect(){ # case_expect <name> <expected code> <env assignments...>
  local name="$1" want="$2"; shift 2
  local out rc
  out=$(env "$@" bash "$CHECK" 2>&1); rc=$?
  if [ "$rc" = "$want" ]; then
    PASSED=$((PASSED+1)); printf 'PASS %-52s exit %s\n' "$name" "$rc"
  else
    FAILED=$((FAILED+1)); printf 'FAIL %-52s expected exit %s, got %s\n' "$name" "$want" "$rc"
    printf '%s\n' "$out" | tail -4 | sed 's/^/     | /'
  fi
}

case_expect 'a feed that matches the table passes'            0 FEED="$FEED" MANIFEST="$TMP/match.txt"
case_expect 'a build that moved on the feed fails'            1 FEED="$FEED" MANIFEST="$TMP/moved.txt"
case_expect 'a table that names nothing the feed serves'      3 FEED="$FEED" MANIFEST="$TMP/nothing.txt"
case_expect 'FEED unset is a bad input, not a verdict'        2 MANIFEST="$TMP/match.txt"
case_expect 'FEED that is not a URL is a bad input'           2 FEED=aethon-dl.example FEED_UNUSED=1 MANIFEST="$TMP/match.txt"
case_expect 'an address that does not answer is a bad input'  2 FEED=http://127.0.0.1:1 MANIFEST="$TMP/match.txt"
case_expect 'a missing table is a bad input'                  2 FEED="$FEED" MANIFEST="$TMP/nope.txt"
case_expect 'a table with no build rows is a bad input'       2 FEED="$FEED" MANIFEST="$TMP/empty.txt"

# The one case that cannot be a local server: an unset FEED, spelled without the variable at all.
out=$(env -u FEED bash "$CHECK" 2>&1); rc=$?
if [ "$rc" = "2" ]; then PASSED=$((PASSED+1)); printf 'PASS %-52s exit 2\n' 'FEED absent from the environment'
else FAILED=$((FAILED+1)); printf 'FAIL %-52s expected exit 2, got %s\n' 'FEED absent from the environment' "$rc"; fi

printf '%d of %d planted cases behaved as their line says\n' "$PASSED" "$((PASSED+FAILED))"
[ "$FAILED" -eq 0 ] || exit 1
