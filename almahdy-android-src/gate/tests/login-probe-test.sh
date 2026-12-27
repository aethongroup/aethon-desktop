#!/usr/bin/env bash
# The gate's login probe: the page's own form, the verdict it prints, and the reason it prints with it.
#
# Measured 2026-12-27, run 52173015985: the probe printed "probe=login=fail" with nothing after it, twelve
# minutes before the same run's mode proof signed the same fixture in on the same store. Every reader was left
# to guess whether that was the name, the PIN, a lock, a dead store, or a slow emulator - and the guess decides
# who has to fix it. Two faults produced it: the verdict came from one look five seconds after the submit while
# the page's own api() allows nine seconds for the same call, and the branch that fires on a real page printed a
# bare "fail" with no reason at all.
#
# This test runs the probe's own JavaScript, taken out of MainActivity.java at run time rather than copied, so
# the file under test is the file that ships. The page, the DOM, fetch, localStorage and the page's doLogin2 are
# stubs; the probe is not.
#
# usage: login-probe-test.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SRC="$HERE/../../app/src/main/java/com/aethon/almahdy/MainActivity.java"
[ -f "$SRC" ] || { echo "FAIL: no MainActivity.java at $SRC"; exit 1; }
command -v node >/dev/null 2>&1 || { echo "FAIL: node is not on PATH, so the probe's own JavaScript was not run"; exit 1; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT

python3 - "$SRC" "$TMP/probe.js" <<'PY' || exit 1
import re, sys
src, out = sys.argv[1], sys.argv[2]
s = open(src, encoding="utf8").read()
i = s.index('"(function(){try{var a=document.getElementById(\'ln\'),b=document.getElementById(\'lp\');"')
j = s.index('null);', i)
parts = re.findall(r'"((?:[^"\\]|\\.)*)"', s[i:j])
js = ''.join(parts).replace('" + n + "', 'FIXNAME').replace('" + k + "', 'FIXPIN')
js = js.replace('\\"', '"').replace('\\\\', '\\')
open(out, "w", encoding="utf8").write(js)
PY

cat > "$TMP/run.js" <<'JS'
const fs = require('fs');
const src = fs.readFileSync(process.env.PROBE_JS, 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const POLL = 4;   // the probe's own hook: four polls at 500 ms instead of forty, so the test is seconds

function harness({ form = true, loginStatus = 500, setsTokenAfterMs = null, apiw = null } = {}) {
  const store = {}, reports = [];
  global.AlmahdyProbe = { report: (m) => reports.push(m) };
  global.localStorage = { getItem: (k) => (store[k] === undefined ? null : store[k]) };
  global.document = { getElementById: (id) => (form ? { id, value: '' } : null),
                      querySelector: () => ({ textContent: 'الاسم أو الرمز غلط' }) };
  global.window = global;
  global.__probePollMax = POLL;
  global.APIW = apiw;
  global.fetch = () => Promise.resolve({ status: loginStatus });
  global.doLogin2 = async () => {
    try { await fetch('/api/login', { method: 'POST' }); } catch (e) {}
    if (setsTokenAfterMs === null) return;
    await sleep(setsTokenAfterMs);
    store.mh_tok = 'tok';
  };
  return { reports, run: () => eval(src) };
}

(async () => {
  let bad = 0;
  const ok = (n, c, d) => { if (c) console.log('ok   ' + n); else { bad++; console.log('FAIL ' + n + (d ? ' :: ' + d : '')); } };

  // 1. A sign-in slower than five seconds: the old block called this a refusal, and nothing was wrong.
  {
    const h = harness({ setsTokenAfterMs: 1300, loginStatus: 200 });
    h.run(); await sleep(2200);
    const line = h.reports.join(' | ');
    ok('a sign-in slower than five polls is still reported as ok', /login=ok/.test(line), line);
    ok('and it says how long it took', /elapsed=\d+/.test(line), line);
  }
  // 2. A store that answers 500: the line names the answer, the form, the wait and the page's own words.
  {
    const h = harness({ loginStatus: 500, apiw: { p: 'login' } });
    h.run(); await sleep(POLL * 500 + 900);
    const line = h.reports.join(' | ');
    ok('a refused sign-in names the answer it got', /login=fail reason=http-500/.test(line), line);
    ok('and whether the page still has its form', /form=1/.test(line), line);
    ok('and how long it waited', /elapsed=\d+/.test(line), line);
    ok('and what the page itself shows', /page=/.test(line), line);
    ok('every failure line carries a reason', !/login=fail(?![ ]reason=)/.test(line), line);
  }
  // 3. No form on the page at all: the existing early reason still fires.
  {
    const h = harness({ form: false });
    ok('a page with no form says so', h.run() === 'no-form' && /no-form/.test(h.reports.join(' ')), h.reports.join(' '));
  }
  // 4. The PIN never reaches a log line.
  {
    const h = harness({ loginStatus: 500 });
    h.run(); await sleep(POLL * 500 + 900);
    ok('no report carries the PIN', !h.reports.join(' ').includes('FIXPIN'), h.reports.join(' '));
  }
  console.log(bad ? `login probe: ${bad} case(s) failed` : 'login probe: all cases passed');
  process.exit(bad ? 1 : 0);
})();
JS

PROBE_JS="$TMP/probe.js" node "$TMP/run.js"
