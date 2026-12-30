#!/usr/bin/env bash
# Fail when the Arabic interface shows a number in Latin digits.
#
# Why this exists. On 2026-12-30 the Builder's own panel disagreed with itself: the helper line read
# "اختار عقدة أو وصلة. ٤ عُقد، ٣ وصلة." in Arabic-Indic digits and the three rows under it read
# "الخطوات 4", "الوصلات 3", "أنواع الخطوات 3" in Latin ones. One numeral system per locale is the rule;
# two on one screen is not a decision anybody made, it is a render that never went through the formatter.
#
# What counts as a defect: a token carrying a Latin digit in text a person reads. What does not: an
# identifier that happens to contain digits - a version label, a build id, a hostname, a key name, a
# measurement's unit - because those are names, not counts, and transliterating them would break them.
# The allowlist is that list and nothing else: a count never goes on it.
#
# It proves itself before it reports: a copy of the page carries a planted "الخطوات 4" and must be caught,
# and a bare "v1.0" beside it must not be, because a scan that flags an identifier is as useless as one
# that misses a count.
#
# usage: tools/numeral-scan.sh [index.html]     (default ../ident-web/index.html)
# exit:  0 pass, 1 fail, 3 could not measure
set -euo pipefail
DIR=$(cd "$(dirname "$0")/.." && pwd)
PAGE=${1:-"$DIR/../ident-web/index.html"}
command -v google-chrome >/dev/null || { echo "COULD-NOT-RUN: this check renders the page by running google-chrome --headless, and no such binary is on PATH here, so the Arabic screens are UNPROVEN - not passed. GitHub's ubuntu-latest image ships Google Chrome (159.0.8154.58 on the Ubuntu 26.04 image of 2026-12-14, per actions/runner-images), so a miss means this is not that runner: run the check where a built tree and a browser both exist."; exit 3; }
[ -f "$PAGE" ] || { echo "COULD-NOT-RUN: $PAGE is not here - build first"; exit 3; }
echo "read $PAGE"
TMP=$(mktemp -d)
cp -r "$(dirname "$PAGE")"/. "$TMP"/
SEED='<script>try{localStorage.setItem("sx-lang","ar");localStorage.setItem("sx-theme","dark")}catch(e){}</script>'
python3 - "$TMP" "$SEED" <<'PY'
import os, sys
tmp, seed = sys.argv[1], sys.argv[2]
s = open(os.path.join(tmp, 'index.html'), encoding='utf-8').read()
open(os.path.join(tmp, 'ar.html'), 'w', encoding='utf-8').write(s.replace('<head>', '<head>' + seed, 1))
canary = '<div>الخطوات 4</div><div>v1.0</div>'
open(os.path.join(tmp, 'canary.html'), 'w', encoding='utf-8').write(s.replace('<head>', '<head>' + seed, 1).replace('</body>', canary + '</body>', 1))
PY
PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
( cd "$TMP" && python3 - "$PORT" <<'PY2' >/dev/null 2>&1
import http.server, json, sys
port = int(sys.argv[1])
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split('?')[0] == '/api/auth-status':
            body = json.dumps({'usersEnabled':True,'apiKeyRequired':False,'authed':False}).encode()
            self.send_response(200); self.send_header('content-type','application/json'); self.end_headers()
            self.wfile.write(body); return
        if self.path.startswith('/api/') or self.path.startswith('/hooks/'):
            self.send_response(401); self.send_header('content-type','application/json'); self.end_headers()
            self.wfile.write(json.dumps({'error':'signed out'}).encode()); return
        return super().do_GET()
    def log_message(self, *a): pass
http.server.HTTPServer(('127.0.0.1', port), H).serve_forever()
PY2
) &
SRV=$!
trap 'kill $SRV 2>/dev/null || true; rm -rf "$TMP"' EXIT
sleep 1
python3 - "$PORT" <<'PY'
import re, subprocess, sys
port = sys.argv[1]
SCREENS = ['Overview','Builder','Monitor','Devices','Console','Alerts','Planner','Add-ons','Theme',
           'Ecosystem','Workflows','Templates','Nodes','Dashboard','Runs','Approvals','Data','Audit']
