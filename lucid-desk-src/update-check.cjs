'use strict';
// One version check, vendored into every desktop shell. THIS FILE IS THE SOURCE OF TRUTH.
//
// Why it exists (2026-12-22). The account's free Worker allowance ran out for the second time in ten days, and
// an audit of every updater found the fleet was built to spend the allowance as fast as possible: no app stored
// when it last checked, so every launch asked; no app sent If-None-Match, so no app could ever be told "nothing
// changed"; and one app pointed at a hostname the others did not, so the same document had two answers depending
// on which app asked. The endpoint was already right - max-age=60, an ETag, and a real 304 - and none of it was
// being used.
//
// Four rules, measured rather than preferred:
//
//   1. Ask at most once per MAX_AGE_MS automatically. A person asking always gets through.
//   2. Send If-None-Match with the ETag we were given, and treat 304 as an answer, not as a failure.
//   3. Never retry a 429. It is a quota answer with an hour or more of life in it, so a retry spends three
//      requests to be told no again - the fleet amplifying the outage it is in. Retry only a network error or a
//      5xx, and when a 429 does arrive, remember when: the cadence window starts from the refusal.
//   4. One hostname for one document. The callers pass the URL; this file never invents one.
//   5. A document that says it is stale cannot answer. The static document carries generated and staleAfter;
//      an updater that reads it and ignores the stamp presents a two-hour-old answer exactly like a fresh one,
//      which is the Worker problem wearing a different hat. And a document this reader cannot pick a row out of
//      is a refusal, not an empty answer: "no version field" must never come back as "nothing newer".
//
// The state lives beside the update log the shells already write, so a reader looking at an install sees both.

/* WHY A 304 IS STILL A REQUEST, AND WHY THE FLOOR IS THE WHOLE POINT.
 *
 * Two different mistakes emptied the account's allowance, and fixing only one of them fixes nothing:
 *
 *   A URL with a timestamp in it can never be answered from any cache, so every launch costs a document. That is
 *   the loud mistake, and removing it feels like the fix.
 *
 *   But a revalidated read is still a request. A 304 is cheaper than a document - no body, an edge answer, a few
 *   hundred bytes - and it is still a Worker invocation on the account's counter. The only launch that costs
 *   nothing is the one that does not ask. That is what the four-hour floor is for: the floor, not the ETag, is
 *   what makes a launch free. The ETag is what makes the first ask after the floor cheap.
 *
 * AND A PROBE IS EXEMPT. A connectivity probe - the offline page asking whether the network is back - is not an
 * update check. It asks every time it runs, by definition, because that is the question it answers: "is the
 * network back NOW". Putting a cadence on a probe does not save a request, it breaks the one thing the page
 * does. Only a check gets a floor.
 *
 * AND A SKIPPED CHECK HAS NO VERDICT. A 304 has one - the feed answered "nothing has changed" - so it may set a
 * state that says so. A check the cadence skipped measured nothing at all, so it must not claim "up to date":
 * the previous answer stands and the log says the check was skipped. "Up to date because we did not look" is the
 * instrument-that-lies problem this file exists to remove.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const HOUR = 3600 * 1000;
const MAX_AGE_MS = 4 * HOUR;
/* SIX CHECKS A DAY IS A BUDGET DECISION, NOT A PREFERENCE.
   This window is what keeps an installed app off the download router's free daily ceiling. The account
   spent 130,629 requests against a 100,000 free day on 2026-12-08 and every product went dark; update-check
   polling is one of the named spenders. The version rows are uncached since 2026-12-25 (no-store, after a
   60-second row was served two days old), so every automatic check now costs one Function invocation and
   this constant is the whole of an app's cost: 6 a day, so 1,000 installs is 6,000, six percent of the
   ceiling. IF THAT NUMBER BECOMES MATERIAL, THE LEVER IS THIS CONSTANT - six or twelve hours, shipped as a
   build per product - AND NOT A LONGER-LIVED ROW. A row that can be cached is how a client gets told it is
   current while a newer build is published, which is the failure this window exists to make cheap. */

