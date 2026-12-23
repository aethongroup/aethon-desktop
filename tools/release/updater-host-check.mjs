#!/usr/bin/env node
/**
 * Does the update host the app will ask actually answer?
 *
 * Why this exists: ident-desktop-release.yml's in-app updater test failed only when
 * check() reported available:true. A host that does not answer makes check() return
 * {available:false, offline:true}, which a test that only reads `available` cannot tell
 * apart from "reachable, no newer build". So a dead host passed the gate, and a release
 * could ship with an updater that can never see a release. Two states, one assertion -
 * that is the defect this file removes.
 *
 * The host is read out of the source the build ships, not kept here as a constant: a
 * second copy of a hostname is a second thing to drift, and the copy that drifts is
 * always the one nobody runs.
 *
 * Two modes, one hostname and one predicate:
 *   --source FILE --product P --os a,b   the host named in the build's own source answers
 *   --state '<json>'                     the update-check object the running app returned
 *
 * Usage:
 *   node tools/release/updater-host-check.mjs --source sentrix-desk-src/updater.js \
 *     --product sentrix --os windows,linux,mac
 *   node tools/release/updater-host-check.mjs --state '{"available":false,"current":"2.2.24","latest":"2.2.13"}'
 *
 * Known absences, noted 2026-12-10 so they read as gaps rather than oversights. There is no
 * in-app half for Android: ident-android.yml asserts the route (version and sha256) at workflow
 * level, but nothing drives the installed app's own update check, and that needs an emulator
 * flow rather than a predicate. And the two Android hosts are not the same host: the app asks
 * datum-dl.pages.dev (android/sentrix/src/app/sentrix/AethonUpdate.java:33), the static feed,
 * while the workflow reads aethon-dl first with pages.dev as its fallback. Both answer today;
 * only one of them is what the app asks.
 *
 * Exit: 0 every route answered with a version; 1 the host or a route did not answer (the
 * message names the host, the URL and what came back); 2 the host could not be read out
 * of the source; 3 the host rate-limited the check (HTTP 429 on every route that failed).
 * 2 is never 0: a check that cannot tell "not named" from "no host" is the thing it exists
 * to catch. 3 is never 1: on 16:42 EET on 12 December the download host answered 429 to
 * every route, this tool called that a dead host, the build step was skipped, and seven
 * steps after it failed for a missing installer - a product reported broken because a host
 * was busy. A throttle is the host refusing to look, so it is named as a throttle and
 * nothing is concluded about the build.
 */
import fs from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, def = '') => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

// check() answers the same shape whether the host said "nothing newer" or said nothing at all:
// {available:false} both times. This names which one happened, so a gate can require the reachable
// one. 'current' is the only state a release gate should accept.
export function judgeState(chk) {
  if (!chk || typeof chk !== 'object') return { state: 'unknown', detail: 'the app returned no update-check object' };
  if (chk.offline) return { state: 'offline', detail: 'the update host did not answer (' + (chk.error || 'offline, no message') + ') - the app can never see a release' };
  if (chk.error) return { state: 'error', detail: 'the update check reported an error: ' + chk.error };
  if (chk.noRelease) return { state: 'noRelease', detail: 'the update host answered but has no build for this OS' };
  /* A 304 IS AN ANSWER. Measured 2026-12-23 on release run 51246322681: the app asked the host, the host
     answered 304 Not Modified (the app had already checked when it started, so this was a conditional request),
     and the app reported {"available":false,"current":"2.2.85","unchanged":true}. This predicate did not know
     that state, fell through to 'unknown', and the release gate red'd a product whose updater had just proved it
     could reach the host. Reachability is the assertion here, and a 304 proves it: the host answered. It also
     says the same thing 'current' says - nothing newer than this build - so it passes for the same reason. */
  if (chk.unchanged) return { state: 'unchanged', detail: 'the host answered 304 Not Modified, so it was reached and has offered nothing newer than ' + (chk.current || 'this build') + ' since the app last asked' };
  if (chk.available) return { state: 'available', detail: 'an update is offered: ' + chk.version + ' - this build is not the newest the host knows' };
  if (chk.latest) return { state: 'current', detail: 'the host answered and offers nothing newer than ' + chk.current + ' (it knows ' + chk.latest + ')' };
  return { state: 'unknown', detail: 'the check answered without a version to compare, so reachability cannot be told: ' + JSON.stringify(chk) };
}

