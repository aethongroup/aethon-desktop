#!/usr/bin/env node
/**
 * Does the door hand out the build the router says is newest?
 *
 * There are two answers to "what is the newest build", and they are served by two different
 * mechanisms:
 *   - the router, aethon-dl.aethongroup.workers.dev, resolves /latest and /version from the GitHub
 *     releases API at request time;
 *   - the door, datum-dl.pages.dev, serves /latest and /version out of a static artifact that
 *     downloads-page.yml generates and deploys.
 * The site's buttons link at the router. An installed Android app asks the door for /version. So a
 * publish moves the router immediately and the door only when something regenerates it, and until
 * then the app is told about a build the door will not hand out - measured 2026-12-10: prism-android
 * v1.0.113 published at 08:20:57, the router said 1.0.113, the door still redirected to 1.0.112
 * until downloads-page.yml was dispatched by hand.
 *
 * This compares the two, route by route, for every product and platform the router itself lists, so
 * no second copy of the product table lives here. Nothing is written unless --fix is given.
 *
 *   node tools/release/door-reconcile.mjs [--report] [--fix] [--expect product/os=tag]
 *                                         [--door URL] [--truth URL] [--self-test]
 *
 * Exit: 0 the door agrees with the router (or --fix made it agree); 1 it disagrees and nothing was
 * fixed, or the fix did not converge; 2 the comparison could not be made. 2 is never 0.
 */
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const flag = (n) => args.includes('--' + n);
const opt = (n, d = '') => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

const TRUTH = opt('truth', 'https://aethon-dl.aethongroup.workers.dev');
const DOOR = opt('door', 'https://datum-dl.pages.dev');
const FIX = flag('fix');
const EXPECT = opt('expect');

/* Two shapes, because GitHub has two and the door uses the second one today. The download proxy serves
   /gh/<owner>/<repo>/<tag>/<file>; a release asset redirect is
   https://github.com/<owner>/<repo>/releases/download/<tag>/<file>. Only the first was recognised, so on
   2026-12-11 the router and the door agreed on prism-android-v1.0.122 - both 302 to the same asset - and
   this read both as "served no tag": the gate was red on a publish that was correct, and its own failure
   path would have demoted the release. */