/* decide() is pure so the rule can be tested without a clock, a file or a network. It answers whether to ask,
 * not what to do with the answer. A refusal and a check both start the same window: after a 429 the app is
 * quieter than after a 200, not louder. */
function decide(state, now, maxAgeMs, manual) {
  const s = state || {};
  if (manual) return { go: true, why: 'manual' };
  const lastCheck = Number(s.lastCheckAt) || 0;
  const lastRefusal = Number(s.refusedAt) || 0;
  const last = Math.max(lastCheck, lastRefusal);
  const age = now - last;
  if (last && age >= 0 && age < maxAgeMs) {
    return { go: false, why: lastRefusal >= lastCheck ? 'refused-recently' : 'checked-recently', ageMs: age };
  }
  return { go: true, why: 'due' };
}

/* A DISAGREEING READ MUST NOT WALK THE ANSWER BACKWARDS.
 *
 * Measured 2026-12-23: /version/ferry/win answered 0.1.21 while the document it is generated from said
 * 0.1.23 and the release had been public for two hours. Whatever the layer - an edge copy, a cache in
 * front of it, a proxy - the app on the other side has no way to tell a stale row from a real one, and a
 * row that goes backwards is the one shape an update feed must never take: the person is told there is
 * nothing newer than a build they already have, by a machine that just read a document naming a newer one.
 *
 * So a read is compared against the row this machine already holds and the NEWER of the two is kept. It is
 * not a preference for good news: a version that was published and then withdrawn is the feed's to say,
 * with a row that says so, and a reader that quietly downgrades its own memory is how a fleet ends up split
 * across two versions with every app insisting it is current.
 *
 * Only ordered versions can be compared. Two hashes, a tag, or anything that does not parse leave the fresh
 * row in place - a comparison that cannot be made is not a reason to override what was read.
 */
function versionParts(v) {
  const m = String(v || '').trim().replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)$/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function newerOf(fresh, remembered) {
  if (!fresh) return remembered || null;
  if (!remembered) return fresh;
  const a = versionParts(fresh.version);
  const b = versionParts(remembered.version);
  if (!a || !b) return fresh;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? fresh : remembered;
  }
  return fresh;
}

/* staleVerdict() is pure and answers one question: does this document say it has gone stale? It is null when
 * the document carries no stamp this reader can parse - which is not a pass, it is a document that cannot be
 * judged, and the caller reports the age it does know. A stamp that parses and has passed is a refusal. */
function staleVerdict(doc, nowMs) {
  if (!doc || typeof doc !== 'object') return null;
  const num = (v) => { const n = typeof v === 'number' ? v : Date.parse(String(v || '')); return Number.isFinite(n) ? n : null; };
  const staleAt = num(doc.staleAfter);
  const madeAt = num(doc.generated || doc.published);
  const at = Number(nowMs) || Date.now();
  if (staleAt === null) return null;
  if (at <= staleAt) return null;
  const ageMin = madeAt === null ? null : Math.round((at - madeAt) / 60000);
  return {
    staleAt, staleAfter: doc.staleAfter, generated: doc.generated || doc.published || null, ageMs: madeAt === null ? null : at - madeAt,
    message: 'the document went stale at ' + new Date(staleAt).toISOString() +
      (madeAt === null ? '' : ' (generated ' + new Date(madeAt).toISOString() + ', ' + ageMin + ' minutes before this read)') +
      ', so this check cannot answer - it is not a statement that the app is current'
  };
}

function statePath(app) {
  try { return path.join(app.getPath('userData'), 'update-check.json'); } catch (e) { return ''; }
}

function readState(app) {
  const p = statePath(app);
  if (!p) return {};
  try { return JSON.parse(fs.readFileSync(p, 'utf8')) || {}; } catch (e) { return {}; }
}

