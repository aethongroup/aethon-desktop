#!/usr/bin/env bash
# Load the served page in a browser and fail if its own script threw or its tab row never appeared.
#
# Every check that existed before this one read bytes: the script parses, the CSP allows it, the button
# href is in the HTML. On 2026-12-08 a patch left a call to a helper that does not exist in the page's
# script; the page loaded with no tab row and no login form while all of those checks passed.
#
# usage: tools/render-check.sh [url]   (default https://sentrix.aethongroup.workers.dev)
set -euo pipefail
URL=${1:-https://sentrix.aethongroup.workers.dev}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
command -v google-chrome >/dev/null || { echo "COULD-NOT-RUN: no google-chrome to render with, so the page was not rendered"; exit 3; }
curl -fsS -m 30 -o "$TMP/page.html" "$URL/?cb=$(date +%s)"
python3 - "$TMP/page.html" "$TMP/hooked.html" <<'PY'
import sys
s = open(sys.argv[1], encoding='utf-8').read()
hook = ('<script>window.__err=[];window.onerror=function(m,src,l,c){window.__err.push("ERR "+m+" @"+l+":"+c);'
        'document.title=window.__err.join(" | ")};'
        'window.addEventListener("unhandledrejection",function(e){var r=e.reason;'
        'window.__err.push("REJ "+((r&&r.message)||r));document.title=window.__err.join(" | ")})</script>')
i = s.find('<head>')
if i < 0:
    print('FAIL: the page has no head to hook'); sys.exit(1)
open(sys.argv[2], 'w', encoding='utf-8').write(s[:i + 6] + hook + s[i + 6:])
PY
timeout 120 google-chrome --headless=new --disable-gpu --no-sandbox --virtual-time-budget=6000 \
  --dump-dom "file://$TMP/hooked.html" > "$TMP/dom.html" 2>/dev/null || true
python3 - "$TMP/dom.html" <<'PY'
import re, sys
d = open(sys.argv[1], encoding='utf-8', errors='replace').read()
t = re.search(r'<title>(.*?)</title>', d, re.S)
title = t.group(1) if t else ''
if 'ERR ' in title or 'REJ ' in title:
    print('FAIL: the page threw before it started: %s' % title[:300]); sys.exit(1)
if '<nav class="tabs"' not in d:
    print('FAIL: the rendered page has no tab row, so the console script did not run'); sys.exit(1)
print('PASS: the live page rendered its tab row and its own script threw nothing')
PY
