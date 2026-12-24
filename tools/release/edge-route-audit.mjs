#!/usr/bin/env node
// Read-only audit of the /latest/* routes, reported per host and naming the host on every line.
//
// Two hosts answer /latest/<product>/<os> and they are not the same object:
//
//   the Worker   aethon-dl.aethongroup.workers.dev - resolves live, against the release list, at request time.
//   the Pages    datum-dl.pages.dev                - a static _redirects snapshot, frozen when the publisher
//                                                    last regenerated the directory.
//
// On 2026-12-11 a careful lane read the Worker at 00:25:50 and the Pages host at 00:28:20, saw two different
// prism-web tags, and concluded the Worker had gone backwards. It had not: the two readings were two
// different hosts. That is the whole reason this file exists, and the reason every line below says which
// host it measured. A comparison that does not name its host is not a measurement.
//
// It reports. It does not refuse, and it exits 0 even when it finds something: the refusal belongs to the
// step that writes the served tree (derive-downloads.mjs --edge-from-worker). A read-only check that can
// fail the job it sits in is a check that gets switched off by whoever is on call next - and it takes the
// freshness check above it down with it.
import fs from 'node:fs';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};

const FEED = arg('feed', 'downloads');
const WORKER = arg('worker', 'https://aethon-dl.aethongroup.workers.dev');
const PAGES = arg('pages', 'https://datum-dl.pages.dev');
const SAMPLE = Number(arg('sample', '0'));
/* A FIFTH OF THE ROUTES PER RUN, ROTATING. Measured 2026-12-23: feed-freshness ran 200 times in one day and
 * this walk asks every /latest route on two hosts, 188 requests per walk, against an account whose free
 * daily allowance is spent by the whole fleet. A freshness check that walks every route on every run finds
 * a stale edge on its first pass; it does not need to find it on all 200. --slice k/n takes every nth route
 * starting at k-1 and the caller rotates k, so each run asks a fifth and every route is still walked within
 * a day. The slice is printed, so a line in the log names what this run covered instead of implying it
 * covered everything: a partial walk that reads like a full one is the same defect as a skip that reads
 * like a pass. */
const SLICE = arg('slice', '');
/* One route at a time, by default. This read the feed eight routes at once, and a parallel reader
 * against a host that throttles is a proof that can take the product down while it proves the product
 * is up: measured 2026-12-12, a lane's own burst got the host answering 429 and every download link in
 * the product was dead for as long as it lasted. A check may read the feed once per run, and may not
 * read it in parallel. --pool exists for a deliberate exception and defaults to 1. */
const POOL = Math.max(1, Number(arg('pool', '1')));
const PAUSE_MS = Math.max(0, Number(arg('pause-ms', '250')));
const TIMEOUT_MS = Number(arg('timeout', '20000'));
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const SUMMARY = process.env.GITHUB_STEP_SUMMARY || '';

const tagOf = (url) => {
  const m = /\/releases\/download\/([^/]+)\//.exec(url || '');
  return m ? m[1] : null;
};

const say = (line = '') => console.log(line);
const summary = [];
const sum = (line) => summary.push(line);

function couldNotMeasure(why) {
  say(`COULD NOT MEASURE: ${why}`);
  sum(`**edge route audit: COULD NOT MEASURE** - ${why}`);
  flushSummary();
  process.exit(0);
}

function flushSummary() {
  if (!SUMMARY) return;
  try {
    fs.appendFileSync(SUMMARY, `${summary.join('\n')}\n`);
  } catch (e) {
    say(`(could not write the step summary: ${e.message})`);
  }
}

// The expected answer for each route is the rule the publisher would write: the feed's own _redirects,
// derived from the release feed. Not the releases API: the newest thirty releases in this repo are all
// drafts from other lanes, so a list of releases answers "nothing published" while a dozen are live.
const redirectsPath = `${FEED}/_redirects`;
if (!fs.existsSync(redirectsPath)) couldNotMeasure(`there is no generated feed at ${redirectsPath}, so there is nothing to compare either host against`);

const routes = fs
  .readFileSync(redirectsPath, 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l.startsWith('/latest/'))
  .map((l) => {
    const [from, to] = l.split(/\s+/);
    const [, , product, os] = from.split('/');
    return { route: from, product, os, expected: to, expectedTag: tagOf(to) };
  });

if (!routes.length) couldNotMeasure(`${redirectsPath} carries no /latest rule, so there is no route to audit`);

