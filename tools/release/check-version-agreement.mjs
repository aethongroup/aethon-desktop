/* The static version map and the worker's own answer for the same path must agree.
 *
 * The generation writes one document per route - downloads/version/<product>/<os> - and Pages serves
 * it with no worker in front of it. The worker answers the same path from the same feed. Two writers
 * of one fact is the defect this repository has spent December removing, and a static file that
 * silently diverges from the thing it replaced is that defect in a new place: the file would keep
 * answering after the worker had moved, and nobody would see it until a person downloaded the wrong
 * build or was told "up to date" about a release that exists.
 *
 * So: read the feed, then ask both sides for every route the feed names, and compare what a client
 * would be told. A route the feed calls a build must come back a build on both sides with the same
 * version, tag, file, url, size, sha256 and published date. A route the feed withholds must come back
 * withheld on both sides, with the worker's refusal naming the same code the document does. Nothing
 * else is agreement.
 *
 * This check is a comparison, not a proof of freshness: the two are published by separate deploys and
 * converge separately, so a route whose generation stamp differs from the feed's is printed as a note
 * rather than failed - the note says which generation each side is carrying, which is what a reader
 * needs and what a red would have hidden behind a propagation state.
 *
 * Usage: node tools/release/check-version-agreement.mjs [--pages URL] [--worker URL] [--only product]
 *
 * Exit 0 every route agrees, 1 a route disagrees (both answers printed), 3 COULD-NOT-RUN: a side could
 * not be read inside the budget, and a route that could not be read is not a route that agreed.
 */
import process from 'node:process';

const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const PAGES = arg('pages', 'https://datum-dl.pages.dev').replace(/\/+$/, '');
const WORKER = arg('worker', 'https://aethon-dl.aethongroup.workers.dev').replace(/\/+$/, '');
const ONLY = arg('only', null);

/* A bounded budget, not a hope: four attempts, 2s then 4s then 8s, each with its own timeout, and the
   total wait is printed when a side gives up. A 404 from the worker is an answer (a withheld route),
   so it is returned rather than retried; a 429, a 5xx or a network error is not an answer and is. */
const ATTEMPTS = 4;
const TIMEOUT_MS = 20000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, { want404 = false } = {}) {
  const started = Date.now();
  let last = '';
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': 'check-version-agreement', 'cache-control': 'no-cache' },
        signal: ctl.signal,
      });
      const text = await res.text();
      let body = null;
      try { body = JSON.parse(text); } catch { body = null; }
      if (res.ok && body) return { ok: true, status: res.status, body, url };
      if (res.status === 404 && want404 && body) return { ok: true, status: 404, body, url };
      last = `HTTP ${res.status}${body ? '' : ' with a body that is not JSON'}`;
      /* An answer that is not a transient state is not worth a second attempt: a 404 the caller did not
         ask for, or a 200 that is not JSON, will say the same thing in eight seconds. */
      if (res.status < 500 && res.status !== 429 && res.status !== 404) break;
    } catch (e) {
      last = String((e && e.name === 'AbortError') ? `no answer in ${TIMEOUT_MS / 1000}s` : (e && e.message) || e);
    } finally {
      clearTimeout(timer);
    }
    if (attempt < ATTEMPTS) await sleep(Math.min(8000, 2000 * Math.pow(2, attempt - 1)));
  }
  return { ok: false, url, why: last, waited: Math.round((Date.now() - started) / 1000) };
}

const platformList = (feed) => {
  const seen = new Set();
  for (const body of Object.values(feed.products || {})) {
    for (const os of Object.keys(body.platforms || {})) seen.add(os);
    for (const os of Object.keys(body.unavailable || {})) seen.add(os);
  }
  return [...seen].sort();
};

const BUILD_FIELDS = ['version', 'tag', 'file', 'url', 'size', 'sha256', 'published'];
const show = (v) => (v === undefined ? 'absent' : JSON.stringify(v));