const tagIn = (loc) => (String(loc || '').match(/\/gh\/[^/]+\/[^/]+\/([^/]+)\/|\/releases\/download\/([^/]+)\//) || []).slice(1).find(Boolean) || '';

async function read(url, follow) {
  const r = await fetch(url, { redirect: follow ? 'follow' : 'manual', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'aethon-door-check' } });
  return { status: r.status, loc: r.headers.get('location') || '', text: follow ? await r.text() : '' };
}

// The router lists the products and platforms it serves in its own bad_path answer; reading them
// there means this file cannot drift from the table it is checking.
async function served() {
  const r = await read(TRUTH + '/releases', true);
  let j;
  try { j = JSON.parse(r.text); } catch { throw new Error('the router did not answer with JSON: HTTP ' + r.status); }
  if (!Array.isArray(j.products) || !Array.isArray(j.os)) throw new Error('the router answered without its product and platform lists');
  return { products: j.products, oses: j.os };
}

// One judgement, used by the live comparison and by --self-test, so the fixtures exercise the code
// that runs rather than a copy of it.
export function judge(row) {
  // "I could not read this" and "this says the wrong thing" are different facts, and only the second one
  // is the release's fault. A Location this file cannot parse is a comparator problem: it answers with
  // exit 2 (could-not-read) rather than a mismatch, so a shape change in the redirect is never reported
  // as a bad publish.
  if (!row.truth && (row.truthStatus === 200 || row.truthStatus === 302)) {
    row.couldNotRead = true;
    row.problem = 'the router answered ' + row.truthStatus + ' with a redirect this file cannot parse: ' + (row.truthLoc || '(no Location)');
  } else if (!row.truth) row.problem = 'the router served no tag (HTTP ' + row.truthStatus + ')';
  else if (row.doorStatus === 404 && !row.doorCarries) row.note = 'the door does not carry this route at all';
  else if (row.doorStatus === 404) row.problem = 'the door answers 404 for a route its own feed advertises';
  else if (row.doorStatus !== 302) row.problem = 'the door answered ' + row.doorStatus + ' where the router answers 302';
  else if (!row.door) { row.couldNotRead = true; row.problem = 'the door answered 302 with a redirect this file cannot parse: ' + row.doorLoc; }
  else if (row.door !== row.truth) row.problem = 'the door hands out ' + row.door + ' and the router says ' + row.truth;
  return row;
}

export async function compare(routes) {
  const out = [];
  for (const { product, os } of routes) {
    const t = await read(`${TRUTH}/latest/${product}/${os}`, false);
    if (t.status === 404) continue; // the router has no build for this pair either
    const d = await read(`${DOOR}/latest/${product}/${os}`, false);
    const row = { product, os, truth: tagIn(t.loc), truthStatus: t.status, truthLoc: t.loc, door: tagIn(d.loc), doorStatus: d.status, doorLoc: d.loc, doorCarries: true };
    if (d.status === 404) {
      // A hidden product is reachable on the router and deliberately absent from the page. Telling
      // those two apart is what stops this gate from being permanently red on a route that is meant
      // to be absent: the door carries the route only if its own feed answers for it.
      const v = await read(`${DOOR}/version/${product}/${os}`, true);
      row.doorCarries = v.status === 200;
    }
    out.push(judge(row));
  }
  return out;
}

const rowsOf = (res) => res.filter(r => r.problem);

function report(rows) {
  // A difference that is only described in prose reads as a checker that missed something. The routes
  // the door deliberately does not carry are named, counted, and stated as a fraction of what the
  // router serves, so a reader can see the comparison is complete rather than partial.
  const absent = rows.filter(r => r.note);
  if (absent.length) {
    console.log(`the door does not carry ${absent.length} of the ${rows.length} routes the router serves, by design (hidden products): ` +
      absent.map(r => r.product + '/' + r.os).join(', '));
  }
  for (const r of rows.filter(r => r.problem)) console.log(`DRIFT ${r.product}/${r.os}: ${r.problem}`);
  const bad = rowsOf(rows);
  if (!bad.length) {
    console.log(`the door agrees with the router on all ${rows.length - absent.length} routes it carries` +
      (absent.length ? ` (${absent.length} not carried: named above)` : ''));
  }
  return bad;
}

async function fix() {
  console.log('dispatching downloads-page.yml to regenerate the door');
  try {
    execFileSync('gh', ['workflow', 'run', 'downloads-page.yml', '--repo', 'aethongroup/aethon-desktop'], { encoding: 'utf8', stdio: 'inherit' });
  } catch (e) {
    console.log('FAIL: could not dispatch downloads-page.yml (' + String(e.message || e).split('\n')[0] + ') - the door has not moved');
    process.exit(2);
  }
  // The run that was just queued is the newest one; watch it to a conclusion rather than sleeping a
  // guessed number of seconds, because a regenerate that failed must not read as a door that moved.
  let id = '';
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 5000));
    try {
      const j = JSON.parse(execFileSync('gh', ['run', 'list', '--workflow=downloads-page.yml', '--repo', 'aethongroup/aethon-desktop', '--limit', '1', '--json', 'databaseId,status,createdAt'], { encoding: 'utf8' }));
      if (j[0] && j[0].databaseId) { id = String(j[0].databaseId); break; }
    } catch (e) { /* keep waiting: the run may not be listed yet */ }
  }
  if (!id) { console.log('FAIL: the dispatch produced no run I could find - the door has not moved'); process.exit(2); }
  console.log('watching downloads-page.yml run ' + id);
  try {
    execFileSync('gh', ['run', 'watch', id, '--repo', 'aethongroup/aethon-desktop', '--exit-status', '--interval', '10'], { stdio: 'inherit' });
  } catch {
    console.log('FAIL: downloads-page.yml run ' + id + ' did not conclude green - the door has not moved');
    process.exit(2);
  }
}

