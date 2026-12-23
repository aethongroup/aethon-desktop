#!/usr/bin/env node
/* health-gate.mjs - the live site must report the build we just shipped, and must say so in JSON.
 *
 * The id is read by the site from the sw.js it is actually serving, so it cannot drift from the
 * deployment the way a hand-bumped constant does. A mismatch is a failed deploy, not a warning:
 * "the app is up" and "the app is the one we meant to ship" are different questions, and only the
 * second one is worth reporting as shipped.
 *
 * THE ONE THING THIS GATE COULD NOT SAY, UNTIL 2026-12-23: the difference between "the site serves a
 * different build" and "this deployment has no Functions bundle at all, so /api/* never reaches the
 * worker". Both arrived here as `answered 404 with <!doctype html>`, and the second one - a host-side
 * condition that has nothing to do with the bytes being cut - turned LUCID's 1.10.142 linux leg red
 * after every packaging check in it had passed (run 51402143889, 18:14:50). Every product's site
 * answered the same way at 20:18 that evening, so the sentence blamed the app for the account.
 *
 * The worker answers an unknown /api/ path with JSON, never the page (lucid-web/_worker.js). So an
 * HTML answer under /api/ is proof that the request never reached the worker: the deployment is
 * serving its assets with no Functions bundle. That is a could-not-measure - exit 3, with the words
 * saying what was not measured - while a JSON answer that names the wrong build, or that says
 * ok:false, or that is the worker's own JSON 404 for a missing route, stays a failure of the thing
 * being measured. An unmeasured thing is not a failed thing, and it is not a pass either: 3 is red
 * at the runner through tools/release/gate-exit.sh, and the annotation says which of the two it was.
 *
 * Usage: health-gate.mjs --url https://site --expect v67 [--field build] [--wait 90] [--require-ok]
 *        health-gate.mjs --self-test
 */
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = n => argv.includes('--' + n);

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* One answer, classified. 0 measured and right, 1 measured and wrong, 3 could not measure. */
function classify(res, body, expect, field, requireOk) {
  const looksHtml = /^\s*</.test(body);
  let j = null;
  try { j = JSON.parse(body); } catch (e) {}
  if (looksHtml) {
    return { code: 3, text: 'COULD-NOT-RUN: answered ' + res.status + ' with an HTML page (' + body.length +
      ' bytes, ' + (res.headers.get('content-type') || 'no content-type') + '), which is what a deployment ' +
      'serving assets with no Functions bundle answers for /api/* - the request never reached the worker, ' +
      'so the build this gate was asked to prove was not measured. This is not a failure of the app.' };
  }
  if (res.status !== 200) {
    return { code: 1, text: 'FAIL: answered ' + res.status + ' with ' + body.slice(0, 120).replace(/\s+/g, ' ') };
  }
  if (!j) {
    return { code: 1, text: 'FAIL: answered 200 with something that is not JSON: ' + body.slice(0, 120).replace(/\s+/g, ' ') };
  }
  if (requireOk && j.ok !== true) {
    return { code: 1, text: 'FAIL: answered ok:' + JSON.stringify(j.ok) };
  }
  if (expect && String(j[field]) !== String(expect)) {
    return { code: 1, text: 'FAIL: reports ' + field + ' ' + JSON.stringify(j[field]) + ', expected ' + expect };
  }
  return { code: 0, text: 'ok   reports ' + field + ' ' + JSON.stringify(j[field]) + (j.ok !== undefined ? ' ok=' + JSON.stringify(j.ok) : '') };
}

async function probeOnce(url, expect, field, requireOk) {
  let res, body;
  try {
    res = await fetch(url.replace(/\/$/, '') + '/api/health', { headers: { 'cache-control': 'no-cache' } });
    body = await res.text();
  } catch (e) {
    return { code: 3, text: 'COULD-NOT-RUN: the request failed: ' + String(e && e.message).slice(0, 140) };
  }
  return classify(res, body, expect, field, requireOk);
}