const feed = await get(`${PAGES}/versions.json`);
if (!feed.ok) {
  console.log(`COULD-NOT-RUN: the feed at ${feed.url} could not be read (${feed.why}) after ${feed.waited}s. Nothing was compared, so this is not a verdict about any route.`);
  process.exit(3);
}
const feedGenerated = feed.body.generated || null;
const products = Object.keys(feed.body.products || {});
if (!products.length) {
  console.log(`COULD-NOT-RUN: ${feed.url} answered 200 but names no products, so there is no route to compare. An empty feed is not an agreeing one.`);
  process.exit(3);
}
const platforms = platformList(feed.body);
if (!platforms.length) {
  console.log(`COULD-NOT-RUN: ${feed.url} names products but no platform on any of them, so there is no route to compare.`);
  process.exit(3);
}
const selected = ONLY ? products.filter((p) => p === ONLY) : products;
if (ONLY && !selected.length) {
  console.log(`COULD-NOT-RUN: --only ${ONLY} matches no product in ${feed.url} (it names ${products.join(', ')}).`);
  process.exit(3);
}
if (ONLY) console.log(`PROBE: --only ${ONLY} - ${selected.length} of ${products.length} product(s) compared. This is not the whole map.`);

console.log(`feed ${feed.url} generated ${feedGenerated || '(no stamp)'}, ${products.length} product(s) x ${platforms.length} platform(s)`);

const disagreements = [];
const unread = [];
const stampNotes = [];
let compared = 0, builds = 0, withheld = 0, requests = 0;

for (const product of selected) {
  for (const os of platforms) {
    const path = `/version/${product}/${os}`;
    requests += 1;
    const doc = await get(`${PAGES}${path}`);
    requests += 1;
    /* The worker's own refusal for a withheld route is a 404, so 404 is asked for as an answer here and
       judged below. It is never read as a pass: the branch that accepts it also requires the document to
       be the one that withheld the route, and requires the codes to be the same code. */
    const answer = await get(`${WORKER}${path}`, { want404: true });
    if (!doc.ok) { unread.push(`${path}: the static document could not be read from ${doc.url} (${doc.why}) after ${doc.waited}s`); continue; }
    if (!answer.ok) { unread.push(`${path}: the worker could not be read at ${answer.url} (${answer.why}) after ${answer.waited}s`); continue; }
    compared += 1;

    if (doc.body.generated && feedGenerated && doc.body.generated !== feedGenerated) {
      stampNotes.push(`${path}: the document carries generated ${doc.body.generated}, the feed carries ${feedGenerated}`);
    }

    const state = doc.body.state;
    if (state === 'build') {
      builds += 1;
      if (answer.status !== 200) {
        disagreements.push(`${path}: the document names a build (${show(doc.body.version)} ${show(doc.body.file)}) and the worker answered HTTP ${answer.status} ${show(answer.body.error || answer.body.message)}`);
        continue;
      }
      const differ = BUILD_FIELDS.filter((f) => show(doc.body[f]) !== show(answer.body[f]));
      if (differ.length) {
        disagreements.push(`${path}: ${differ.map((f) => `${f} document=${show(doc.body[f])} worker=${show(answer.body[f])}`).join('; ')}`);
      }
    } else if (state === 'withheld') {
      withheld += 1;
      const wantCode = (doc.body.unavailable && (doc.body.unavailable.route_error || doc.body.unavailable.code)) || null;
      if (answer.status === 200) {
        disagreements.push(`${path}: the document withholds the route (${show(wantCode)}) and the worker answered a build (${show(answer.body.version)} ${show(answer.body.file)})`);
      } else if (wantCode && answer.body.error !== wantCode) {
        disagreements.push(`${path}: the document withholds the route as ${show(wantCode)} and the worker refuses it as ${show(answer.body.error)}`);
      }
    } else {
      disagreements.push(`${path}: the document carries state ${show(state)}, which this check has no comparison for - it is neither a build nor a withheld route`);
    }
  }
}

for (const note of stampNotes) console.log(`NOTE: ${note}`);

if (unread.length) {
  for (const line of unread) console.log(`COULD-NOT-RUN: ${line}`);
}
if (disagreements.length) {
  for (const line of disagreements) console.log(`FAIL: ${line}`);
}
console.log(`compared ${compared} route(s) over ${selected.length} product(s) x ${platforms.length} platform(s): ${builds} build(s), ${withheld} withheld, ${disagreements.length} disagreement(s), ${unread.length} unread. ${requests} request(s) made, ${stampNotes.length} route(s) on a different generation than the feed.`);

if (disagreements.length) process.exit(1);
if (unread.length) {
  console.log('COULD-NOT-RUN: some routes were not compared, so this run is not a verdict about them.');
  process.exit(3);
}
if (!compared) {
  console.log('COULD-NOT-RUN: no route was compared at all.');
  process.exit(3);
}
console.log('every route the feed names answers the same thing on the static document and on the worker');
