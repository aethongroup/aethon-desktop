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
 * of the source. 2 is never 0: a check that cannot tell "not named" from "no host" is the
 * thing it exists to catch.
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
  if (chk.available) return { state: 'available', detail: 'an update is offered: ' + chk.version + ' - this build is not the newest the host knows' };
  if (chk.latest) return { state: 'current', detail: 'the host answered and offers nothing newer than ' + chk.current + ' (it knows ' + chk.latest + ')' };
  return { state: 'unknown', detail: 'the check answered without a version to compare, so reachability cannot be told: ' + JSON.stringify(chk) };
}

const stateArg = opt('state');
if (stateArg) {
  let chk;
  try { chk = JSON.parse(stateArg); } catch { console.log('FAIL: --state was given something that is not JSON'); process.exit(2); }
  const r = judgeState(chk);
  console.log((r.state === 'current' ? 'ok: ' : 'FAIL: ') + r.state + ' - ' + r.detail);
  process.exit(r.state === 'current' ? 0 : 1);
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

let bad = 0;
for (const os of oses) {
  const url = base + '/version/' + product + '/' + os;
  let res, body;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'aethon-updater-check' } });
    body = await res.text();
  } catch (e) {
    console.log('FAIL: the update host ' + host + ' did not answer ' + url + ' (' + (e && e.cause && e.cause.code ? e.cause.code : e.message) + ') - an app asking this host can never see a release');
    bad++;
    continue;
  }
  if (res.status !== 200) {
    console.log('FAIL: the update host ' + host + ' answered ' + res.status + ' for ' + url + ' - ' + body.slice(0, 120).replace(/\s+/g, ' '));
    bad++;
    continue;
  }
  let j;
  try { j = JSON.parse(body); } catch {
    console.log('FAIL: the update host ' + host + ' answered 200 for ' + url + ' with something that is not JSON: ' + body.slice(0, 120).replace(/\s+/g, ' '));
    bad++;
    continue;
  }
  if (!j.version) {
    console.log('FAIL: the update host ' + host + ' answered 200 for ' + url + ' with no version field - an app asking it has nothing to compare: ' + JSON.stringify(j).slice(0, 160));
    bad++;
    continue;
  }
  console.log('ok: ' + host + ' answers ' + product + '/' + os + ' with ' + j.version + ' (' + (j.tag || 'no tag') + ')');
}

if (bad) {
  console.log('FAIL: ' + bad + ' of ' + oses.length + ' route(s) on ' + host + ' did not answer. A dead update host is red here; a reachable host with no newer build is green.');
  process.exit(1);
}
console.log('PASS: every route the app asks on ' + host + ' answered with a version');
