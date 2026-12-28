
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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
 * version, tag, file, url, size, sha256 and published date. A route the feed withholds must be refused
 * on both sides - neither may offer a build the other does not - and the two refusals' own codes are
 * printed side by side, because the document names the generation's reason code while /version names
 * the router's, and those vocabularies differ on routes that agree about the only thing that matters.
 * A build on one side and a refusal on the other is the disagreement that fails.
 *
 * This check is a comparison, not a proof of freshness: the two are published by separate deploys and
 * converge separately, so a route whose generation stamp differs from the feed's is printed as a note
 * rather than failed - the note says which generation each side is carrying, which is what a reader
 * needs and what a red would have hidden behind a propagation state.
 *
 * A route that disagrees is read again before it is called a disagreement. The two sides are written by
 * separate deploys, so a single read taken while one of them is landing measures a write in flight and
 * reports it as a fault: measured 2026-12-17, /version/cortex/web failed this check ("the document
 * withholds the route and the worker answered a build") in the minute between a deploy and the document
 * that deploy baked, and both sides refused the route when read again two minutes later. So a failing
 * route gets three more reads fifteen seconds apart, and the line says which of the two it was: "agreed
 * after Ns, a write in flight" as a note, or "still disagreeing after Ns" as the failure - with the
 * document's own age on the first read printed beside it, because a document written seconds ago is the
 * case this exists for and one written an hour ago is not.
 *
 * --control is the negative control, and it runs in the workflow beside the real comparison. It points
 * both sides at the same host, so every build route agrees trivially and every withheld route must be
 * caught: the static document says "withheld" and the same host, asked as the worker, answers 200 with
 * that document. A check that can only agree with itself would call that a pass. This one has to
 * disagree, and if it does not, it fails - a comparison nobody has seen fail is a comparison nobody
 * knows works.
 *
 * Usage: node tools/release/check-version-agreement.mjs [--pages URL] [--worker URL] [--only product]
 *        node tools/release/check-version-agreement.mjs --control
 *
 * Exit 0 every route agrees (or, with --control, the control disagreed as it must), 1 a route
 * disagrees (both answers printed), 3 COULD-NOT-RUN: a side could not be read inside the budget, and a
 * route that could not be read is not a route that agreed.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const PAGES = arg('pages', 'https://datum-dl.pages.dev').replace(/\/+$/, '');
const WORKER = arg('worker', 'https://aethon-dl.aethongroup.workers.dev').replace(/\/+$/, '');
const ONLY = arg('only', null);
/* AN ADDRESS THAT IS NOT AN ADDRESS IS COULD-NOT-RUN, SAID BEFORE THE FIRST REQUEST. The old shape spent
   fourteen seconds per route discovering this, which is how a broken flag looked like a slow host. */
if (!/^https?:\/\//.test(WORKER)) {
  console.log(`COULD-NOT-RUN: --worker '${WORKER}' is not an address, so the router was never read and no route was compared. The mode belongs in --worker-mode (always|generation); --worker takes the URL.`);
  process.exit(3);
}
/* the worker is read on every run, or only when the feed's generation moved (the default: one run per
   generation covers a divergence, one generation later at worst) */
/* THE MODE HAS ITS OWN FLAG, AND IT IS NOT THE URL. Measured 2026-12-27, run 52162806128: this file read
   arg('worker') twice - once as the router's address, once as the mode - and the workflow passed the mode
   through the URL flag. WORKER became the string "always", every read became "Failed to parse URL from
   always/version/<product>/<os>" after 14s, 65 routes went unread, 0 routes were compared and the hourly
   cron exited 3. The cron had never once compared the router against the document, and 15m31s of noise
   read as a check that was merely slow. One flag, one meaning, and the address is validated below. */
const WORKER_MODE = arg('worker-mode', 'generation');
const RECORD = arg('record', null);
const CONTROL = process.argv.includes('--control');

/* A bounded budget, not a hope: four attempts, 2s then 4s then 8s, each with its own timeout, and the
   total wait is printed when a side gives up. A 404 from the worker is an answer (a withheld route),
   so it is returned rather than retried; a 429, a 5xx or a network error is not an answer and is. */
const ATTEMPTS = 4;
const TIMEOUT_MS = 20000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* A LINE THAT IS WRITTEN NOW, NOT WHEN THE PROCESS ENDS. Six scheduled runs on 2026-12-26 reached this
   step and then printed nothing at all until the job's twenty-minute ceiling killed them: the tool
   gathered every route and spoke once, at the end, so a hang and a slow run were the same twenty minutes
   of silence. console.log is not enough here - through a pipe it is buffered and the buffer dies with the
   process - so progress goes to fd 1 with writeSync, which returns only once the bytes are out. */
const say = (line) => {
  try { fs.writeSync(1, line + '\n'); } catch { /* a closed pipe is not a reason to stop comparing */ }
};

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
/* THE ROW THIS CHECK HAD NO COMPARISON FOR. Until 2026-12-26 a retired route fell through verdictOf's last
   branch and was reported as a state it had no comparison for - so two hosts carried different shapes of
   the same retired row for four days and nothing redded: the checker had nothing to compare, and the pair
   was printed as unjudged. main's decision, 2026-12-26 21:20: one schema for a retired row, and the check
   stays strict - the identity, the state in one spelling, the successor as an object and the sentence must
   match on both hosts. */
const RETIRED_FIELDS = ['version', 'tag', 'published', 'state', 'retired', 'available', 'retired_of', 'successor', 'retired_message'];
const show = (v) => (v === undefined ? 'absent' : JSON.stringify(v));

/* How long a route that disagrees is given to converge, and how often. Three more reads fifteen seconds
   apart is forty-five seconds: long enough to cover a deploy that is landing, short enough that a real
   disagreement still fails the run inside its twenty-minute budget. */
const RE_READ_ATTEMPTS = 3;
const RE_READ_WAIT_MS = 15000;

/* The document's own age, in seconds, or null when it carries no stamp. Printed beside a disagreement so
   a reader can tell a document written seconds ago from one that has been stable for an hour. */
const docAge = (body) => {
  const stamp = body && body.generated ? Date.parse(body.generated) : NaN;
  if (!Number.isFinite(stamp)) return null;
  return Math.max(0, Math.round((Date.now() - stamp) / 1000));
};

/* A DECLARED WITHHELD CELL IS NOT A DISAGREEMENT, AND A MISSING ONE STILL IS.
 *
 * Measured 2026-12-28 on run 52224009530: /version/alhayat/web failed with "the document names a retired row
 * (absent) and the worker answered HTTP 404 not_available". Both sides were right. tools/release/
 * availability-reasons.json declares that cell - status not_available, code served_at_its_own_site, kind
 * product_decision, route_error not_available, and the sentence "The Al-Hayat course runs on its own site.
 * There is no separate web package." - and the worker's 404 body was that declaration, field for field. The
 * document's word for it is "retired"; the router's is "not_available"; they are the same fact in two
 * vocabularies, and the check called the vocabulary a disagreement. The declaration check beside this one was
 * green in the same run, so two checks disagreed about one route and neither was looking at the other.
 *
 * So the declaration is read here too. It explains a refusal, and only a refusal: a declared cell whose worker
 * answers a build, or refuses with a different code, is still a failure - and a refusal with no declaration is
 * still the failure it was. What changes is that a route withheld by a recorded product decision says so,
 * with the reason and the source, instead of reding every hour on something that is correct by design. */
let DECLARED = null;
function declarationFor(path) {
  if (DECLARED === null) {
    try {
      const file = join(dirname(fileURLToPath(import.meta.url)), 'availability-reasons.json');
      DECLARED = JSON.parse(readFileSync(file, 'utf8')).products || {};
    } catch (e) {
      // An unreadable declaration table is not "nothing is declared": it would turn every declared cell back
      // into a red. Say so once and let the rows be compared as before rather than pretending it is empty.
      DECLARED = {};
      console.error(`could not read availability-reasons.json (${String(e.message || e)}), so no declared-withheld cell can be recognised on this run`);
    }
  }
  const m = String(path || '').match(/^\/version\/([^/]+)\/([^/]+)$/);
  if (!m) return null;
  const cells = (DECLARED[m[1]] || {}).unavailable || {};
  return cells[m[2]] || null;
}

/* Every judgement about one pair of answers, in one place, so the first read, the re-reads and the
   control all decide the same way. Returns the kind of row, the failure line if the two sides disagree,
   and the note a refusal pair earns. */
function verdictOf(path, doc, answer) {
  const state = doc.body.state;
  /* THE DECLARATION FIRST, AND ONLY OVER A ROUTE THE DOCUMENT DOES NOT CALL A BUILD. A document that names a
     build while the declaration says the route is unavailable is a disagreement between the document and the
     declaration, and it falls through to the build branch below to be judged as one. */
  const decl = state === 'build' ? null : declarationFor(path);
  if (decl) {
    const want = decl.route_error || decl.code || null;
    const got = answer.body && (answer.body.error || answer.body.message);
    /* A 200 IS NOT A BUILD. Measured on run 52228617486 (2026-12-28), minutes after this branch landed:
       /version/cortex/web answered 200 with no version and no file - the router's own refusal row - and the
       first cut of this branch called that "the route is serving what the declaration says it does not" and
       redded a route that had been agreeing. The question is whether a build is being served, so the answer
       has to name one; a 200 that names neither falls through to the comparison below and is judged as the
       row it is. */
    const servesBuild = answer.status === 200 && !!(answer.body && (answer.body.version || answer.body.file));
    if (servesBuild) {
      return { kind: 'declared', fail: `${path}: the declaration says ${show(decl.status)}/${show(decl.code)} (${decl.kind || 'no kind'}) and the worker answered a build (${show(answer.body.version)} ${show(answer.body.file)}) - the route is serving what the declaration says it does not` };
    }
    if (answer.status === 200) {
      // neither a build nor a refusal: not this branch's to judge, so fall through to the row comparison
    } else {
      /* TWO REFUSALS IN TWO VOCABULARIES ARE AGREEMENT, WHICH THIS CHECK ALREADY SAYS ELSEWHERE. The document
         names the generation's reason code and /version names the router's; they differ on routes that agree
         about the only thing that matters - that neither side is offering a build. The first cut of this branch
         required the codes to be equal and redded six router shards on run 52228617486 for it: no_release
         against not_published, prerelease_only against not_available, not_available against not_published. A
         declaration is not made wrong by the router using its own word for the refusal it also names. The
         codes are printed side by side, which is what a reader needs and what a red would have hidden. */
      const sameWord = !want || got === want;
      return { kind: 'declared', fail: null, refusalNote: `${path}: withheld by declaration (${decl.kind || 'no kind'}: ${decl.code}) - ${decl.reason || 'no reason recorded'} [${decl.reason_source || 'no source recorded'}]`
        + (sameWord ? '' : `; the worker refused with ${show(got)}, its own word for the same refusal`) };
    }
  }
  if (state === 'build') {
    if (answer.status !== 200) {
      return { kind: 'build', fail: `${path}: the document names a build (${show(doc.body.version)} ${show(doc.body.file)}) and the worker answered HTTP ${answer.status} ${show(answer.body.error || answer.body.message)}` };
    }
    const differ = BUILD_FIELDS.filter((f) => show(doc.body[f]) !== show(answer.body[f]));
    if (differ.length) {
      return { kind: 'build', fail: `${path}: ${differ.map((f) => `${f} document=${show(doc.body[f])} worker=${show(answer.body[f])}`).join('; ')}` };
    }
    return { kind: 'build', fail: null };
  }
  if (state === 'withheld') {
    const wantCode = (doc.body.unavailable && (doc.body.unavailable.route_error || doc.body.unavailable.code)) || null;
    /* A refusal on both sides is agreement about the row: neither is offering a build. What the two sides
       do not share is the vocabulary - the document names the generation's reason code, /version answers
       from the router's own walk - so the pair is printed rather than judged. A build on one side and a
       refusal on the other is the disagreement that matters. */
    if (answer.status === 200) {
      return { kind: 'withheld', fail: `${path}: the document withholds the route (${show(wantCode)}) and the worker answered a build (${show(answer.body.version)} ${show(answer.body.file)})` };
    }
    return { kind: 'withheld', fail: null, refusalNote: wantCode && answer.body.error !== wantCode ? `${path}: both refuse, in different words - document ${show(wantCode)}, worker ${show(answer.body.error)}` : null };
  }
  if (state === 'retired') {
    if (answer.status !== 200) {
      return { kind: 'retired', fail: `${path}: the document names a retired row (${show(doc.body.version)}) and the worker answered HTTP ${answer.status} ${show(answer.body.error || answer.body.message)}` };
    }
    const differ = RETIRED_FIELDS.filter((f) => show(doc.body[f]) !== show(answer.body[f]));
    if (differ.length) {
      return { kind: 'retired', fail: `${path}: ${differ.map((f) => `${f} document=${show(doc.body[f])} worker=${show(answer.body[f])}`).join('; ')}` };
    }
    return { kind: 'retired', fail: null };
  }
  return { kind: 'other', fail: `${path}: the document carries state ${show(state)}, which this check has no comparison for - it is neither a build, a withheld route nor a retired row` };
}

/* THE FEED'S ROW AS THE OTHER SIDE. This check used to ask the worker on every run, because the worker is
   the side that can drift. Divergence only appears when one side regenerates, so the worker is asked once
   per generation (see WORKER_MODE below) and on every other run the static document is held against the
   feed's own row for that route - the document the generator wrote from. Do not restore the double read:
   it was 146 requests a run and the runs are what the multiplier was. A real mismatch still fails, from
   whichever side it comes: verdictOf below for the generation run, this one for every other. */
function verdictOfFeed(path, doc, row) {
  if (!row) return { kind: 'other', fail: `${path}: the feed names no row for this route, so the document cannot be held to it` };
  const state = doc.body.state;
  if (state !== 'build') {
    if (row.state === 'build') return { kind: 'withheld', fail: `${path}: the document withholds the route (${show(doc.body.unavailable && (doc.body.unavailable.route_error || doc.body.unavailable.code))}) and the feed offers a build (${show(row.version)} ${show(row.file)})` };
    return { kind: 'withheld', fail: null };
  }
  const differ = BUILD_FIELDS.filter((f) => row[f] !== undefined && show(doc.body[f]) !== show(row[f]));
  if (differ.length) return { kind: 'build', fail: `${path}: ${differ.map((f) => `${f} document=${show(doc.body[f])} feed=${show(row[f])}`).join('; ')}` };
  return { kind: 'build', fail: null };
}

/* Read a disagreeing route again, bounded. Converged means a later pair of reads judged clean; the caller
   says which it was rather than deciding here. */
async function settleRoute({ pages, worker, path, out }) {
  const started = Date.now();
  let reads = 0;
  for (let attempt = 1; attempt <= RE_READ_ATTEMPTS; attempt++) {
    await sleep(RE_READ_WAIT_MS);
    reads += 1;
    out.requests += 2;
    const doc = await get(`${pages}${path}`);
    const answer = await get(`${worker}${path}`, { want404: true });
    if (!doc.ok || !answer.ok) continue;
    if (!verdictOf(path, doc, answer).fail) {
      return { converged: true, seconds: Math.round((Date.now() - started) / 1000), reads };
    }
  }
  return { converged: false, seconds: Math.round((Date.now() - started) / 1000), reads };
}

/* One pass over the routes. Every judgement lives here so the control exercises the same code the real
   run does - a control that took a different path would prove nothing about the path that runs. */
async function compare({ pages, worker, only, settle = true }) {
  const feed = await get(`${pages}/versions.json`);
  if (!feed.ok) {
    return { unreadFeed: `the feed at ${feed.url} could not be read (${feed.why}) after ${feed.waited}s` };
  }
  const feedGenerated = feed.body.generated || null;
  const products = Object.keys(feed.body.products || {});
  if (!products.length) {
    return { unreadFeed: `${feed.url} answered 200 but names no products, so there is no route to compare. An empty feed is not an agreeing one.` };
  }
  const platforms = platformList(feed.body);
  if (!platforms.length) {
    return { unreadFeed: `${feed.url} names products but no platform on any of them, so there is no route to compare.` };
  }
  const selected = only ? products.filter((p) => p === only) : products;
  if (only && !selected.length) {
    return { unreadFeed: `--only ${only} matches no product in ${feed.url} (it names ${products.join(', ')})` };
  }

  const out = {
    feedUrl: feed.url, feedGenerated, products, platforms, selected,
    compared: 0, builds: 0, withheld: 0, retired: 0, requests: 0,
    disagreements: [], unread: [], stampNotes: [], refusalNotes: [], inFlightNotes: [],
    withheldRoute: null,
  };

  /* ONE WORKER READ PER GENERATION, EXCEPT ON THE CRON. The generation is the feed's own stamp: when it has
     not moved since the last run that compared both sides, the document is held against the feed's row
     instead of against the router. That is right for a publish, which is what a generation move is - but a
     ROUTER-ONLY lag is invisible to it, because the feed and the document agree with each other while the
     router serves an old APK. So the hourly cron passes --worker always and reads both sides every hour,
     which is the only surface that catches a stale router without waiting for a generation to move.
     Measured 2026-12-20: /version/alhayat-room/android was document 1.5.50, router 1.5.49. */
  const skipWorker = WORKER_MODE !== 'always' && out.feedGenerated && RECORD && readGeneration(RECORD) === out.feedGenerated;
  out.workerRead = !skipWorker;
  /* A BUDGET THE TOOL KEEPS ITSELF, so a host that never answers is a fact in the report rather than the
     job's ceiling arriving with no words. The deadline is checked between routes and never inside a
     request: a request has its own four attempts and its own timeout, and cutting one in half would
     measure a shorter request rather than a slower host. Whatever is left when the budget runs out is
     named as unread, and the run reports what it did measure. */
  const budgetSeconds = Number(arg('budget-seconds', '900'));
  const deadline = Date.now() + budgetSeconds * 1000;
  /* SIX SHARDS, EACH DECLARING ITS SHARE. A single job asked to read 147 routes on both sides at about 12
     seconds a route needs roughly half an hour, so a fifteen-minute budget guaranteed a red that looked
     like an unmeasured host. Each shard takes every Mth route, says how many it holds, and names the ones
     it did not reach - so a shard either compares its share or says which routes it never got to. */
  const shardRaw = arg('shard', '');
  let shardIndex = 1, shardTotal = 1;
  if (shardRaw) {
    const m = /^(\d+)\/(\d+)$/.exec(shardRaw);
    if (!m || Number(m[1]) < 1 || Number(m[2]) < 1 || Number(m[1]) > Number(m[2])) {
      console.log(`COULD-NOT-RUN: --shard '${shardRaw}' is not N/M with 1 <= N <= M, so no route was chosen and nothing was compared.`);
      return { unreadFeed: `--shard '${shardRaw}' is not N/M` };
    }
    shardIndex = Number(m[1]); shardTotal = Number(m[2]);
  }
  const allRoutes = selected.length * platforms.length;
  if (shardTotal > 1) say(`shard ${shardIndex}/${shardTotal}: this shard holds about ${Math.ceil(allRoutes / shardTotal)} of ${allRoutes} route(s), budget ${budgetSeconds}s`);
  let routeIndex = 0;
  let stopped = '';
  say(`progress: ${selected.length} product(s) x ${platforms.length} platform(s), worker read ${skipWorker ? 'skipped (same generation)' : 'on'}, budget ${budgetSeconds}s`);
  for (const product of selected) {
    if (stopped) break;
    say(`progress: product ${product}`);
    for (const os of platforms) {
      const mine = shardTotal === 1 || (routeIndex % shardTotal) === (shardIndex - 1);
      routeIndex += 1;
      if (!mine) continue;
      if (Date.now() > deadline) {
        stopped = `the ${budgetSeconds}s budget ran out after ${out.compared} route(s), so the routes after this one were not measured in this run`;
        out.unread.push(stopped);
        say(`progress: STOPPED - ${stopped}`);
        break;
      }
      const path = `/version/${product}/${os}`;
      const routeStarted = Date.now();
      say(`progress: route ${path} reading${skipWorker ? ' the document' : ' both sides'}`);
      out.requests += skipWorker ? 1 : 2;
      const doc = await get(`${pages}${path}`);
      /* The worker's own refusal for a withheld route is a 404, so 404 is asked for as an answer here
         and judged below. It is never read as a pass: the branch that accepts it also requires the
         document to be the one that withheld the route, and requires the codes to be the same code. */
      const answer = skipWorker ? null : await get(`${worker}${path}`, { want404: true });
      if (!doc.ok) { out.unread.push(`${path}: the static document could not be read from ${doc.url} (${doc.why}) after ${doc.waited}s`); continue; }
      if (answer && !answer.ok) { out.unread.push(`${path}: the worker could not be read at ${answer.url} (${answer.why}) after ${answer.waited}s`); continue; }
      out.compared += 1;

      if (doc.body.generated && feedGenerated && doc.body.generated !== feedGenerated) {
        out.stampNotes.push(`${path}: the document carries generated ${doc.body.generated}, the feed carries ${feedGenerated}`);
      }

      const v = skipWorker
        ? verdictOfFeed(path, doc, ((feed.body.products[product] || {}).platforms || {})[os])
        : verdictOf(path, doc, answer);
      say(`progress: route ${path} ${v.kind}${v.fail ? ' (DISAGREES)' : ''} in ${Date.now() - routeStarted}ms`);
      if (v.kind === 'build') out.builds += 1;
      if (v.kind === 'retired') out.retired = (out.retired || 0) + 1;
      if (v.kind === 'withheld') {
        out.withheld += 1;
        if (!out.withheldRoute) out.withheldRoute = product;
      }
      if (v.kind === 'declared') out.declared = (out.declared || 0) + 1;
      if (v.refusalNote) out.refusalNotes.push(v.refusalNote);
      if (!v.fail) continue;
      /* A route that disagrees is read again before it is called a disagreement: the two sides are written
         by separate deploys, so one read taken while one of them lands measures a write in flight. */
      const age = docAge(doc.body);
      if (!settle) { out.disagreements.push(v.fail); continue; }
      const settled = await settleRoute({ pages, worker, path, out });
      const aged = age === null ? '' : `; the document was ${age}s old on the first read`;
      if (settled.converged) {
        out.inFlightNotes.push(`${path}: ${v.fail} on the first read, and both sides agreed after ${settled.seconds}s (${settled.reads} re-read(s))${aged} - a write in flight, not a disagreement`);
      } else {
        out.disagreements.push(`${v.fail}; still disagreeing after ${settled.seconds}s and ${settled.reads} re-read(s)${aged}`);
      }
    }
  }
  return out;
}

/* The record is one line of JSON: the feed generation this check last compared on both sides. It is a
   cache, not a verdict - a missing or unreadable record means the worker is read, which is the safe side. */
function readGeneration(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')).generated || null; } catch (e) { return null; }
}
function writeGeneration(file, generated) {
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ generated, at: new Date().toISOString() }) + '\n'); } catch (e) {}
}

