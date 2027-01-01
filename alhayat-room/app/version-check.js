/* One version-document read for the web apps. THIS FILE IS THE SOURCE OF TRUTH; it is vendored into each app
 * tree, because each app is served on its own and cannot reach a shared path.
 *
 * Why it exists (2026-12-22). Two things emptied the account's free Worker allowance for the second time in
 * ten days. One was apps asking for the version document with a fresh timestamp on the URL, which no cache can
 * ever answer - that is fixed at each call site. The other was that nothing in the web fleet had a cadence:
 * every launch of every app asked, so even a revalidated 304 is a Worker request, and a 304 is cheaper than a
 * document but it is not free. Only not asking is free.
 *
 * So: ask at most once per four hours, keep the ETag, and send it back so the first ask after the window is a
 * 304 rather than a document. A 429 is remembered and is not retried here - a quota answer has an hour or more
 * of life in it, and a page that retries it spends the rest of the allowance asking to be refused.
 *
 *   AethonVersionCheck.fetchDoc('version.json')              -> { kind: 'ok'|'skipped'|'not-modified'|'refused'|'error', doc }
 *   AethonVersionCheck.fetchDoc('version.json', {manual:true}) -> the person asked, so it always asks
 */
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

(function (global) {
  'use strict';
  var KEY = 'aethon.versionCheck.v1';
  var FOUR_HOURS = 4 * 3600 * 1000;

  function readState() {
    try { return JSON.parse(global.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeState(s) {
    try { global.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode: ask again next load */ }
  }
  /* due() is the whole cadence rule, and it is a function so it can be tested without a browser. A refusal and
     a check both start the same window: after a 429 the app is quieter than after a 200, not louder. */
  function due(st, now, manual) {
    if (manual) return true;
    var last = Math.max(Number(st && st.lastCheckAt) || 0, Number(st && st.refusedAt) || 0);
    if (!last) return true;
    var age = now - last;
    return !(age >= 0 && age < FOUR_HOURS);
  }
  /* force: read the document itself - no four-hour window, no stored ETag, no 304. It exists for the one case the
     cadence cannot answer: a stored document that disagrees with the page about the build id (see offer()). */
  function fetchDoc(url, opts) {
    opts = opts || {};
    var now = Date.now(), st = readState();
    if (!opts.force && !due(st, now, !!opts.manual)) return Promise.resolve({ kind: 'skipped', doc: st.doc || null });
    var init = { cache: opts.force ? 'reload' : 'no-cache' };
    if (st.etag && !opts.force) init.headers = { 'If-None-Match': st.etag };
    return global.fetch(url, init).then(function (r) {
      if (r.status === 304) { writeState({ lastCheckAt: now, etag: st.etag || '', doc: st.doc || null }); return { kind: 'not-modified', doc: st.doc || null }; }
      if (r.status === 429) { writeState({ lastCheckAt: st.lastCheckAt || 0, etag: st.etag || '', doc: st.doc || null, refusedAt: now, refusedStatus: 429 }); return { kind: 'refused', status: 429, doc: st.doc || null }; }
      if (!r.ok) { return { kind: 'refused', status: r.status, doc: null }; }
      var etag = '';
      try { etag = (r.headers && r.headers.get && r.headers.get('etag')) || ''; } catch (e) { etag = ''; }
      return r.json().then(function (doc) {
        writeState({ lastCheckAt: now, etag: etag, doc: doc });
        return { kind: 'ok', doc: doc };
      });
    }).catch(function (e) {
      return { kind: 'error', error: String((e && e.message) || e), doc: null };
    });
  }
  /* IS THE SERVED DOCUMENT A NEWER BUILD THAN THE PAGE READING IT?
   *
   * The banner compared version numbers, and a number only moves when a person bumps it - so a deploy that
   * changed the bytes under an unchanged number was announced to nobody: the person pressed "check for updates"
   * and was told they were current while the service worker swapped the shell behind them. Measured 2026-12-30:
   * the room was deployed twice at 1.5.339 with different bytes, and the served content id moved between them.
   *
   * So the comparison is by CONTENT ID - the document's `build` against the id this page was built with -
   * because those move when the bytes move. The version number is a DECLARED FALLBACK for the case where one
   * side carries no id at all, and the fallback says which side that was rather than happening quietly.
   *
   * A page is never offered a DOWNGRADE: an id that differs while the document's version is older means the
   * host is serving an older tree, which is a fault to fix there and not an update to install here.
   */
  function cmp(a, b) {
    var x = String(a || '0').split('.').map(function (n) { return parseInt(n, 10) || 0; });
    var y = String(b || '0').split('.').map(function (n) { return parseInt(n, 10) || 0; });
    for (var i = 0; i < 3; i++) { var d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; }
    return 0;
  }
  function offer(doc, pageBuild, pageVersion) {
    var servedBuild = String((doc && doc.build) || '').trim();
    var mine = String(pageBuild || '').trim();
    var served = String((doc && doc.version) || '').trim();
    var page = String(pageVersion || '').trim();
    if (servedBuild && mine) {
      if (servedBuild === mine) return { offer: false, by: 'build', why: 'the served build is this page' };
      if (served && page && cmp(served, page) < 0) return { offer: false, by: 'build', why: 'the served build is older than this page, so this is not an update' };
      /* SAME VERSION, DIFFERENT ID: NOT YET AN UPDATE. A build id is a content hash and cannot be ordered, so at an
         unchanged version number a differing id is two very different things: a host serving newer bytes under the
         same number (a real update), or a document this device stored hours ago that no longer describes the page it
         is running (a stale copy of the truth). Measured on the live page 2027-01-01: the page was build
         vc0abd1a33efe, the stored document was from 16:04Z and named v551df211e87f at the same 1.5.352, and the
         banner said "تحديث جاهز" for three hours and would have said it for four more - the four-hour window meant
         the wrong copy was never re-read, and the banner survived the host being corrected. So the caller is told
         the answer is unsettled and must re-read the document before this is called an update. */
      if (served && page && cmp(served, page) === 0) return { offer: true, by: 'build', unsettled: true,
        why: 'the served build differs at the same version, so the document is re-read before this is called an update' };
      return { offer: true, by: 'build', why: 'the served build differs from this page' };
    }
    var byVersion = !!(served && page && cmp(served, page) > 0);
    return { offer: byVersion, by: 'version',
             why: 'no content id on ' + (servedBuild ? 'this page' : 'the served document') + ', so the version numbers decide' };
  }
  global.AethonVersionCheck = { fetchDoc: fetchDoc, due: due, offer: offer, KEY: KEY, FOUR_HOURS: FOUR_HOURS };
})(typeof window !== 'undefined' ? window : globalThis);