function writeState(app, next) {
  const p = statePath(app);
  if (!p) return;
  try { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(next)); } catch (e) { /* a read-only profile checks again next launch, which is the old behaviour */ }
}

/* AN ETAG WITH NO VERSION IS NOT A CACHE. It is a memory of having asked, and it is worse than no cache at all:
 * the next check sends If-None-Match, the host answers 304 with no body, and the app has nothing to say about
 * what the document contains. Measured 2026-12-23 on an installed Al-Hayat Room 1.5.77 whose state file held
 * {"etag":"\"7ebeca...\"","lastVersion":""} while the feed named 1.5.78 - the app told the person the feed lists
 * no build. So a state that cannot be revalidated is discarded, not trusted, and the next check is a plain GET.
 *
 * THE REMEMBERED ROW IS THE MODULE'S, NOT THE CALLER'S. A 304 means "the document has not changed", which is
 * only useful beside the last document this module read. LUCID is the reference for why (lucid-desk-src keeps
 * its row in update-row.json for exactly this reason and says so): on a launch where the process has never read
 * the document, a 304 alone decides nothing. Callers ask rememberedRow() or take the row check() returns; none
 * of them constructs its own answer from a 304. */
function usableState(s) {
  const st = s || {};
  if (st.etag && !st.lastVersion) return { ...st, etag: '', lastRow: null, discardedEtag: st.etag };
  return st;
}
function rememberedRow(app) {
  const st = usableState(readState(app));
  return st.lastVersion && st.lastRow ? st.lastRow : null;
}

/* One GET, with the redirects the download host actually answers, and no retry of its own: the retry policy
 * lives in check() so there is one place that decides what is worth asking twice. */
function getOnce(url, { etag, timeoutMs, userAgent, depth } = {}) {
  return new Promise((resolve) => {
    let mod;
    try { mod = url.startsWith('https:') ? https : http; } catch (e) { return resolve({ kind: 'error', message: 'bad url: ' + url }); }
    const headers = { 'user-agent': userAgent || 'aethon-updater' };
    if (etag) headers['if-none-match'] = etag;
    let req;
    try {
      req = mod.get(url, { headers }, (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location && (depth || 0) < 5) {
          res.resume();
          return resolve(getOnce(new URL(res.headers.location, url).toString(), { etag, timeoutMs, userAgent, depth: (depth || 0) + 1 }));
        }
        if (status === 304) { res.resume(); return resolve({ kind: 'not-modified', status }); }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { body += c; });
        res.on('end', () => {
          if (status >= 400) return resolve({ kind: 'refused', status, body: body.slice(0, 300) });
          resolve({ kind: 'ok', status, body, etag: res.headers.etag || '' });
        });
      });
    } catch (e) {
      return resolve({ kind: 'error', message: String((e && e.message) || e) });
    }
    req.on('error', (e) => resolve({ kind: 'error', message: String((e && e.message) || e) }));
    req.setTimeout(timeoutMs || 8000, () => { req.destroy(new Error('timeout')); });
  });
}

/* isRetryable(): a 429 is not, and that is the whole point of this file. A 5xx or a network error might be
 * gone in two seconds; a quota answer will not be. */
function isRetryable(r) {
  if (!r) return false;
  if (r.kind === 'error') return true;
  if (r.kind === 'refused') return r.status >= 500;
  return false;
}

/* check() is the whole policy: whether to ask, what to send, what to remember. It never throws - an updater
 * that dies on a network error tells nobody anything. */