/* A planted fault for every branch. The gate that reported "answered 404 with <!doctype html>" as a
 * product failure is the reason this exists: the branch that was missing had no test, so nothing ever
 * said it was missing. Each case below is a shape a real host has answered. */
async function selfTest() {
  const http = await import('node:http');
  const routes = {
    '/good/api/health': ['application/json', JSON.stringify({ build: 'vabc1234', ok: true })],
    '/stale/api/health': ['application/json', JSON.stringify({ build: 'vold0000', ok: true })],
    '/notok/api/health': ['application/json', JSON.stringify({ build: 'vabc1234', ok: false })],
    '/json404/api/health': ['application/json', JSON.stringify({ error: 'no such endpoint', path: '/api/health' })],
    '/html/api/health': ['text/html; charset=utf-8', '<!doctype html><html><body>Not found</body></html>'],
  };
  const server = http.createServer((req, res) => {
    const r = routes[req.url];
    if (!r) { res.writeHead(500, { 'content-type': 'application/json' }); return res.end('{"error":"no route"}'); }
    res.writeHead(r[1].startsWith('{') ? 200 : 404, { 'content-type': r[0] });
    res.end(r[1]);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const cases = [
    ['a site that reports the build we shipped passes', '/good', 'vabc1234', true, 0],
    ['a site that reports an older build fails', '/stale', 'vabc1234', true, 1],
    ['a site whose health says ok:false fails', '/notok', 'vabc1234', true, 1],
    ['the worker\'s own JSON 404 for a missing route fails (the worker was reached)', '/json404', 'vabc1234', true, 1],
    ['an HTML answer under /api/ is could-not-measure, not a failure', '/html', 'vabc1234', true, 3],
    ['and with no expectation it is still could-not-measure', '/html', undefined, false, 3],
  ];
  let fails = 0, n = 0;
  for (const [label, path, expect, requireOk, want] of cases) {
    n++;
    const got = await probeOnce(base + path, expect, 'build', requireOk);
    if (got.code !== want) { console.log('SELF-TEST FAIL: ' + label + ' wanted ' + want + ', got ' + got.code + ' - ' + got.text); fails++; }
    else console.log('PASS self-test: ' + label + ' (exit ' + got.code + ')');
  }
  /* The sentence itself, not just the number: a 3 that does not say what was not measured reads as a
   * product failure to whoever opens the log at 2am. */
  const html = await probeOnce(base + '/html', 'vabc1234', 'build', true);
  n++;
  if (!/^COULD-NOT-RUN:/.test(html.text) || !/not a failure of the app/.test(html.text)) {
    console.log('SELF-TEST FAIL: the could-not-run sentence does not name what was not measured: ' + html.text); fails++;
  } else console.log('PASS self-test: the could-not-run sentence says what was not measured and what it is not');
  server.close();
  if (fails) { console.log('SELF-TEST FAIL: ' + fails + ' case(s)'); process.exit(1); }
  console.log('selftest passed: ' + n + ' cases, none of them needing the network');
  process.exit(0);
}

async function main() {
  if (has('self-test')) return selfTest();
  const url = arg('url');
  const expect = arg('expect');
  const field = arg('field', 'build');
  const wait = Number(arg('wait', '0'));
  const requireOk = has('require-ok');
  if (!url) { console.error('usage: health-gate.mjs --url <site> [--expect <value>] [--field build] [--wait seconds] [--require-ok]'); process.exit(2); }
  const end = Date.now() + wait * 1000;
  let last = { code: 3, text: 'COULD-NOT-RUN: nothing was measured' };
  for (;;) {
    last = await probeOnce(url, expect, field, requireOk);
    if (last.code === 0) { console.log(last.text); process.exit(0); }
    if (Date.now() >= end) break;
    await sleep(5000);
  }
  const out = (last.code === 3 ? last.text : 'FAIL ' + url + '/api/health: ' + last.text.replace(/^FAIL: /, ''));
  console.error(out);
  process.exit(last.code);
}

main();