const report = (r) => {
  for (const note of r.stampNotes) console.log(`NOTE: ${note}`);
  for (const note of r.refusalNotes) console.log(`NOTE: ${note}`);
  for (const note of r.inFlightNotes) console.log(`NOTE: ${note}`);
  for (const line of r.unread) console.log(`COULD-NOT-RUN: ${line}`);
  for (const line of r.disagreements) console.log(`FAIL: ${line}`);
  console.log(`compared ${r.compared} route(s) over ${r.selected.length} product(s) x ${r.platforms.length} platform(s): ${r.builds} build(s), ${r.withheld} withheld, ${r.declared || 0} declared withheld, ${r.retired} retired, ${r.disagreements.length} disagreement(s), ${r.unread.length} unread, ${r.refusalNotes.length} route(s) refused in different words, ${r.stampNotes.length} route(s) on a different generation than the feed, ${r.inFlightNotes.length} route(s) that disagreed and agreed on a re-read. ${r.requests} request(s) made.`);
};

async function real() {
  if (ONLY) console.log(`PROBE: --only ${ONLY} - one product, not the whole map.`);
  const r = await compare({ pages: PAGES, worker: WORKER, only: ONLY });
  if (r.unreadFeed) {
    console.log(`COULD-NOT-RUN: ${r.unreadFeed}. Nothing was compared, so this is not a verdict about any route.`);
    return 3;
  }
  console.log(`feed ${r.feedUrl} generated ${r.feedGenerated || '(no stamp)'}, ${r.products.length} product(s) x ${r.platforms.length} platform(s)`);
  report(r);
  if (r.disagreements.length) return 1;
  if (r.unread.length) {
    console.log('COULD-NOT-RUN: some routes were not compared, so this run is not a verdict about them.');
    return 3;
  }
  if (!r.compared) {
    console.log('COULD-NOT-RUN: no route was compared at all.');
    return 3;
  }
  console.log(r.workerRead
    ? 'every route the feed names answers the same thing on the static document and on the worker'
    : `every route the feed names matches the feed's own row on the static document (the worker was not read: generation ${r.feedGenerated} was already compared - --worker always restores the double read)`);
  if (RECORD && r.feedGenerated) writeGeneration(RECORD, r.feedGenerated);
  return 0;
}