const stateArg = opt('state');
if (stateArg) {
  let chk;
  try { chk = JSON.parse(stateArg); } catch { console.log('FAIL: --state was given something that is not JSON'); process.exit(2); }
  const r = judgeState(chk);
  // 'unchanged' passes with 'current': both mean the host answered and offers nothing newer than this build.
  const reachable = r.state === 'current' || r.state === 'unchanged';
  console.log((reachable ? 'ok: ' : 'FAIL: ') + r.state + ' - ' + r.detail);
  process.exit(reachable ? 0 : 1);
}

// One predicate for every answer a route can give, so the three outcomes cannot drift apart:
// a version is a pass, a throttle is not a verdict, everything else is the host not answering.
// THE TWO 429s ARE NOT THE SAME FACT. A transient throttle clears in seconds and is worth three attempts; the
// account limit (Cloudflare error code 1027) does not clear until the daily allowance resets, so retrying it
// inside a run spends the run on failures and reports nothing. Measured 2026-12-22: three releases were blocked
// in one evening by 1027, and each block cost a run that retried a limit that could not move.
// The same limit is worded two ways depending on which host answers: the Worker sends the 17-byte body
// "error code: 1027", and Cloudflare's own block page says "Error 1027" in a 53 KB HTML page. Both are the
// account limit; matching only the first is why a live run called it a transient throttle and retried it.
const ACCOUNT_LIMIT = /error code:?\s*1027|error\s*1027|\b1027\b|exceeded its (?:limits|daily)|account (?:is|has been) (?:suspended|limited)/i;

export function judgeRoute(status, body) {
  if (status === 429 && ACCOUNT_LIMIT.test(String(body))) {
    return { kind: 'account-limit', detail: 'answered 429 with the account limit (Cloudflare error 1027), which does not clear until the daily allowance resets at 00:00 UTC (02:00 Africa/Cairo) - retrying it inside a run measures nothing' };
  }
  if (status === 429) return { kind: 'throttled', detail: 'answered 429 (the host is rate-limiting requests)' };
  if (status !== 200) return { kind: 'bad', detail: 'answered ' + status + ' - ' + String(body).slice(0, 120).replace(/\s+/g, ' ') };
  let j;
  try { j = JSON.parse(body); } catch { return { kind: 'bad', detail: 'answered 200 with something that is not JSON: ' + String(body).slice(0, 120).replace(/\s+/g, ' ') }; }
  if (!j.version) return { kind: 'bad', detail: 'answered 200 with no version field - an app asking it has nothing to compare: ' + JSON.stringify(j).slice(0, 160) };
  return { kind: 'ok', detail: 'with ' + j.version + ' (' + (j.tag || 'no tag') + ')' };
}

if (args.includes('--selftest')) {
  const cases = [
    [200, '{"version":"1.0.0","tag":"v1.0.0"}', 'ok'],
    [200, '{"tag":"v1.0.0"}', 'bad'],
    [200, '<html>not json</html>', 'bad'],
    [404, 'not found', 'bad'],
    [500, 'boom', 'bad'],
    [429, '<html>temporarily rate limited</html>', 'throttled'],
    [429, 'error code: 1027', 'account-limit'],
    [429, '<html><title>Access denied | Error 1027</title>error code: 1027</html>', 'account-limit'],
    [429, '<html><body><h1>Error 1027</h1>This account has been temporarily limited.</body></html>', 'account-limit'],
  ];
  let wrong = 0;
  for (const [status, body, want] of cases) {
    const got = judgeRoute(status, body).kind;
    if (got !== want) { console.log('FAIL: status ' + status + ' judged ' + got + ', expected ' + want); wrong++; }
  }
  if (wrong) process.exit(1);
  console.log('PASS: ' + cases.length + ' answers judged, including a 429 that is a throttle and not a dead host');
  process.exit(0);
}