async function check({ app, url, manual, maxAgeMs, userAgent, timeoutMs, getOnce: injected, now, platform } = {}) {
  const clock = typeof now === 'function' ? now : Date.now;
  const state = usableState(readState(app));
  const window = maxAgeMs || MAX_AGE_MS;
  const d = decide(state, clock(), window, !!manual);
  if (!d.go) return { kind: 'skipped', why: d.why, ageMs: d.ageMs, state };

  const get = injected || getOnce;
  let r = await get(url, { etag: state.etag || '', timeoutMs, userAgent });
  for (let attempt = 2; isRetryable(r) && attempt <= 3; attempt++) {
    await new Promise((res) => setTimeout(res, 400 * (attempt - 1) * (attempt - 1)));
    r = await get(url, { etag: state.etag || '', timeoutMs, userAgent });
  }

  const at = clock();
  if (r.kind === 'ok') {
    /* THE ROW IS REMEMBERED BESIDE THE ETAG. A row is what the document says: its version, its file, its url.
       Storing the etag alone is what made a 304 answerable only with "nothing". */
    let row = null, doc = null;
    try { doc = JSON.parse(r.body); } catch (e) { doc = null; /* a body that is not a document is the caller's to report */ }
    if (doc && doc.version) row = doc;
    /* A PER-PRODUCT DOCUMENT ANSWERS WITH THE ROW FOR THIS PLATFORM, when the caller says which platform it is.
       /version/<product>.json carries every platform under .platforms and no top-level version, and the static
       file is what the update path asks now: the router route it replaced answered 13 edge 504s in five minutes
       under load on 2026-12-24 while this file answered 120 of 120. A caller that names its platform gets that
       row; a caller that does not, or one whose platform is absent from the document, still gets a refusal
       naming what the document carries - "no row" must never reach a person as "you are up to date". */
    let perPlatform = false;
    if (!row && doc && doc.platforms && typeof doc.platforms === 'object') {
      perPlatform = true;
      const key = String(platform || '').trim();
      const picked = key && doc.platforms[key] && typeof doc.platforms[key] === 'object' ? doc.platforms[key] : null;
      if (picked) { row = picked.version ? picked : null; }
      else {
        const seen = Object.keys(doc.platforms).join(', ') || 'nothing';
        return { kind: 'unreadable', body: r.body, etag: r.etag || '',
          message: key
            ? 'the document carries per-platform rows (' + seen + ') and none of them is ' + key + ', so this reader cannot tell which row is this app\'s'
            : 'the document carries per-platform rows (' + seen + ') and no top-level version, so this reader cannot tell which row is this app\'s - it needs the platform',
          generated: doc.generated || null, staleAfter: doc.staleAfter || null, state };
      }
    }
    /* A DOCUMENT WITH PER-PLATFORM ROWS IS NOT ONE THIS READER CAN PICK FROM. /version/<product>.json carries
       every platform under .platforms and no top-level version, so reading it here yields no row - and a
       caller that reports "no row" as "you are current" would tell a person they are up to date because the
       reader could not read. Refuse, with the reason, and name what the document actually carries. */
    /* THE DOCUMENT'S OWN STAMP IS JUDGED, NOT PRINTED. now > staleAfter means the check cannot answer: not that
       it answers with what it has. A stale answer that happens to be right is still a guess, and an app that
       installs an older build because its document was stale is worse off than one that says it could not
       check. The read is still a read for the cadence, so the window starts here and a fleet does not spend the
       allowance re-reading a document that has already said it is stale. */
    const staleV = staleVerdict(doc, clock());
    if (staleV) {
      writeState(app, { ...state, lastCheckAt: at, staleAt: staleV.staleAt || 0, staleGenerated: staleV.generated || '' });
      return { kind: 'stale', status: r.status, body: r.body, etag: r.etag || '', message: staleV.message,
        generated: staleV.generated || null, staleAfter: staleV.staleAfter || null, ageMs: staleV.ageMs, state };
    }
    /* THE NEWER OF THE TWO READS IS THE ANSWER. A stale copy anywhere between the generator and this
       process would otherwise walk the app's own memory backwards - see newerOf() above. */
    /* A PER-PLATFORM DOCUMENT IS THE WHOLE ANSWER: the remembered row is a copy of an earlier read of the
       same document, and falling back to it would offer a build this document no longer lists. */
    const kept = perPlatform ? row : newerOf(row, state.lastVersion && state.lastRow ? state.lastRow : null);
    const disagreed = !!(row && kept && String(kept.version) !== String(row.version));
    writeState(app, {
      lastCheckAt: at, etag: r.etag || '',
      lastVersion: kept ? String(kept.version) : (state.lastVersion || ''),
      lastRow: kept || null,
      lastUrl: url || state.lastUrl || '',
      lastGenerated: (kept && (kept.generated || kept.published)) || state.lastGenerated || '',
      staleReadAt: disagreed ? at : (state.staleReadAt || 0),
      staleReadVersion: disagreed ? String(row.version) : (state.staleReadVersion || '')
    });
    return { kind: 'ok', body: r.body, etag: r.etag || '', row: kept, fresh: row, disagreed, state };
  }
  if (r.kind === 'not-modified') {
    writeState(app, { ...state, lastCheckAt: at });
    // The row the document gave last time, so "unchanged" has something to mean. Null only when this machine has
    // never read the document, which the discarded-etag rule above already makes impossible on a real 304.
    return { kind: 'not-modified', status: r.status, row: state.lastVersion && state.lastRow ? state.lastRow : null, state };
  }
  if (r.kind === 'refused' && r.status === 429) {
    // Not retried, and remembered: the cadence window starts here, so a fleet at the ceiling goes quiet instead
    // of spending the rest of the allowance asking to be refused again.
    writeState(app, { ...state, refusedAt: at, refusedStatus: 429 });
    return { kind: 'refused', status: 429, body: r.body, retried: false, state };
  }
  if (r.kind === 'refused') {
    writeState(app, { ...state, refusedAt: at, refusedStatus: r.status });
    return { kind: 'refused', status: r.status, body: r.body, retried: true, state };
  }
  return { kind: 'error', message: r.message || 'the check did not answer', state };
}