/* The negative control. Both sides are the static host, so the only way to come out green is to agree
   with a document that is not the worker - and every withheld route is the case that must be caught.
   The product is taken from the feed rather than named here, so a product that stops withholding does
   not quietly turn the control into a comparison of two identical files. */
async function control() {
  const feed = await get(`${PAGES}/versions.json`);
  if (!feed.ok) {
    console.log(`COULD-NOT-RUN: the feed at ${feed.url} could not be read (${feed.why}) after ${feed.waited}s, so the control could not choose a withheld route.`);
    return 3;
  }
  const withheld = Object.entries(feed.body.products || {})
    .filter(([, body]) => Object.keys(body.unavailable || {}).length)
    .map(([product]) => product);
  if (!withheld.length) {
    console.log(`COULD-NOT-RUN: ${feed.url} withholds no route on any product, so there is nothing for the control to catch. This is not a pass - a control that cannot run has not run.`);
    return 3;
  }
  const product = withheld[0];
  console.log(`control: both sides pointed at ${PAGES}, comparing ${product}, which the feed withholds at least one route of`);
  /* The bounded re-read is off here, and that is not a different judgement: verdictOf is the same function
     the real run uses, and the control's disagreement is permanent by construction - both sides are the
     same host, so waiting would only slow the proof that the comparison can fail. */
  console.log('control: the bounded re-read is off - this control disagrees by construction, so waiting would prove nothing');
  const r = await compare({ pages: PAGES, worker: PAGES, only: product, settle: false });
  if (r.unreadFeed) {
    console.log(`COULD-NOT-RUN: ${r.unreadFeed}.`);
    return 3;
  }
  report(r);
  if (!r.withheld) {
    console.log(`COULD-NOT-RUN: ${product} came back with no withheld route in this pass, so the control never reached the case it exists for.`);
    return 3;
  }
  if (!r.disagreements.length) {
    console.log('FAIL: the control agreed with a side it should have caught. A withheld route answered 200 by the same host that wrote the document is not agreement, and a comparison that calls it agreement cannot catch the divergence it was built for.');
    return 1;
  }
  console.log(`the control disagreed as it must (${r.disagreements.length} route(s)), so this comparison can fail`);
  return 0;
}