const source = opt('source');
const product = opt('product');
const oses = opt('os', 'windows,linux,mac').split(',').map(s => s.trim()).filter(Boolean);

if (!source || !product) {
  console.log('FAIL: --source and --product are required');
  process.exit(2);
}
if (!fs.existsSync(source)) {
  console.log('FAIL: cannot read ' + source + ' - nothing was checked');
  process.exit(2);
}

const text = fs.readFileSync(source, 'utf8');
// const UPDATE_BASE = 'https://host'  |  const UPD_BASE = (...) || 'https://host'
const m = text.match(/(?:UPDATE_BASE|UPD_BASE)\s*=\s*(?:[^;\n]*?\|\|)?\s*['"`]([^'"`]+)['"`]/);
if (!m) {
  console.log('FAIL: ' + source + ' names no UPDATE_BASE host - nothing was checked, so this is not a pass');
  process.exit(2);
}
const base = m[1].replace(/\/+$/, '');
let host;
try { host = new URL(base).host; } catch {
  console.log('FAIL: the update host in ' + source + ' is not a URL: ' + base);
  process.exit(2);
}
console.log('update host from ' + source + ': ' + host);

let bad = 0, throttled = 0, limited = 0;
// A transient throttle is worth three attempts with backoff; the account limit is not attempted twice.
const BACKOFF_MS = [2000, 5000, 10000];
async function ask(url) {
  let last;
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt++) {
    let res, body;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'aethon-updater-check' } });
      body = await res.text();
    } catch (e) {
      return { err: e };
    }
    const v = judgeRoute(res.status, body);
    if (v.kind !== 'throttled') return { v };
    last = v;
    if (attempt < BACKOFF_MS.length) {
      console.log('retrying in ' + BACKOFF_MS[attempt] / 1000 + 's: ' + url + ' answered 429 (attempt ' + (attempt + 1) + ' of ' + (BACKOFF_MS.length + 1) + ')');
      await new Promise((r) => setTimeout(r, BACKOFF_MS[attempt]));
    }
  }
  return { v: last };
}
for (const os of oses) {
  const url = base + '/version/' + product + '/' + os;
  const { v, err } = await ask(url);
  if (err) {
    console.log('FAIL: the update host ' + host + ' did not answer ' + url + ' (' + (err && err.cause && err.cause.code ? err.cause.code : err.message) + ') - an app asking this host can never see a release');
    bad++;
    continue;
  }
  if (v.kind === 'ok') { console.log('ok: ' + host + ' answers ' + product + '/' + os + ' ' + v.detail); continue; }
  if (v.kind === 'account-limit') {
    console.log('COULD-NOT-MEASURE: the update host ' + host + ' ' + v.detail + ' for ' + url + ' - nothing here is a verdict about the build');
    limited++;
    continue;
  }
  if (v.kind === 'throttled') {
    console.log('COULD-NOT-MEASURE: the update host ' + host + ' ' + v.detail + ' for ' + url + ' after three attempts with backoff - nothing here is a verdict about the build');
    throttled++;
    continue;
  }
  console.log('FAIL: the update host ' + host + ' ' + v.detail + ' for ' + url);
  bad++;
}

if (bad) {
  console.log('FAIL: ' + bad + ' of ' + oses.length + ' route(s) on ' + host + ' did not answer. A dead update host is red here; a reachable host with no newer build is green.' + (throttled ? ' ' + throttled + ' more were throttled and are not counted in that number.' : ''));
  process.exit(1);
}
if (limited || throttled) {
  const why = limited
    ? limited + ' of ' + oses.length + ' route(s) on ' + host + ' answered 429 with the account limit (Cloudflare error 1027). That limit resets with the daily allowance at 00:00 UTC, 02:00 Africa/Cairo, and no retry inside this run can move it.'
    : throttled + ' of ' + oses.length + ' route(s) on ' + host + ' answered 429 after three attempts with backoff.';
  console.log('COULD-NOT-MEASURE: ' + why + ' Whether the app can see a release is unmeasured; this is the host refusing to look, not the build being wrong.');
  process.exit(3);
}
console.log('PASS: every route the app asks on ' + host + ' answered with a version');