function selfTest() {
  let pass = 0, fail = 0;
  const t = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (ok) { pass++; console.log('PASS self-test: ' + name); }
    else { fail++; console.log('FAIL self-test: ' + name + ' -> ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want)); }
  };
  const H = HOUR;
  t('a fresh install asks', decide({}, 1000, 4 * H, false), { go: true, why: 'due' });
  /* The stamp: a document that has gone stale is a refusal, and one that has not is not. Fixed timestamps, so
     the test cannot pass by running on a lucky day. */
  const STALE = { generated: '2026-12-24T14:15:56.763Z', staleAfter: '2026-12-24T15:45:56.763Z' };
  t('a document past its staleAfter is refused', (staleVerdict(STALE, Date.parse('2026-12-24T16:11:00Z')) || {}).staleAt, Date.parse('2026-12-24T15:45:56.763Z'));
  t('a document before its staleAfter is not', staleVerdict(STALE, Date.parse('2026-12-24T15:00:00Z')), null);
  t('a document with no stamp cannot be judged, and is not called stale', staleVerdict({ version: '1.0.0' }, Date.parse('2027-01-01T00:00:00Z')), null);
  t('the refusal names the age it was made', /generated .* minutes before this read/.test(staleVerdict(STALE, Date.parse('2026-12-24T16:11:00Z')).message), true);
  t('a check an hour ago does not ask', decide({ lastCheckAt: 1000 }, 1000 + H, 4 * H, false), { go: false, why: 'checked-recently', ageMs: H });
  t('a check five hours ago asks', decide({ lastCheckAt: 1000 }, 1000 + 5 * H, 4 * H, false), { go: true, why: 'due' });
  t('a manual check always asks', decide({ lastCheckAt: 1000 }, 1000 + 1, 4 * H, true), { go: true, why: 'manual' });
  t('a refusal a minute ago does not ask', decide({ lastCheckAt: 1000, refusedAt: 1000 + H }, 1000 + H + 60, 4 * H, false), { go: false, why: 'refused-recently', ageMs: 60 });
  t('a refusal older than the window asks again', decide({ refusedAt: 1000 }, 1000 + 5 * H, 4 * H, false), { go: true, why: 'due' });
  t('429 is never retried', isRetryable({ kind: 'refused', status: 429 }), false);
  t('503 is retried', isRetryable({ kind: 'refused', status: 503 }), true);
  t('a network error is retried', isRetryable({ kind: 'error', message: 'ENOTFOUND' }), true);
  t('a 404 is not retried', isRetryable({ kind: 'refused', status: 404 }), false);
  // The row that goes backwards. 0.1.21 read after 0.1.23 must not become the answer.
  t('an older read loses to the remembered row', newerOf({ version: '0.1.21' }, { version: '0.1.23' }), { version: '0.1.23' });
  t('a newer read wins', newerOf({ version: '0.1.24' }, { version: '0.1.23' }), { version: '0.1.24' });
  t('the same version keeps the fresh row', newerOf({ version: '0.1.23', file: 'b' }, { version: '0.1.23', file: 'a' }), { version: '0.1.23', file: 'b' });
  t('two hashes are not compared, so the fresh row stands', newerOf({ version: 'abc123' }, { version: 'def456' }), { version: 'abc123' });
  t('nothing remembered keeps the fresh row', newerOf({ version: '0.1.21' }, null), { version: '0.1.21' });
  t('a 304 is not retried', isRetryable({ kind: 'not-modified', status: 304 }), false);

  return { pass, fail };
}

if (require.main === module) {
  const r = selfTest();
  // The three shapes that need the file and the fake network, kept out of the pure block above.
  const fsMod = require('fs');
  const tmp = '/tmp/self-test-userdata';
  const app = { getPath: () => tmp };
  (async () => {
    let calls = 0;
    const okGet = async (url, o) => { calls++; return { kind: 'ok', status: 200, body: '{"version":"1.0.1"}', etag: '"abc"' }; };
    const a = await check({ app, url: 'https://x/version/a/b', manual: false, getOnce: okGet, now: () => 1000 });
    if (a.kind === 'ok' && calls === 1) { r.pass++; console.log('PASS self-test: a 200 is stored with its etag'); } else { r.fail++; console.log('FAIL self-test: a 200 is stored with its etag -> ' + JSON.stringify(a) + ' calls=' + calls); }
    const b = await check({ app, url: 'https://x/version/a/b', manual: false, getOnce: okGet, now: () => 1000 + 60 * 1000 });
    if (b.kind === 'skipped' && calls === 1) { r.pass++; console.log('PASS self-test: the second launch a minute later does not ask'); } else { r.fail++; console.log('FAIL self-test: the second launch a minute later does not ask -> ' + JSON.stringify(b) + ' calls=' + calls); }
    let seenEtag = null;
    const nmGet = async (url, o) => { calls++; seenEtag = o.etag; return { kind: 'not-modified', status: 304 }; };
    const c = await check({ app, url: 'https://x/version/a/b', manual: true, getOnce: nmGet, now: () => 1000 + 5 * HOUR });
    if (c.kind === 'not-modified' && seenEtag === '"abc"') { r.pass++; console.log('PASS self-test: a manual check sends the stored etag and a 304 is an answer'); } else { r.fail++; console.log('FAIL self-test: a manual check sends the stored etag and a 304 is an answer -> ' + JSON.stringify(c) + ' etag=' + seenEtag); }
    /* THE THREE CASES FOR THE DEFECT MEASURED ON 2026-12-23: an installed 1.5.77 whose feed named 1.5.78 said
       "the feed lists no build" because a 304 carried nothing and nothing was remembered beside the etag. */
    {
      const dir2 = '/tmp/self-test-userdata-row'; fsMod.rmSync(dir2, { recursive: true, force: true });
      const app2 = { getPath: () => dir2 };
      const row = { version: '2.0.0', file: 'X-2.0.0.exe', url: 'https://x/X-2.0.0.exe' };
      const get200 = async () => ({ kind: 'ok', status: 200, body: JSON.stringify(row), etag: '"row"' });
      const a1 = await check({ app: app2, url: 'https://x/version/p/os', manual: true, getOnce: get200, now: () => 1000 });
      const st = JSON.parse(fsMod.readFileSync(dir2 + '/update-check.json', 'utf8'));
      if (a1.kind === 'ok' && st.lastVersion === '2.0.0' && st.lastRow && st.lastRow.file === 'X-2.0.0.exe') { r.pass++; console.log('PASS self-test: a 200 stores the row it read, beside the etag'); } else { r.fail++; console.log('FAIL self-test: a 200 stores the row it read, beside the etag -> ' + JSON.stringify(st)); }
      const get304 = async () => ({ kind: 'not-modified', status: 304 });
      const a2 = await check({ app: app2, url: 'https://x/version/p/os', manual: true, getOnce: get304, now: () => 2000 });
      if (a2.kind === 'not-modified' && a2.row && a2.row.version === '2.0.0') { r.pass++; console.log('PASS self-test: a 304 hands back the row the last 200 gave'); } else { r.fail++; console.log('FAIL self-test: a 304 hands back the row the last 200 gave -> ' + JSON.stringify(a2)); }
      // The state file the room's 1.5.77 carried: an etag, no version, so nothing to revalidate against.
      fsMod.writeFileSync(dir2 + '/update-check.json', JSON.stringify({ lastCheckAt: 1, etag: '"orphan"', lastVersion: '' }));
      let sentEtag = 'not-called';
      const getPlain = async (url, o) => { sentEtag = o && o.etag; return { kind: 'ok', status: 200, body: JSON.stringify(row), etag: '"row"' }; };
      const a3 = await check({ app: app2, url: 'https://x/version/p/os', manual: true, getOnce: getPlain, now: () => 3000 });
      if (a3.kind === 'ok' && !sentEtag) { r.pass++; console.log('PASS self-test: an etag with no remembered version is discarded, and the check is a plain GET'); } else { r.fail++; console.log('FAIL self-test: an etag with no remembered version is discarded -> sent etag=' + JSON.stringify(sentEtag)); }
    }
    let n429 = 0;
    const r429 = async () => { n429++; return { kind: 'refused', status: 429, body: 'error code: 1027' }; };
    const d = await check({ app, url: 'https://x/version/a/b', manual: true, getOnce: r429, now: () => 1000 + 9 * HOUR });
    if (d.kind === 'refused' && d.status === 429 && n429 === 1) { r.pass++; console.log('PASS self-test: a 429 costs one request, not three'); } else { r.fail++; console.log('FAIL self-test: a 429 costs one request, not three -> ' + JSON.stringify(d) + ' calls=' + n429); }
    const e = await check({ app, url: 'https://x/version/a/b', manual: false, getOnce: r429, now: () => 1000 + 9 * HOUR + 60 * 1000 });
    if (e.kind === 'skipped' && e.why === 'refused-recently') { r.pass++; console.log('PASS self-test: after a 429 the next launch goes quiet instead of asking again'); } else { r.fail++; console.log('FAIL self-test: after a 429 the next launch goes quiet instead of asking again -> ' + JSON.stringify(e)); }
    let n5 = 0;
    const r5 = async () => { n5++; return { kind: 'refused', status: 503, body: 'nope' }; };
    await check({ app, url: 'https://x/version/a/b', manual: true, getOnce: r5, now: () => 1000 + 20 * HOUR });
    if (n5 === 3) { r.pass++; console.log('PASS self-test: a 503 is retried three times and no more'); } else { r.fail++; console.log('FAIL self-test: a 503 is retried three times and no more -> calls=' + n5); }
    try { fsMod.rmSync(tmp, { recursive: true, force: true }); } catch (e2) {}
    console.log('self-test: ' + r.pass + '/' + (r.pass + r.fail) + ' - ' + r.fail + ' failed');
    process.exit(r.fail ? 1 : 0);
  })();
}

module.exports = { check, decide, isRetryable, getOnce, readState, writeState, rememberedRow, usableState, newerOf, versionParts, staleVerdict, MAX_AGE_MS };