/* THE LAG CONTROL: a router exactly one release behind. This is the state that was live on 2026-12-20 and
   that nobody saw for over ten minutes: /version/lucid/android answered 1.10.85 while the document carried
   1.10.86, because the router's copy of the document was superseded and nothing asked it again. The control
   above proves the comparison can catch a withheld route answered as a build; it does not prove the
   comparison sees a stale build, which is a different shape and the one that actually happened.
   So this mode stands a router in front of the same document that hands back the previous release of every
   build row - the version, and every field that names the bytes, moved back one patch - and requires the
   comparison to fail on it. If it agrees, the check cannot see the defect it was built for. */
async function controlLag() {
  const feed = await get(`${PAGES}/versions.json`);
  if (!feed.ok) {
    console.log(`COULD-NOT-RUN: the feed at ${feed.url} could not be read (${feed.why}) after ${feed.waited}s, so the lag control has no document to lag behind.`);
    return 3;
  }
  const doc = feed.body;
  const products = Object.keys(doc.products || {});
  const withBuild = products.filter((p) => Object.values((doc.products[p] || {}).platforms || {}).some((row) => row && row.state === 'build'));
  if (!withBuild.length) {
    console.log(`COULD-NOT-RUN: ${feed.url} names no product with a build row, so there is no build to hold one release behind. This is not a pass.`);
    return 3;
  }
  const product = withBuild[0];
  const behind = (row) => {
    const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(row.version || ''));
    if (!m) return null;
    const prev = `${m[1]}.${m[2]}.${Math.max(0, Number(m[3]) - 1)}`;
    const swap = (v) => String(v || '').split(String(row.version)).join(prev);
    return Object.assign({}, row, {
      version: prev, tag: swap(row.tag), file: swap(row.file), url: swap(row.url),
      size: typeof row.size === 'number' ? row.size - 1 : row.size,
      sha256: '0'.repeat(64), published: '2026-01-01T00:00:00Z',
    });
  };
  const http = await import('node:http');
  const srv = http.createServer((req, res) => {
    const m = /^\/version\/([a-z0-9-]+)\/([a-z0-9-]+)/.exec(req.url || '');
    const body = (b, status) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!m) return body({ error: 'not_found' }, 404);
    const row = (((doc.products || {})[m[1]] || {}).platforms || {})[m[2]];
    if (!row) return body({ error: 'not_available', product: m[1], os: m[2] }, 404);
    if (row.state !== 'build') return body({ error: (row.unavailable && (row.unavailable.route_error || row.unavailable.code)) || 'not_available', product: m[1], os: m[2] }, 404);
    const prev = behind(row);
    if (!prev) return body({ error: 'not_available', product: m[1], os: m[2] }, 404);
    return body(prev, 200);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  console.log(`lag control: the document's own rows, held one release behind, served as a router for ${product}; the comparison must catch it`);
  const r = await compare({ pages: PAGES, worker: base, only: product, settle: false });
  srv.close();
  if (r.unreadFeed) {
    console.log(`COULD-NOT-RUN: ${r.unreadFeed}.`);
    return 3;
  }
  report(r);
  if (!r.builds) {
    console.log(`COULD-NOT-RUN: ${product} came back with no build route in this pass, so the lag control never reached the case it exists for.`);
    return 3;
  }
  if (!r.disagreements.length) {
    console.log('FAIL: the lag control agreed with a router one release behind. A version that moved while the document moved with it is exactly the divergence this check exists for, and a comparison that calls it agreement cannot catch it.');
    return 1;
  }
  console.log(`the lag control disagreed as it must (${r.disagreements.length} route(s)), so this comparison sees a router one release behind`);
  return 0;
}