# Identifiers, not counts: a version label, a build id, a hostname, a key name, a param path, a unit.
IDENT = re.compile(r'^(v\d[\w.\-]*|[0-9a-f]{7,}|[A-Za-z][\w.\-]*\d[\w.\-]*|\d+[a-z]{1,3}|\d+[a-z]{4,}|(?=.*[a-z])(?=.*\d)[a-z0-9]{5,})$')
HOSTY = re.compile(r'^[a-z0-9\-]+(\.[a-z0-9\-]+)+$')   # a device id or an address, not a count
AR_PREFIX = ('وللـ','والـ','بالـ','كالـ','فالـ','للـ','لـ','الـ','وال','بال','كال','فال','لل','ال','و','ب','ل','ك','ف')
DIGIT = re.compile(r'[0-9]')
def dump(page, tab):
    url = 'http://127.0.0.1:%s/%s?tab=%s' % (port, page, tab)
    r = subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
                        '--window-size=1280,900','--virtual-time-budget=9000','--dump-dom',url],
                       capture_output=True, text=True, timeout=120)
    return r.stdout
RENDERED = 'class="ov-wrap"'
def rendered(html):
    # The console replaces the old page with its own screens. If that did not happen the page threw
    # on the way up, and everything below would be reading the stale skeleton - a scan that reports on
    # a page which never became the app is worse than no scan, because it comes back green.
    return RENDERED in html
def lines(html):
    html = re.sub(r'(?is)<(script|style|select|option|datalist|pre)\b.*?</\1>', ' ', html)
    html = re.sub(r'(?s)<[^>]+>', '\n', html)
    html = html.replace('&nbsp;', ' ').replace('&amp;', '&')
    return [l.strip() for l in html.split('\n') if l.strip()]
def found(html):
    seen, res = set(), []
    for line in lines(html):
        for w in re.split(r'[\s،؛:!؟()\[\]{}«»"\',/\\+*=<>|~^%$#@&;-]+', line):
            if not w or not DIGIT.search(w) or not re.search(r'[A-Za-z0-9]', w):
                continue
            low = w.lower()
            for pre in AR_PREFIX:            # والـp95 is the Arabic "and" glued to an identifier
                if low.startswith(pre) and (IDENT.match(low[len(pre):]) or HOSTY.match(low[len(pre):])):
                    low = low[len(pre):]
                    break
            if IDENT.match(low) or HOSTY.match(low):
                continue
            key = (w, line)
            if key in seen:
                continue
            seen.add(key)
            res.append('%s   in: %s' % (w, line[:100]))
    return res
canary_html = dump('canary.html', 'Overview')
if not rendered(canary_html):
    print('COULD-NOT-RUN: the page never became the console - its own screens are not in the DOM, so this scan would read the stale skeleton')
    sys.exit(3)
ctl = found(canary_html)
caught = [c for c in ctl if c.startswith('4')]
kept = [c for c in ctl if c.startswith('v1.0')]
if not caught:
    print('COULD-NOT-RUN: the planted "الخطوات 4" was not caught, so this scan cannot see a Latin digit')
    sys.exit(3)
if kept:
    print('COULD-NOT-RUN: the planted identifier "v1.0" was flagged as a count, so this scan cannot tell a name from a number')
    sys.exit(3)
print('control: the planted "الخطوات 4" was caught and the identifier "v1.0" was left alone')
total = 0
for sc in SCREENS:
    f = found(dump('ar.html', sc))
    if f:
        total += len(f)
        print('FAIL %s: %d' % (sc, len(f)))
        for x in f[:14]:
            print('  ' + x)
    else:
        print('ok   %s' % sc)
print('screens read: %d of %d' % (len(SCREENS), len(SCREENS)))
sys.exit(1 if total else 0)
PY