if (flag('self-test')) {
  // Three fixtures through the same judge the live run uses, so the drift branches are exercised and
  // not only the clean one. A gate that has only ever been asked to pass is not a gate.
  const cases = [
    ['agree', { product: 'p', os: 'o', truth: 'x-v1', truthStatus: 200, door: 'x-v1', doorStatus: 302, doorLoc: '/gh/a/b/x-v1/f', doorCarries: true }, false],
    ['door behind', { product: 'p', os: 'o', truth: 'x-v2', truthStatus: 200, door: 'x-v1', doorStatus: 302, doorLoc: '/gh/a/b/x-v1/f', doorCarries: true }, true],
    ['agree, release-asset shape', { product: 'p', os: 'o', truth: 'x-v1', truthStatus: 302, door: 'x-v1', doorStatus: 302, doorLoc: 'https://github.com/a/b/releases/download/x-v1/f.apk', doorCarries: true }, false],
    ['door has no route it advertises', { product: 'p', os: 'o', truth: 'x-v2', truthStatus: 200, door: '', doorStatus: 404, doorLoc: '', doorCarries: true }, true],
    ['hidden product absent from the door', { product: 'p', os: 'o', truth: 'x-v2', truthStatus: 200, door: '', doorStatus: 404, doorLoc: '', doorCarries: false }, false],
    ['door redirect unreadable', { product: 'p', os: 'o', truth: 'x-v1', truthStatus: 302, truthLoc: '/releases/download/x-v1/f', door: '', doorStatus: 302, doorLoc: 'https://example.invalid/opaque', doorCarries: true }, true],
    ['router redirect unreadable', { product: 'p', os: 'o', truth: '', truthStatus: 302, truthLoc: 'https://example.invalid/opaque', door: 'x-v1', doorStatus: 302, doorLoc: '/releases/download/x-v1/f', doorCarries: true }, true],
  ];
  let bad = 0;
  for (const [name, row, wantDrift] of cases) {
    const j = judge({ ...row });
    const got = j.problem ? 1 : 0;
    const ok = wantDrift ? got === 1 : got === 0;
    console.log((ok ? 'ok: ' : 'FAIL: ') + name + ' -> ' + (j.problem || j.note || 'no drift'));
    if (!ok) bad++;
  }
  if (bad) { console.log('FAIL: the comparator does not judge these the way it must'); process.exit(1); }
  console.log('PASS: the comparator tells agreement, a lagging door, a missing route and a hidden product apart');
  process.exit(0);
}

let servedList;
try { servedList = await served(); } catch (e) {
  console.log('FAIL: cannot read the routes the router serves: ' + e.message + ' - nothing was compared');
  process.exit(2);
}
const routes = [];
for (const product of servedList.products) for (const os of servedList.oses) routes.push({ product, os });

if (EXPECT) {
  // A publisher runs inside the router's own ten-minute release-list cache, so the cached /latest is
  // not the truth here - the fresh resolution is. That costs three GitHub calls, once per release,
  // for one route. Everything else is printed and not judged: a publisher is not answerable for
  // another product's door.
  const [key, want] = EXPECT.split('=');
  const [product, os] = key.split('/');
  if (!product || !os || !want) { console.log('FAIL: --expect must be product/os=tag'); process.exit(2); }
  const fresh = await read(`${TRUTH}/version/${product}/${os}?refresh=1`, true);
  let ftag = '';
  try { ftag = JSON.parse(fresh.text).tag || ''; } catch { /* reported below */ }
  if (!ftag) { console.log('FAIL: the router gave no fresh resolution for ' + key + ' (HTTP ' + fresh.status + ') - the door cannot be judged against it'); process.exit(2); }
  let d = await read(`${DOOR}/latest/${product}/${os}`, false);
  let dtag = tagIn(d.loc);
  if (FIX && dtag !== want) {
    await fix();
    d = await read(`${DOOR}/latest/${product}/${os}`, false);
    dtag = tagIn(d.loc);
  }
  const rows = await compare(routes);
  report(rows);
  if (ftag !== want) { console.log('FAIL: the router resolves ' + key + ' to ' + ftag + ', not the ' + want + ' that was just published'); process.exit(1); }
  if (!dtag && d.status === 302) {
    console.log('FAIL: could not read the door for ' + key + ' - it answered 302 to a Location this file cannot parse (' + d.loc + '). That is a comparator problem, not a publish problem, and nothing was judged.');
    process.exit(2);
  }
  if (dtag !== want) {
    console.log('FAIL: the door hands out ' + (dtag || 'nothing (HTTP ' + d.status + ')') + ' for ' + key + ' and the build just published is ' + want);
    process.exit(1);
  }
  console.log('ok: the router resolves ' + key + ' to ' + ftag + ' and the door hands out ' + dtag + ', the build just published');
  process.exit(0);
}

let rows = await compare(routes);
let bad = report(rows);
if (bad.length && FIX) {
  await fix();
  rows = await compare(routes);
  bad = report(rows);
}
const unreadable = rows.filter(r => r.couldNotRead);
if (unreadable.length) {
  console.log('FAIL: ' + unreadable.length + ' of ' + rows.length + ' routes could not be read at all (' + unreadable.map(r => r.product + '/' + r.os).join(', ') + '). Could-not-read, not a mismatch: nothing here says the door is wrong.');
  process.exit(2);
}
if (bad.length) {
  console.log('FAIL: ' + bad.length + ' of ' + rows.length + ' routes on the door disagree with the router');
  process.exit(1);
}
process.exit(0);