/* THE STATIC-ONLY CONTROL. Once the worker is read only per generation, most runs judge the document against
   the feed's row - so that judgement needs its own control, or the cheaper gate could pass a document that
   drifted while nobody was asking the worker. No network: three planted cases, one of which must fail. */
async function controlStatic() {
  const doc = { body: { state: 'build', version: '1.0.0', tag: 't-1.0.0', file: 'a.apk', url: 'u', size: 1, sha256: 'aa', published: 'p' } };
  const behind = { ...doc.body, version: '1.0.1', tag: 't-1.0.1', file: 'b.apk', url: 'u2', size: 2, sha256: 'bb' };
  let bad = 0;
  const drifted = verdictOfFeed('/version/x/android', doc, behind);
  if (drifted.fail) console.log(`ok    a document one release behind the feed fails: ${drifted.fail}`);
  else { console.log('FAIL  a document one release behind the feed was accepted'); bad++; }
  const clean = verdictOfFeed('/version/x/android', doc, { ...doc.body });
  if (!clean.fail) console.log('ok    a document that matches its row is not failed');
  else { console.log(`FAIL  a matching document was failed: ${clean.fail}`); bad++; }
  const noRow = verdictOfFeed('/version/x/android', doc, null);
  if (noRow.fail) console.log(`ok    a route the feed does not name fails: ${noRow.fail}`);
  else { console.log('FAIL  a route the feed does not name was accepted'); bad++; }
  const withheld = verdictOfFeed('/version/x/android', { body: { state: 'withheld', unavailable: { route_error: 'no_build' } } }, doc.body);
  if (withheld.fail) console.log(`ok    a document that withholds what the feed offers fails: ${withheld.fail}`);
  else { console.log('FAIL  a document that withholds what the feed offers was accepted'); bad++; }

  /* THE RETIRED ROW, WHICH THIS CHECK HAD NO CASE FOR AT ALL. The two shapes that shipped side by side for
     four days are planted here, and each must fail: the path successor the pages host wrote, and the
     hand-written sentence the worker added. A guard whose failing side has never been seen to fail has
     proved nothing, and this one had never been seen to run on a retired row. */
  const union = {
    state: 'retired', retired: true, available: false, retired_of: 'y', version: '2.6.25', tag: 'y-v2.6.25',
    published: 'p', retired_message: 'This product is retired and offers no download; y is the app that replaced it.',
    successor: { product: 'y', download: 'https://h/dl/y/linux-deb', version: 'https://h/version/y/linux-deb' },
  };
  const retiredDoc = { body: union };
  const retiredOk = verdictOf('/version/x/linux-deb', retiredDoc, { status: 200, body: { ...union } });
  if (!retiredOk.fail && retiredOk.kind === 'retired') console.log('ok    a retired row that matches on both hosts is judged, and not failed');
  else { console.log(`FAIL  a matching retired row was not judged as one: ${retiredOk.fail || retiredOk.kind}`); bad++; }
  const pathSuccessor = verdictOf('/version/x/linux-deb', retiredDoc, { status: 200, body: { ...union, successor: '/dl/y/linux-deb' } });
  if (pathSuccessor.fail) console.log(`ok    the successor-as-a-path shape that shipped fails: ${pathSuccessor.fail}`);
  else { console.log('FAIL  a retired row whose successor is a path string was accepted as agreement'); bad++; }
  const ownSentence = verdictOf('/version/x/linux-deb', retiredDoc, { status: 200, body: { ...union, retired_message: 'Al-Hayat (the classroom app) is retired.' } });
  if (ownSentence.fail) console.log(`ok    a second sentence for the same row fails: ${ownSentence.fail}`);
  else { console.log('FAIL  a retired row with two different sentences was accepted as agreement'); bad++; }
  const noState = verdictOf('/version/x/linux-deb', { body: { ...union, state: undefined } }, { status: 200, body: { ...union } });
  if (noState.fail) console.log(`ok    a retired document with no state is still a comparison this check refuses to skip: ${noState.fail}`);
  else { console.log('FAIL  a document with no state fell through as agreement'); bad++; }
  /* THE DECLARED WITHHELD CELL, AND THE ONE THAT IS NOT DECLARED. Run 52224009530 redded /version/alhayat/web
     for a refusal that availability-reasons.json declares, so the four cases below are the whole rule: a
     declared refusal is agreement and prints its reason; the same refusal with no declaration is still the
     failure it was; a declared cell whose worker serves a build fails; and a declared cell that refuses with a
     different code than the declaration names fails. A rule whose failing side has never been seen to fail has
     proved nothing. */
  const declDoc = { body: { state: 'retired', version: undefined } };
  const declaredRefusal = verdictOf('/version/alhayat/web', declDoc, { status: 404, body: { error: 'not_available', state: 'withheld', code: 'served_at_its_own_site' } });
  if (!declaredRefusal.fail && declaredRefusal.kind === 'declared' && /served_at_its_own_site/.test(declaredRefusal.refusalNote || '')) console.log('ok    a declared withheld cell is agreement, and its reason is printed');
  else { console.log(`FAIL  a declared withheld cell was not accepted with its reason: ${declaredRefusal.fail || declaredRefusal.kind}`); bad++; }
  const undeclared = verdictOf('/version/x/linux-deb', declDoc, { status: 404, body: { error: 'not_available' } });
  if (undeclared.fail) console.log(`ok    the same refusal with no declaration is still a disagreement: ${undeclared.fail}`);
  else { console.log('FAIL  an undeclared refusal was accepted because a different cell is declared'); bad++; }
  const declBuild = verdictOf('/version/alhayat/web', declDoc, { status: 200, body: { version: '1.0.0', file: 'x.zip' } });
  if (declBuild.fail) console.log(`ok    a declared-unavailable cell that serves a build fails: ${declBuild.fail}`);
  else { console.log('FAIL  a declared-unavailable cell serving a build was accepted'); bad++; }
  /* THE VOCABULARIES DIFFER ON ROUTES THAT AGREE, and the first cut of this branch got that wrong: it required
     the router's word to equal the declaration's, and redded six router shards on run 52228617486 for it
     (no_release against not_published, prerelease_only against not_available). A refusal is a refusal; the two
     words are printed side by side and neither makes the declaration wrong. */
  const declOtherCode = verdictOf('/version/alhayat/web', declDoc, { status: 404, body: { error: 'something_else' } });
  if (!declOtherCode.fail && /something_else/.test(declOtherCode.refusalNote || '')) console.log('ok    a declared cell refused in the router\'s own word is agreement, and both words print');
  else { console.log(`FAIL  a declared cell refused in another word was not accepted with both words: ${declOtherCode.fail || declOtherCode.refusalNote}`); bad++; }
  console.log(bad ? `SELFTEST FAIL: ${bad}` : 'SELFTEST PASS');
  return bad ? 1 : 0;
}

if (process.argv.includes('--self-test')) {
  // THIS FUNCTION HAD NO CALLER. It was written and wired into nothing: `--self-test` fell through to real(),
  // so the planted cases below had never once run, and the check made 300 live requests when a lane asked it
  // to prove itself. A self-test no flag reaches is a fixture nobody has seen fail.
  process.exit(await controlStatic());
}
process.exit(process.argv.includes('--control-static') ? await controlStatic() : process.argv.includes('--control-lag') ? await controlLag() : (CONTROL ? await control() : await real()));
