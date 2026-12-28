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
 * Exit: 0 the door agrees with the router (or --fix made it agree); 1 a well-formed answer names a
 * different tag, so the door really does hand out the wrong build; 3 the comparison could not be made -
 * a 5xx, a timeout, a connection failure, a 4xx that is not the door's own 404, an unparseable Location,
 * or a bad argument. The fleet's scheme is 0 pass, 1 fail, 3 could-not-measure: 2 is not used anywhere,
 * because a lane that reads another lane's code must not have to guess which scheme it is reading.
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
/* The door answers some routes with its own one-hop relative redirect before the asset:
   /latest/prism/android -> /dl/prism/android -> the release asset. tagIn only reads an asset URL, so that
   first hop was read as "a redirect this file cannot parse" and every route shaped that way printed DRIFT.
   Measured 2026-12-14: eighteen routes, and prism/android was handing out exactly the tag the router named.
   A comparator that cannot follow the door's own redirect is the instrument at fault, not the publish. */
const resolveHop = (loc, doorBase) => (String(loc || '').startsWith('/') ? new URL(loc, doorBase).toString() : '');

const tagIn = (loc) => (String(loc || '').match(/\/gh\/[^/]+\/[^/]+\/([^/]+)\/|\/releases\/download\/([^/]+)\//) || []).slice(1).find(Boolean) || '';

async function read(url, follow) {
  try {
    const r = await fetch(url, { redirect: follow ? 'follow' : 'manual', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'aethon-door-check' } });
    return { status: r.status, loc: r.headers.get('location') || '', text: follow ? await r.text() : '', url: r.url || '' };
  } catch (e) {
    // A timeout, a refused connection, a DNS failure: the thing was not read. Status 0 carries that to
    // the judgement instead of crashing the gate or, worse, being reported as the release's fault.
    return { status: 0, loc: '', text: '', url: '', error: String((e && e.message) || e).split('\n')[0] };
  }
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
/* One rule decides which fault it is. A well-formed answer that names a different tag is a mismatch and
   exit 1 - only the door saying a definite wrong thing is the release's problem. Everything else that
   stops the comparison - a 5xx, a timeout, a refused connection, a 4xx that is not the door's own 404, or
   a Location this file cannot parse, from either side - is could-not-read and exit 2. Measured
   2026-12-11: a comparator that reported both with one code came one attempt from demoting a correct
   release because it could not read GitHub's redirect, and an edge having a bad night must not read as a
   bad publish either. */
const unreadableStatus = (s) => s === 0 || s === undefined || s === null || s >= 500 || (s >= 400 && s < 500 && s !== 404);

export function judge(row) {
  if (unreadableStatus(row.truthStatus)) {
    row.couldNotRead = true;
    row.problem = 'could not read the router (HTTP ' + row.truthStatus + ')';
  } else if (!row.truth) {
    row.couldNotRead = true;
    row.problem = 'the router answered ' + row.truthStatus + ' with a redirect this file cannot parse: ' + (row.truthLoc || '(no Location)');
  } else if (row.doorStatus === 404 && !row.doorCarries) row.note = 'the door does not carry this route at all';
  else if (unreadableStatus(row.doorStatus)) {
    row.couldNotRead = true;
    row.problem = 'could not read the door (HTTP ' + row.doorStatus + ')';
  } else if (row.doorStatus === 404) row.problem = 'the door answers 404 for a route its own feed advertises';
  else if (row.doorStatus !== 302) {
    row.couldNotRead = true;
    row.problem = 'the door answered ' + row.doorStatus + ' where the router answers 302, which is not an answer about this release';
  } else if (!row.door) {
    row.couldNotRead = true;
    row.problem = 'the door answered 302 with a redirect this file cannot parse: ' + row.doorLoc;
  } else if (row.door !== row.truth) row.problem = 'the door hands out ' + row.door + ' and the router says ' + row.truth;
  return row;
}

/* One door route, with the door's own one-hop relative redirect followed: the tag it hands out, the status it
   answered with, and the Location that named the tag. Both the fleet comparison and the publisher's --expect
   read go through this, so a shape the comparator cannot follow can never be judged in one place and read in
   another. */
/* One route on either host, with a one-hop relative redirect followed. Both sides need this, and only the
   door had it: the router now answers /latest/<product>/<os> with its own relative hop onto /dl on the same
   host, which then redirects to the asset. tagIn reads an asset URL, so on the router side that first hop
   was "a redirect this file cannot parse" and three sentrix routes printed DRIFT on 2026-12-16 while the
   door was handing out exactly the tag the router named. The instrument was at fault, not either host. */
async function routeAnswer(url, base) {
  const r = await read(url, false);
  let tag = tagIn(r.loc), loc = r.loc;
  if (!tag && r.status === 302) {
    const hopUrl = resolveHop(r.loc, base || url);
    if (hopUrl) {
      const hop = await read(hopUrl, false);
      if (hop.status === 302 && tagIn(hop.loc)) { tag = tagIn(hop.loc); loc = hop.loc; }
      else {
        // The hop answered with the file itself rather than a redirect at it: the final URL is the asset.
        const fin = await read(hopUrl, true);
        if (tagIn(fin.url || '')) { tag = tagIn(fin.url); loc = fin.url; }
      }
    }
  }
  return { status: r.status, loc, tag };
}

async function doorRoute(product, os) {
  return routeAnswer(`${DOOR}/latest/${product}/${os}`, DOOR);
}

export async function compare(routes) {
  const out = [];
  for (const { product, os } of routes) {
    const t = await routeAnswer(`${TRUTH}/latest/${product}/${os}`, TRUTH);
    if (t.status === 404) continue; // the router has no build for this pair either
    const dr = await doorRoute(product, os);
    const row = { product, os, truth: t.tag, truthStatus: t.status, truthLoc: t.loc, door: dr.tag, doorStatus: dr.status, doorLoc: dr.loc, doorCarries: true };
    if (dr.status === 404) {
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
  if (process.env.FEED_REBUILD_SUSPENDED !== '0') {
    console.log('SUSPENDED: not dispatching downloads-page.yml - every ask is an arrival in one concurrency group and a third arrival cancels the pending generation, so the scheduled generation is the only writer until the one-writer mark lands (tools/release/feed-dirty.sh). Delete this block to restore.');
    return;
  }
  console.log('dispatching downloads-page.yml to regenerate the door');
  try {
    execFileSync('gh', ['workflow', 'run', 'downloads-page.yml', '--repo', 'aethongroup/aethon-desktop'], { encoding: 'utf8', stdio: 'inherit' });
  } catch (e) {
    console.log('FAIL: could not dispatch downloads-page.yml (' + String(e.message || e).split('\n')[0] + ') - the door has not moved');
    process.exit(3);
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
  if (!id) { console.log('FAIL: the dispatch produced no run I could find - the door has not moved'); process.exit(3); }
  console.log('watching downloads-page.yml run ' + id);
  try {
    execFileSync('gh', ['run', 'watch', id, '--repo', 'aethongroup/aethon-desktop', '--exit-status', '--interval', '10'], { stdio: 'inherit' });
  } catch {
    /* A cancelled run is not a verdict about the door. The workflow serialises itself, so when a newer
       run takes the slot the older one is cancelled by concurrency - which means the run this watch was
       following did not fail, it was replaced. On 2026-12-15 that read as "did not conclude green" and
       refused a door that had nothing wrong with it (run 49631047220, cancelled, superseded by a newer
       one). Follow the successor once; refuse only when nothing superseded the run, and say which run
       it was either way. */
    const info = runInfo(id);
    const conclusion = info && info.conclusion ? info.conclusion : 'unknown';
    if (conclusion === 'cancelled') {
      const next = successorOf(id);
      if (next && String(next.databaseId) !== String(id)) {
        console.log(`run ${id} was cancelled - superseded by run ${next.databaseId} (${next.status}${next.conclusion ? '/' + next.conclusion : ''}). Watching that one instead; a cancellation with a successor is not a verdict.`);
        try {
          execFileSync('gh', ['run', 'watch', String(next.databaseId), '--repo', 'aethongroup/aethon-desktop', '--exit-status', '--interval', '10'], { stdio: 'inherit' });
        } catch {
          const ni = runInfo(String(next.databaseId));
          console.log(`COULD-NOT-RUN: run ${next.databaseId} - the one that superseded ${id} - concluded ${ni && ni.conclusion ? ni.conclusion : 'unknown'}, so the door has not moved and nothing about the door was measured. Both runs named here: ${id} (cancelled), ${next.databaseId}.`);
          process.exit(3);
        }
      } else {
        console.log(`COULD-NOT-RUN: downloads-page.yml run ${id} was cancelled and no run superseded it, so the door has not moved and nothing about the door was measured.`);
        process.exit(3);
      }
    } else {
      console.log(`FAIL: downloads-page.yml run ${id} did not conclude green (${conclusion}) - the door has not moved`);
      process.exit(3);
    }
  }
}

/* The conclusion of one run, and the newest run that could have superseded it. Both read through gh so
   this file keeps its one dependency; a read that fails returns null and the caller says so rather than
   guessing. */
function runInfo(id) {
  try {
    return JSON.parse(execFileSync('gh', ['run', 'view', String(id), '--repo', 'aethongroup/aethon-desktop', '--json', 'status,conclusion,createdAt'], { encoding: 'utf8' }));
  } catch { return null; }
}
function successorOf(id) {
  try {
    const list = JSON.parse(execFileSync('gh', ['run', 'list', '--workflow=downloads-page.yml', '--repo', 'aethongroup/aethon-desktop', '--limit', '5', '--json', 'databaseId,status,conclusion,createdAt'], { encoding: 'utf8' }));
    const me = runInfo(id);
    if (!Array.isArray(list) || !list.length) return null;
    const newer = list.filter((r) => String(r.databaseId) !== String(id) && (!me || String(r.createdAt) > String(me.createdAt)));
    newer.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return newer[0] || null;
  } catch { return null; }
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
    ['door redirect unreadable', { product: 'p', os: 'o', truth: 'x-v1', truthStatus: 302, truthLoc: '/releases/download/x-v1/f', door: '', doorStatus: 302, doorLoc: 'https://example.invalid/opaque', doorCarries: true }, true, true],
    ['router redirect unreadable', { product: 'p', os: 'o', truth: '', truthStatus: 302, truthLoc: 'https://example.invalid/opaque', door: 'x-v1', doorStatus: 302, doorLoc: '/releases/download/x-v1/f', doorCarries: true }, true, true],
    ['router 500', { product: 'p', os: 'o', truth: '', truthStatus: 500, door: 'x-v1', doorStatus: 302, doorLoc: '/releases/download/x-v1/f', doorCarries: true }, true, true],
    ['door 502', { product: 'p', os: 'o', truth: 'x-v1', truthStatus: 302, truthLoc: '/releases/download/x-v1/f', door: '', doorStatus: 502, doorLoc: '', doorCarries: true }, true, true],
    ['door unreachable', { product: 'p', os: 'o', truth: 'x-v1', truthStatus: 302, truthLoc: '/releases/download/x-v1/f', door: '', doorStatus: 0, doorLoc: '', doorCarries: true }, true, true],
  ];
  let bad = 0;
  for (const [name, row, wantDrift, wantUnreadable] of cases) {
    const j = judge({ ...row });
    const got = j.problem ? 1 : 0;
    const okKind = wantUnreadable ? j.couldNotRead === true : !j.couldNotRead;
    const ok = (wantDrift ? got === 1 : got === 0) && okKind;
    console.log((ok ? 'ok: ' : 'FAIL: ') + name + ' -> ' + (j.problem || j.note || 'no drift') + (j.couldNotRead ? ' [could-not-read]' : ''));
    if (!ok) bad++;
  }
  // The door's one-hop relative redirect, resolved rather than read as an unparseable answer. An asset URL is
  // already absolute and must not be treated as a hop.
  const hopOk = resolveHop('/dl/prism/android', 'https://datum-dl.pages.dev') === 'https://datum-dl.pages.dev/dl/prism/android'
    && resolveHop('https://github.com/a/b/releases/download/x-v1/f', 'https://datum-dl.pages.dev') === '';
  console.log((hopOk ? 'ok: ' : 'FAIL: ') + "the door's one-hop relative redirect resolves to an absolute URL, and an asset URL is not a hop");
  if (!hopOk) bad++;
  if (bad) { console.log('FAIL: the comparator does not judge these the way it must'); process.exit(1); }
  // The count, in the shape tools/ci/lint-fixture-coverage.py reads: a suite that prints its result without
  // saying how many cases it ran is a suite the record counts as having none.
  console.log('door-reconcile self-test: ' + (cases.length + 1) + ' of ' + (cases.length + 1) + ' cases behave - the comparator tells agreement, a lagging door, a missing route and a hidden product apart');
  process.exit(0);
}

let servedList;
try { servedList = await served(); } catch (e) {
  console.log('FAIL: cannot read the routes the router serves: ' + e.message + ' - nothing was compared');
  process.exit(3);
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
  if (!product || !os || !want) { console.log('FAIL: --expect must be product/os=tag'); process.exit(3); }
  const fresh = await read(`${TRUTH}/version/${product}/${os}?refresh=1`, true);
  let ftag = '';
  try { ftag = JSON.parse(fresh.text).tag || ''; } catch { /* reported below */ }
  if (!ftag) { console.log('FAIL: the router gave no fresh resolution for ' + key + ' (HTTP ' + fresh.status + ') - the door cannot be judged against it'); process.exit(3); }
  let d = await doorRoute(product, os);
  let dtag = d.tag;
  if (FIX && dtag !== want) {
    await fix();
    d = await doorRoute(product, os);
    dtag = d.tag;
  }
  const rows = await compare(routes);
  report(rows);
  if (ftag !== want) { console.log('FAIL: the router resolves ' + key + ' to ' + ftag + ', not the ' + want + ' that was just published'); process.exit(1); }
  if (d.status === 0 || d.status >= 500 || (d.status >= 400 && d.status < 500 && d.status !== 404)) {
    console.log('FAIL: could not read the door for ' + key + ' (HTTP ' + d.status + ') - nothing was judged about the release');
    process.exit(3);
  }
  if (!dtag && d.status === 302) {
    console.log('FAIL: could not read the door for ' + key + ' - it answered 302 to a Location this file cannot parse (' + d.loc + '). That is a comparator problem, not a publish problem, and nothing was judged.');
    process.exit(3);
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
  console.log('FAIL: ' + unreadable.length + ' of ' + rows.length + ' routes could not be read at all (' + unreadable.map(r => r.product + '/' + r.os + ': ' + r.problem).join('; ') + '). Could-not-read, not a mismatch: nothing here says a release is wrong.');
  process.exit(3);
}
if (bad.length) {
  console.log('FAIL: ' + bad.length + ' of ' + rows.length + ' routes on the door disagree with the router');
  process.exit(1);
}
process.exit(0);