let targets = routes;
if (SLICE) {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(SLICE);
  if (!m) couldNotMeasure(`--slice must be k/n with 1 <= k <= n (got "${SLICE}")`);
  const k = Number(m[1]), n = Number(m[2]);
  if (!(n >= 1 && k >= 1 && k <= n)) couldNotMeasure(`--slice must be k/n with 1 <= k <= n (got "${SLICE}")`);
  targets = routes.filter((_, i) => i % n === k - 1);
  say(`SLICE ${k}/${n}: asking ${targets.length} of ${routes.length} /latest routes this run (every ${n}th, offset ${k - 1}); the other ${routes.length - targets.length} are asked on the other slices, so this run does not cover them`);
  sum(`slice **${k}/${n}** - ${targets.length} of ${routes.length} /latest routes walked this run`);
}
if (SAMPLE > 0) {
  // Evenly spaced, so a sample is not the same three platforms every time.
  const step = Math.max(1, Math.floor(routes.length / SAMPLE));
  targets = routes.filter((_, i) => i % step === 0).slice(0, SAMPLE);
}

async function location(host, route) {
  try {
    const res = await fetch(`${host}${route}`, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'user-agent': 'aethon-edge-route-audit' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const loc = res.headers.get('location');
    if (loc) return { status: res.status, url: new URL(loc, host).toString() };
    return { status: res.status, url: null };
  } catch (e) {
    return { status: null, url: null, error: e.name === 'TimeoutError' ? 'timed out' : e.message };
  }
}

// Publish times, so "behind" can be said in minutes rather than left as two opaque tags.
let publishedAt = new Map();
try {
  const res = await fetch('https://api.github.com/repos/aethongroup/aethon-desktop/releases?per_page=100', {
    headers: { accept: 'application/vnd.github+json', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.ok) {
    for (const r of await res.json()) publishedAt.set(r.tag_name, r.published_at || r.created_at);
  } else {
    say(`(the release list answered ${res.status}; publish times are unknown in this run)`);
  }
} catch (e) {
  say(`(the release list could not be read: ${e.message}; publish times are unknown in this run)`);
}

const rows = new Array(targets.length);
let next = 0;
let stopped = '';
async function worker() {
  while (next < targets.length && !stopped) {
    const i = next++;
    const r = targets[i];
    const w = await location(WORKER, r.route);
    /* A 429 is a stop signal, not a retry and not a verdict about the route: the throttle is the
       finding, and every row after it would be measuring the throttle rather than the feed. */
    if (w.status === 429) { stopped = `the Worker answered 429 at ${r.route}`; return; }
    if (POOL === 1 && PAUSE_MS) await new Promise((res) => setTimeout(res, PAUSE_MS));
    const p = await location(PAGES, r.route);
    if (p.status === 429) { stopped = `the site answered 429 at ${r.route}`; return; }
    rows[i] = { ...r, worker: w, pages: p, workerTag: tagOf(w.url), pagesTag: tagOf(p.url) };
    if (POOL === 1 && PAUSE_MS) await new Promise((res) => setTimeout(res, PAUSE_MS));
  }
}
await Promise.all(Array.from({ length: Math.min(POOL, targets.length) }, worker));
if (stopped) {
  const done = rows.filter(Boolean).length;
  console.error(`COULD-NOT-MEASURE: ${stopped}, after ${done} of ${targets.length} route(s). The host is throttling this run, so the routes that were not read say nothing about the feed - this is not a red about a route.`);
  process.exit(3);
}

const describe = (h) => (h.error ? `no answer (${h.error})` : h.url ? `${h.status} -> ${h.url}` : `answered ${h.status} with no Location`);
const minutes = (a, b) => {
  const ta = Date.parse(publishedAt.get(a) || '');
  const tb = Date.parse(publishedAt.get(b) || '');
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return null;
  return Math.round((tb - ta) / 60000);
};

const workerDiffers = rows.filter((r) => !r.worker.error && r.worker.url && r.worker.url !== r.expected);
const workerSilent = rows.filter((r) => !r.worker.url);
const pagesDiffers = rows.filter((r) => r.pages.url && r.worker.url && r.pages.url !== r.worker.url);
const pagesSilent = rows.filter((r) => !r.pages.url);
const pagesAgreesWorkerButNotFeed = rows.filter((r) => r.pages.url && r.worker.url && r.pages.url === r.worker.url && r.worker.url !== r.expected);

// A machine-readable form, for whoever wants to act on this without scraping a log. The audit itself
// still never refuses: a consumer decides what a difference means for its own gate.
const report = {
  generated_at: new Date().toISOString(),
  worker_host: WORKER,
  pages_host: PAGES,
  expected_source: redirectsPath,
  routes_in_feed: routes.length,
  routes_read: rows.length,
  worker: {
    agree: rows.length - workerDiffers.length - workerSilent.length,
    differ: workerDiffers.length,
    silent: workerSilent.length,
    differs: workerDiffers.map((r) => ({ route: r.route, worker: r.worker.url, expected: r.expected, worker_tag: r.workerTag, expected_tag: r.expectedTag })),
  },
  pages: {
    agree: rows.length - pagesDiffers.length - pagesSilent.length,
    differ: pagesDiffers.length,
    silent: pagesSilent.length,
    differs: pagesDiffers.map((r) => ({ route: r.route, pages: r.pages.url, worker: r.worker.url, pages_tag: r.pagesTag, worker_tag: r.workerTag })),
  },
  agree_with_each_other_but_not_the_feed: pagesAgreesWorkerButNotFeed.map((r) => r.route),
};
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
  flushSummary();
  process.exit(0);
}
say(`edge route audit: ${rows.length} of ${routes.length} /latest route(s), read ${new Date().toISOString()}`);
say('');
say(`READ FROM: ${WORKER}   (the Worker, resolves live)`);
say(`READ FROM: ${PAGES}    (the Pages snapshot, frozen at the last regeneration)`);
say(`EXPECTED FROM: ${redirectsPath}   (the rule the publisher would write from the release feed)`);
say('');
say(`WORKER ${WORKER}`);
say(`  ${rows.length - workerDiffers.length - workerSilent.length} route(s) name the newest published release`);
say(`  ${workerDiffers.length} route(s) name something else`);
say(`  ${workerSilent.length} route(s) answered nothing`);
for (const r of workerDiffers) {
  const m = minutes(r.workerTag, r.expectedTag);
  say(`    ${r.route}`);
  say(`      WORKER   names ${r.workerTag || r.worker.url}${m === null ? '' : ` (${m > 0 ? `${m} min older than` : `${-m} min newer than`} the newest release)`}`);
  say(`      EXPECTED names ${r.expectedTag || r.expected}`);
}
for (const r of workerSilent) say(`    ${r.route}: WORKER ${describe(r.worker)}`);
say('');
say(`PAGES SNAPSHOT ${PAGES} vs WORKER ${WORKER}`);
say(`  ${rows.length - pagesDiffers.length - pagesSilent.length} route(s) answer what the Worker answers`);
say(`  ${pagesDiffers.length} route(s) answer something else, which is a person clicking a download on the Pages host and getting an older build`);
say(`  ${pagesSilent.length} route(s) answered nothing`);
for (const r of pagesDiffers) {
  const m = minutes(r.pagesTag, r.workerTag);
  say(`    ${r.route}`);
  say(`      PAGES SNAPSHOT names ${r.pagesTag || r.pages.url}${m === null ? '' : ` (${m > 0 ? `${m} min older than` : `${-m} min newer than`} the Worker)`}`);
  say(`      WORKER         names ${r.workerTag || r.worker.url}`);
}
for (const r of pagesSilent) say(`    ${r.route}: PAGES SNAPSHOT ${describe(r.pages)}`);
if (pagesAgreesWorkerButNotFeed.length) {
  say('');
  say(`  ${pagesAgreesWorkerButNotFeed.length} route(s) where both hosts agree with each other and disagree with the feed: the publisher has not run since the release`);
}
say('');
if (!workerDiffers.length && !workerSilent.length && !pagesDiffers.length && !pagesSilent.length) {
  say('VERDICT: both hosts name the newest published release on every route audited.');
} else {
  say(`VERDICT: reported, not refused. WORKER ${WORKER}: ${workerDiffers.length} differing, ${workerSilent.length} silent. PAGES SNAPSHOT ${PAGES}: ${pagesDiffers.length} differing from the Worker, ${pagesSilent.length} silent.`);
}

sum(`### Edge route audit (read-only, reports only)`);
sum('');
sum(`- read from **Worker** \`${WORKER}\`: ${workerDiffers.length} of ${rows.length} route(s) differ from the newest published release, ${workerSilent.length} silent`);
sum(`- read from **Pages snapshot** \`${PAGES}\`: ${pagesDiffers.length} of ${rows.length} route(s) differ from the Worker, ${pagesSilent.length} silent`);
sum(`- expected from \`${redirectsPath}\`, derived from the release feed`);
if (pagesDiffers.length) {
  sum('');
  sum('| route | Pages snapshot | Worker |');
  sum('| --- | --- | --- |');
  for (const r of pagesDiffers.slice(0, 20)) sum(`| ${r.route} | ${r.pagesTag || r.pages.url} | ${r.workerTag || r.worker.url} |`);
  if (pagesDiffers.length > 20) sum(`| ... | ${pagesDiffers.length - 20} more | |`);
}
flushSummary();
process.exit(0);
