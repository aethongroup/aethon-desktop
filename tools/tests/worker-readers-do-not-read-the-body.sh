#!/usr/bin/env bash
# worker-readers-do-not-read-the-body.sh - a reader that only needs settings must never start reading the script.
#
# 2026-12-30: the readback compared the deployed worker against its bundle by hashing the response to
# GET /workers/scripts/<name>, which is a multipart envelope. It kept the closing boundary - a random string per
# response - so the digest moved on every fetch and the comparison could only ever say DIFFER, for hours, against a
# deploy that was byte-identical all along. "old reader exact: false | tail kept: '-BOUND--\n'" is what that looks
# like when it happens.
#
# The fix is in the one reader that hashes. This is the guard for the rest: the checks that read /settings,
# /deployments and /versions get JSON and never touch a body, and they must keep it that way. A future reader that
# reaches for the bare script endpoint is how this comes back, so it reds here first.
#
#   sh tools/tests/worker-readers-do-not-read-the-body.sh   exit 0 = no JSON reader reads the script body
set -u
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
fail=0

say_fail() { echo "FAIL: $*"; fail=1; }

# The rule, in one place: every occurrence of workers/scripts in these files must resolve to a sub-resource
# (/settings, /deployments, /versions) or carry a query, in the line it is on or the one after it - because the
# path is built by concatenation across lines in python and in JS.
check_file() {
  python3 - "$1" <<'PY'
import re, sys
path = sys.argv[1]
lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
bad = []
for i, line in enumerate(lines):
    if 'workers/scripts' not in line or line.lstrip().startswith(('#', '//', '*', '"""')):
        continue
    window = line + ' ' + (lines[i + 1] if i + 1 < len(lines) else '')
    if re.search(r'/(settings|deployments|versions)\b', window) or '?' in window:
        continue
    bad.append((i + 1, line.strip()))
if bad:
    for n, text in bad:
        print('%s:%d reads the bare script endpoint: %s' % (path, n, text[:120]))
    sys.exit(1)
sys.exit(0)
PY
}

for f in tools/release/worker-vars-drift.py tools/ci/worker-script-readback.py tools/release/console-record-drift.mjs; do
  [ -f "$root/$f" ] || { say_fail "$f is missing, so whether it reads a body was not measured"; continue; }
  if check_file "$root/$f"; then echo "ok   $f reads a sub-resource, not the script body"; else say_fail "$f reaches the bare script endpoint"; fi
done

# THE PLANT: the same rule, pointed at a file that DOES read the bare endpoint, must red by name. Without this the
# guard could be a regex that matches nothing and still prints ok.
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cat > "$work/planted.py" <<'PY'
url = f'https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/{worker}'
r = fetch(url)
body = r.text()
PY
if check_file "$work/planted.py" >/dev/null 2>&1; then
  say_fail "the planted reader that fetches the bare script endpoint was NOT caught, so this guard proves nothing"
else
  echo "ok   a planted reader that fetches the bare script endpoint is caught by name"
fi

# And a reader that names the sub-resource passes, so the rule is about the path and not about the word.
cat > "$work/settings.py" <<'PY'
url = (f'https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/'
       f'{worker}/settings')
PY
if check_file "$work/settings.py" >/dev/null 2>&1; then echo "ok   a reader that names /settings passes"; else say_fail "a reader that names /settings was refused, so the rule is wrong"; fi

if [ "$fail" = 0 ]; then echo "worker-readers-do-not-read-the-body: ok (the JSON readers stay on sub-resources)"; fi
exit "$fail"
