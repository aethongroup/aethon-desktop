#!/usr/bin/env bash
# Fail when a Latin word sits in the Arabic interface that is neither a brand name nor an identifier.
#
# Why this exists. On 2026-12-30 the Arabic strip carried ten English tab names, the chart carried
# "Finance" after every other category had been translated, and the closing line on Overview read
# "الـ workflows والعمليات". Each was fixed by hand, and each fix left the next instance to be found by a
# person looking at a picture. This is the check instead of the third fix: walk the rendered text of every
# screen in Arabic, and every word that contains a Latin letter must be on the allowlist below or the scan
# fails and names it.
#
# The allowlist is brands and identifiers only. Adding a word to it is a decision, not a fix: a word that
# belongs in Arabic goes through the translation map.
#
# It proves itself before it reports anything: a copy of the page carries a planted "Finance" and the scan
# must catch it, because a scan that cannot see the fault it was built for says nothing about the screens
# it calls clean.
#
# usage: tools/latin-scan.sh [index.html]     (default ../ident-web/index.html)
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
canary = '<div id="canary">Finance</div>'
open(os.path.join(tmp, 'canary.html'), 'w', encoding='utf-8').write(s.replace('<head>', '<head>' + seed, 1).replace('</body>', canary + '</body>', 1))
# The second control is the class the one-list scan could not see: an allowlisted VALUE word inside an
# Arabic sentence. 'zoom' is in VALUES, so it must be caught here and must pass where it stands alone.
canary2 = '<div id="canary2">اسحب وzoom الخطوات هنا</div><div>zoom</div>'
open(os.path.join(tmp, 'canary2.html'), 'w', encoding='utf-8').write(s.replace('<head>', '<head>' + seed, 1).replace('</body>', canary2 + '</body>', 1))
PY
PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
# A static server is not enough: the app asks /api/... and /build.json, and a 404 page from the file
# server makes a fetch throw in a place that skips half the screen. This shim answers the way the signed
# out server does, so the scan reads the page a person would get.
( cd "$TMP" && python3 - "$PORT" <<'PY2' >/dev/null 2>&1
import http.server, json, os, sys
port = int(sys.argv[1])
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split('?')[0] == '/api/auth-status':
            # the answer that puts the app in its signed-out state: users exist, this visitor is not one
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
# Brands, protocol words, units, and anything that is an identifier rather than a word.
# Brands, product names, platform names, units, and identifiers (a secret's name, a param key). A word
# that belongs in Arabic does not go here - it goes through the map.
# THE RULE, in two lists, because one list is what let three defects through.
#
#   NAMES  - brands, product and platform names, protocol words, units. A name is the same word in every
#            language, so it may sit inside an Arabic sentence: "رسالة ترحيب على WhatsApp".
#   VALUES - English the app shows as data: a field value, an enum label, a param key, a node-type
#            fragment. That is correct in Latin only where it is shown as a value, so this scan allows one
#            only on a line that carries no Arabic. The same word inside an Arabic sentence is the defect
#            this file exists for: "اسحب وzoom الخطوات هنا" passed because 'zoom' was in the one list and
#            the Arabic و prefix stripped the token down to a known word.
#
# A word is never in both lists and the scan refuses to run when one is, because a word that is sometimes
# a name and sometimes a value is a decision nobody has made. Adding a word to NAMES is a decision, not a
# fix: if it belongs in Arabic it goes through the translation map, and if it is data it goes in VALUES.
NAMES = {'console','slack','telegram','whatsapp','github','ident','sentrix','ntfy','smtp','api','http',
         'https','url','json','csv','webhook','webhooks','ms','mb','kb','gb','id','ai','ui','pwa','llm',
         'airtable','google','discord','rss','brave','anthropic','openai','linux','chrome','firefox',
         'safari','africa','cairo','ios','android','p95','sheets','sheet','claude','lucid','aethon',
         'orion','2t5','datum','datumhq','cortex','meta','cloud','html','b','dev','ip','ar','en','pages'}
VALUES = {'token','key','settings','true','false','check','logic','if','hot','cold','hook','set','zoom',
          'device','screen','dark','trigger','node','nodes'}
AR_PREFIX = ('وللـ','والـ','بالـ','كالـ','فالـ','للـ','لـ','الـ','وال','بال','كال','فال','لل','ال','و','ب','ل','ك','ف')
ARABIC = re.compile('[\u0600-\u06FF]')
HEX = re.compile(r'^[0-9a-f]{6,}$')
VID = re.compile(r'^v\d+(\.\d+)*$')          # a version label: v1.0
BUILD = re.compile(r'^v?[0-9a-f]{6,}$')       # a build id: v75dc7f9
MIXED = re.compile(r'^(?=.*\d)[a-z0-9]{5,}$')  # an id: ae52di, 8x2bar
UNIT = re.compile(r'^\d+(\.\d+)?(ms|s|m|h|d|b|kb|mb|gb)$')  # a measurement: 201ms, 523KB
HOST = re.compile(r'^[a-z0-9-]+(\.[a-z0-9-]+)+$')
IDENT = re.compile(r'^[A-Za-z][A-Za-z0-9]*(_[A-Za-z0-9]+)+$')   # a secret or key name: TELEGRAM_TOKEN, BRAVE_KEY
BOTH = NAMES & VALUES
if BOTH:
    print('COULD-NOT-RUN: %s is in both lists, so the scan cannot say whether it is a name or a value'
          % ', '.join(sorted(BOTH)))
    sys.exit(3)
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
def words(html):
    # a closed <select> shows one value, not its options; a <pre> block is code, not interface copy.
    # Each token is paired with the line it came from: whether a Latin word is a value or a sentence
    # depends on the Arabic around it, and a flat list of words throws that away.
    html = re.sub(r'(?is)<(script|style|select|option|datalist|pre)\b.*?</\1>', ' ', html)
    html = re.sub(r'(?s)<[^>]+>', '\n', html)
    html = html.replace('&nbsp;', ' ').replace('&amp;', '&')
    for line in html.split('\n'):
        for w in re.split(r'[\s،؛:!؟()\[\]{}«»"\'.,/\\+*=<>|~^%$#@&;-]+', line):
            if w and re.search(r'[A-Za-z]', w):
                yield line, w
def bad(html):
    seen, res = set(), []
    for line, w in words(html):
        low = w.lower()
        for pre in AR_PREFIX:               # وSlack is the Arabic "and" glued to a brand
            if low.startswith(pre) and (low[len(pre):] in NAMES or low[len(pre):] in VALUES):
                low = low[len(pre):]
                break
        if low in NAMES or HEX.match(low) or HOST.match(low) or VID.match(low) or UNIT.match(low) \
           or BUILD.match(low) or MIXED.match(low) or IDENT.match(w):
            continue
        if low in VALUES:
            if not ARABIC.search(line):
                continue
            key = ('value', low, line)
            if key in seen:
                continue
            seen.add(key)
            res.append('%s  <- shown as a value only, but it sits in Arabic: %s' % (low, line.strip()[:90]))
            continue
        if low in seen:
            continue
        seen.add(low)
        res.append(w)
    return res
canary_html = dump('canary.html', 'Overview')
if not rendered(canary_html):
    print('COULD-NOT-RUN: the page never became the console - its own screens are not in the DOM, so this scan would read the stale skeleton')
    sys.exit(3)
ctl = bad(canary_html)
if not any(c.startswith('Finance') for c in ctl):
    print('COULD-NOT-RUN: the planted "Finance" was not caught, so this scan cannot see a Latin word')
    sys.exit(3)
print('control 1: the planted "Finance" was caught')
ctl2 = bad(dump('canary2.html', 'Overview'))
in_sentence = [c for c in ctl2 if c.startswith('zoom') and 'sits in Arabic' in c]
all_zoom = [c for c in ctl2 if c.startswith('zoom')]
if len(in_sentence) != 1 or len(all_zoom) != 1:
    print('COULD-NOT-RUN: the planted value word "zoom" was %s inside an Arabic sentence and the bare value beside it was %s, so this scan cannot tell a value from a sentence'
          % ('caught' if in_sentence else 'not caught', 'flagged' if len(all_zoom) > len(in_sentence) else 'not flagged'))
    sys.exit(3)
print('control 2: "zoom" inside an Arabic sentence was caught, and the bare "zoom" value next to it was not')
total = 0
for sc in SCREENS:
    found = bad(dump('ar.html', sc))
    if found:
        total += len(found)
        print('FAIL %s: %d' % (sc, len(found)))
        for f in found[:12]:
            print('  ' + f)
    else:
        print('ok   %s' % sc)
print('screens read: %d of %d' % (len(SCREENS), len(SCREENS)))
sys.exit(1 if total else 0)
PY
