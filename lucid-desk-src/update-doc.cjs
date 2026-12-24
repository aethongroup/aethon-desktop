'use strict';
/* THE STATIC VERSIONS DOCUMENT, READ IN ONE PLACE.
 *
 * Why this file exists (2026-12-23). LUCID's desktop asked /version/lucid/<os> on every launch, and that route
 * is a Worker invocation. On 22 Dec the account's free Workers allowance ran out: aethon-dl was 89.4% of the
 * account's requests, the room and the bridge paid for it with 429s all evening, and every Pages project on
 * the account answered its own site page for /api/*. There is now a static document,
 * https://datum-dl.pages.dev/versions.json, carrying every product and platform row with version, the direct
 * asset url, size and sha256. It is generated from the same release list the router uses, it costs no Worker
 * request, and it answers a real ETag and a 304.
 *
 * So LUCID reads that document, through the shared policy in update-check.cjs (a four-hour floor, If-None-Match,
 * and no retry of a 429). This file is the part that turns an answer into a verdict, kept pure and free of
 * Electron so every branch below can be tested without a window, a clock or a network.
 *
 * THE THREE ANSWERS STAY APART, which is the rule the card was built on:
 *   - a row newer than what is running                                    -> available
 *   - a row that is the same or older                                     -> current
 *   - no row, no digest, a refusal, a 304 with nothing cached, an unreadable document
 *                                                                         -> unknown, with the reason named
 * "I did not look" is never reported as "you are current", and a skipped check is never reported as either.
 */

const PRODUCT = 'lucid';

function verParts(v) {
  return String(v || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
}

function verNewer(a, b) {
  const x = verParts(a), y = verParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i] || 0, q = y[i] || 0;
    if (p !== q) return p > q;
  }
  return false;
}

/* The document is { products: [ { product, label, generated, staleAfter, platforms: { windows: {...}, ... } } ] }.
 * A row is only usable if it names a version, a url and a sha256: a row without the digest is a row whose
 * download could not be checked, and the download refuses to hand an unverified file to the OS. */
function pickRow(doc, product, os) {
  if (!doc || typeof doc !== 'object' || !doc.products) {
    return { kind: 'not_a_document', why: 'the document carries no products, so nothing could be read from it' };
  }
  /* TWO SHAPES, ONE ROW. On 2026-12-22 the document carried products as an ARRAY of {product, platforms}; by
   * 00:23Z on 23 Dec the same URL carried it as an OBJECT keyed by product name, with the same rows inside.
   * A reader that understood only the first would have answered "the document carries no row for lucid" on
   * every launch from then on - and the app would have stopped updating with a reason that reads like the
   * feed's fault. Both shapes are read here, and the shape that was read is named in the log. */
  const isArr = Array.isArray(doc.products);
  const p = isArr ? doc.products.find((x) => x && x.product === product) : doc.products[product];
  const shape = isArr ? 'array' : 'object';
  if (!p) {
    const seen = isArr ? doc.products.map((x) => x && x.product).filter(Boolean) : Object.keys(doc.products);
    return { kind: 'no_product', why: 'the document carries no row for ' + product + ' (it carries: ' + (seen.join(', ') || 'nothing') + ')', shape };
  }
  const plats = (p && p.platforms) || {};
  const row = plats[os];
  if (!row) {
    return { kind: 'no_platform', why: 'the document carries no ' + os + ' row for ' + product + ' (it carries: ' + (Object.keys(plats).join(', ') || 'nothing') + ')' };
  }
  return { kind: 'ok', row, shape, generated: p.generated || doc.generated || null, staleAfter: p.staleAfter || doc.staleAfter || null };
}

/* Every way an answer can fail to name installable bytes, each with the card's own word for it. The four are
 * not interchangeable: a withheld row is the feed saying it cannot vouch for what it has, a no-build row is a
 * product with nothing published, a row missing its digest is a row whose download could not be checked, and an
 * answer with nothing readable in it is the feed answering nothing this app understands. Folding any of them
 * into "current" tells a person they are up to date when nothing was measured - the direction that stops people
 * updating. */
function rowProblem(row) {
  if (!row) return { kind: 'check', why: 'the document carries no row for this platform' };
  const withheld = row.state === 'withheld' || row.available === false || !!row.unavailable;
  if (withheld) {
    const code = (row.unavailable && (row.unavailable.code || row.unavailable.kind || row.unavailable.status)) || null;
    return { kind: 'withheld', why: code ? ('the feed withheld this route: ' + code) : 'the feed withheld this route' };
  }
  if (row.no_builds) return { kind: 'no_build', why: 'no build is published for this platform' };
  if (row.state && row.state !== 'build') return { kind: 'withheld', why: 'the row is in state ' + row.state + ', so it does not name installable bytes' };
  if (!row.version && !row.url && !row.sha256) return { kind: 'check', why: 'the answer carries nothing this app can read' };
  if (!row.version) return { kind: 'row', why: 'the row carries no version' };
  if (!row.url) return { kind: 'row', why: 'the row carries no url, so there is nothing to download' };
  if (!row.sha256) return { kind: 'row', why: 'the row carries no sha256, so a download could not be checked against it' };
  return null;
}

