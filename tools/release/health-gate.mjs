#!/usr/bin/env node
/* health-gate.mjs - the live site must report the build we just shipped, and must say so in JSON.
 *
 * The id is read by the site from the sw.js it is actually serving, so it cannot drift from the
 * deployment the way a hand-bumped constant does. A mismatch is a failed deploy, not a warning:
 * "the app is up" and "the app is the one we meant to ship" are different questions, and only the
 * second one is worth reporting as shipped.
 *
 * Usage: health-gate.mjs --url https://site --expect v67 [--field build] [--wait 90] [--require-ok]
 */
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = n => argv.includes('--' + n);
const url = arg('url');
const expect = arg('expect');
const field = arg('field', 'build');
const wait = Number(arg('wait', '0'));
const requireOk = has('require-ok');
if (!url) { console.error('usage: health-gate.mjs --url <site> [--expect <value>] [--field build] [--wait seconds]'); process.exit(2); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const end = Date.now() + wait * 1000;
let last = '';
for (;;) {
  let res, body;
  try {
    res = await fetch(url.replace(/\/$/, '') + '/api/health', { headers: { 'cache-control': 'no-cache' } });
    body = await res.text();
  } catch (e) {
    last = 'the request failed: ' + String(e && e.message).slice(0, 120);
    if (Date.now() < end) { await sleep(5000); continue; }
    console.error('FAIL ' + url + '/api/health: ' + last); process.exit(1);
  }
  let j = null;
  try { j = JSON.parse(body); } catch (e) {}
  if (res.status !== 200) last = 'answered ' + res.status + ' with ' + body.slice(0, 80).replace(/\s+/g, ' ');
  else if (!j) last = 'answered with something that is not JSON: ' + body.slice(0, 80).replace(/\s+/g, ' ');
  else if (requireOk && j.ok !== true) last = 'answered ok:' + JSON.stringify(j.ok);
  else if (expect && String(j[field]) !== String(expect)) last = 'reports ' + field + ' ' + JSON.stringify(j[field]) + ', expected ' + expect;
  else {
    console.log('ok   ' + url + ' reports ' + field + ' ' + JSON.stringify(j[field]) + (j.ok !== undefined ? ' ok=' + JSON.stringify(j.ok) : ''));
    process.exit(0);
  }
  if (Date.now() >= end) { console.error('FAIL ' + url + '/api/health: ' + last); process.exit(1); }
  await sleep(5000);
}
