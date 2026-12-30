#!/usr/bin/env bash
# Fail when a date or a time in this console is formatted by a template string instead of the locale
# formatter, and fail when the Arabic screen still carries a US date, an ISO date, a Latin-digit clock
# or AM/PM.
#
# Why this exists. On 2026-12-30 the audit log read "12/30/2026, 7:17:12 PM": toLocaleString() with no
# argument takes the browser's locale, so the app shipped month-first dates and a twelve-hour clock in a
# product that carries ninety-eight languages, and it ignored the language the person picked. In Arabic
# the same strings stayed Latin digits with a US order. Every timestamp now goes through fmtDT/fmtD/fmtT
# in the FORMAT block of src/063-console_default.mjs; this check is what keeps it that way.
#
# Two halves, and the second proves itself. The static half reads the source. The render half loads the
# built page in Arabic and reads the visible text of the screens that carry timestamps - and it plants a
# known-bad string in a copy of that page first, because a scan that cannot see a US date sitting on the
# page in front of it proves nothing about the screens it reports clean.
#
# usage: tools/format-check.sh [index.html]     (default ../ident-web/index.html)
# exit:  0 pass, 1 fail, 3 could not measure
set -euo pipefail
DIR=$(cd "$(dirname "$0")/.." && pwd)
SRC="$DIR/src/063-console_default.mjs"
PAGE=${1:-"$DIR/../ident-web/index.html"}
command -v google-chrome >/dev/null || { echo "COULD-NOT-RUN: no google-chrome, so nothing was rendered"; exit 3; }
[ -f "$SRC" ] || { echo "COULD-NOT-RUN: $SRC is not here"; exit 3; }
[ -f "$PAGE" ] || { echo "COULD-NOT-RUN: $PAGE is not here - build first"; exit 3; }
echo "read $SRC and $PAGE"

python3 - "$SRC" <<'PY'
import re, sys
src = open(sys.argv[1], encoding='utf-8').read()
bad = []
# 1. a locale call with no locale: the browser's locale, not the app's
for m in re.finditer(r'\.toLocale(?:String|DateString|TimeString)\(\s*\)', src):
    bad.append(('locale call with no locale', src[max(0, m.start()-70):m.end()+10].replace('\n', ' ')))
# 2. a clock built by hand from the Date object
block = src.find('/* ---- FORMAT:')
block_end = src.find('function icu(', block) if block >= 0 else -1
if block < 0 or block_end < 0:
    bad.append(('the FORMAT block is not in the source', 'nothing to measure against'))
else:
    rest = src[:block] + src[block_end:]
    for m in re.finditer(r'\.get(?:Hours|Minutes|Seconds|Milliseconds)\(\)', rest):
        bad.append(('a clock built by hand outside the FORMAT block', rest[max(0, m.start()-70):m.end()+10].replace('\n', ' ')))
if bad:
    print('FAIL: %d string(s) format a date or a time themselves:' % len(bad))
    for why, where in bad[:10]:
        print('  %s: %s' % (why, where))
    sys.exit(1)
print('static: no locale call without a locale, no clock built by hand outside FORMAT')
PY

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cp -r "$(dirname "$PAGE")"/. "$TMP"/
SEED='<script>try{localStorage.setItem("sx-lang","ar");localStorage.setItem("sx-theme","dark")}catch(e){}</script>'
python3 - "$TMP" "$SEED" <<'PY'
import os, sys
tmp, seed = sys.argv[1], sys.argv[2]
page = os.path.join(tmp, 'index.html')
s = open(page, encoding='utf-8').read()
open(os.path.join(tmp, 'ar.html'), 'w', encoding='utf-8').write(s.replace('<head>', '<head>' + seed, 1))
canary = '<div id="canary" style="position:fixed;top:0;left:0;z-index:9">12/30/2026, 7:17:12 PM</div>'
open(os.path.join(tmp, 'canary.html'), 'w', encoding='utf-8').write(s.replace('<head>', '<head>' + seed, 1).replace('</body>', canary + '</body>', 1))
PY

PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
( cd "$TMP" && python3 -m http.server "$PORT" >/dev/null 2>&1 ) &
SRV=$!
trap 'kill $SRV 2>/dev/null || true; rm -rf "$TMP"' EXIT
sleep 1

python3 - "$PORT" "$TMP" <<'PY'
import re, subprocess, sys
port, tmp = sys.argv[1], sys.argv[2]
SCREENS = ['Audit', 'Alerts', 'Runs', 'Console', 'Planner', 'Overview']
# A US date, an ISO date, a clock with Latin digits, or a twelve-hour marker. Arabic-Indic digits are
# U+0660-U+0669, so none of these can match a formatted Arabic timestamp.
PATTERNS = [
    ('US date (month first)', re.compile(r'\b\d{1,2}/\d{1,2}/\d{2,4}\b')),
    ('ISO date', re.compile(r'\b\d{4}-\d{2}-\d{2}\b')),
    ('clock with Latin digits', re.compile(r'(?<![\d.])\d{1,2}:\d{2}(?![\d])')),
    ('AM/PM', re.compile(r'\b(?:AM|PM)\b')),
]
def text_of(html):
    html = re.sub(r'(?is)<(script|style)\b.*?</\1>', ' ', html)
    html = re.sub(r'(?s)<[^>]+>', '\n', html)
    return re.sub(r'[ \t]+', ' ', html)
def dump(page, tab):
    url = 'http://127.0.0.1:%s/%s?tab=%s' % (port, page, tab)
    r = subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu',
                        '--hide-scrollbars', '--window-size=500,2000', '--virtual-time-budget=9000',
                        '--dump-dom', url], capture_output=True, text=True, timeout=120)
    return r.stdout
def hits(html):
    t = text_of(html)
    out = []
    for why, rx in PATTERNS:
        for m in rx.finditer(t):
            out.append((why, t[max(0, m.start()-45):m.end()+25].replace('\n', ' ').strip()))
    return out

# the control: the scan must see a US date and a twelve-hour clock when they are on the page
ctl = hits(dump('canary.html', 'Audit'))
kinds = {why for why, _ in ctl}
need = {'US date (month first)', 'AM/PM'}
if not need <= kinds:
    print('COULD-NOT-RUN: the planted US date was not caught, so this scan cannot see one (saw %s)' % sorted(kinds))
    sys.exit(3)
print('control: the planted "12/30/2026, 7:17:12 PM" was caught on the page')

bad = 0
for sc in SCREENS:
    found = hits(dump('ar.html', sc))
    if found:
        bad += len(found)
        print('FAIL %s: %d' % (sc, len(found)))
        for why, where in found[:8]:
            print('   %s: %s' % (why, where))
    else:
        print('ok   %s: no US date, no ISO date, no Latin-digit clock, no AM/PM' % sc)
print('screens read: %d of %d' % (len(SCREENS), len(SCREENS)))
sys.exit(1 if bad else 0)
PY