/* One row, read the same way whether it came from a 200 just now or from the cache behind a 304. */
function applyRow(row, current, extra, generated) {
  const problem = rowProblem(row);
  if (problem) {
    const tail = (row && row.notes) ? ' - ' + row.notes : '';
    return { status: 'unknown', version: null, url: null, sha256Url: null, row: null, generated: generated || null,
      errorKind: problem.kind,
      error: problem.why + tail };
  }
  const version = String(row.version);
  return { status: verNewer(version, current) ? 'available' : 'current', version,
    url: row.url || null, sha256Url: row.sha256 || null, errorKind: null, error: null, row, generated: generated || null };
}

/* decideFromCheck() takes what the policy returned and says what the card should show. Pure: no file, no
 * network, no clock, so every branch has a test.
 *
 *   result:  { kind: 'ok'|'not-modified'|'skipped'|'refused'|'error', body?, status?, why?, message? }
 *   cached:  the row the last 200 answered, or null
 *   current: app.getVersion()
 */
function decideFromCheck(result, cached, current, opts) {
  const o = opts || {};
  const r = result || {};
  const product = o.product || PRODUCT;
  const os = o.os || '';

  if (r.kind === 'skipped') {
    /* A SKIPPED CHECK HAS NO VERDICT. The cadence said "not now", so nothing was measured: the previous answer
     * stands and this says so rather than claiming either state. */
    return { status: 'skipped', why: r.why || 'cadence', errorKind: null, error: null, generated: null };
  }

  if (r.kind === 'not-modified') {
    /* 304 IS AN ANSWER: the document has not changed since the last 200. On a fresh process there is nothing
     * in memory, which is why the row is cached; with no cache at all the honest answer is that nothing was
     * measured, not "you are current". */
    if (!cached) {
      return { status: 'unknown', errorKind: 'not_modified', error: 'the document answered 304 and this install has no row cached, so nothing was measured', generated: null };
    }
    return Object.assign(applyRow(cached, current, 'cached ', null), { notModified: true });
  }

  if (r.kind === 'ok') {
    let doc = null;
    try { doc = JSON.parse(r.body); } catch (e) {
      return { status: 'unknown', errorKind: 'check', error: 'the document is not JSON: ' + ((e && e.message) || e), generated: null };
    }
    const picked = pickRow(doc, product, os);
    if (picked.kind !== 'ok') return { status: 'unknown', errorKind: 'check', error: picked.why, generated: doc.generated || null };
    const v = applyRow(picked.row, current, '', picked.generated);
    v.staleAfter = picked.staleAfter || null;
    v.shape = picked.shape || null;
    return v;
  }

  if (r.kind === 'refused') {
    /* A refusal is not a verdict about the build, and it is not silence either. 429 is the account's allowance,
     * which the policy already refuses to retry and remembers, so the next automatic check stays quiet. */
    const quota = r.status === 429;
    return { status: 'unknown', errorKind: 'network', generated: null,
      error: quota ? 'the document answered 429 (the download host is at its allowance), so nothing was measured' : 'the document answered ' + r.status + ', so nothing was measured' };
  }

  return { status: 'unknown', errorKind: 'network', error: (r.message || 'the document did not answer'), generated: null };
}

/* WHAT A SKIPPED CHECK LEAVES BEHIND.
 *
 * A check the cadence skipped measured nothing, so it cannot change the answer: the status, version, url and
 * error from BEFORE the check come back exactly as they were.
 *
 * Why this is a function and not two lines in main.js. Measured 2026-12-24 on 1.10.156 against the live feed:
 * updCheck() set status='checking' on entry, and its skip branch read
 *   upd.status = upd.status === 'checking' ? 'idle' : upd.status
 * - and since the status had just been set to 'checking', that expression is always 'idle'. So a cadence skip
 * erased an "available 1.10.157" the previous check had found, while the log line printed at the same moment
 * said "the previous answer stands". The app logged "available version 1.10.157", 40ms later the page's own
 * state went checking then idle, and the update card was gone: a person on 1.10.156 opening LUCID had no way
 * to update at all. A log line that says one thing while the state says another is how the next defect hides.
 *
 * The one status that is not restored is 'checking': putting it back would leave the card spinning forever, so
 * a skip that finds a check already in flight settles to 'idle' and says so in the log.
 */
function stateAfterSkip(before) {
  const b = before || {};
  const keep = (v) => (v === undefined ? null : v);
  return {
    status: b.status && b.status !== 'checking' ? b.status : 'idle',
    version: keep(b.version),
    url: keep(b.url),
    sha256Url: keep(b.sha256Url),
    error: keep(b.error),
    errorKind: keep(b.errorKind)
  };
}

module.exports = { PRODUCT, verNewer, pickRow, rowProblem, decideFromCheck, stateAfterSkip };
