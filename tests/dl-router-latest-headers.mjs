// The router's static /latest redirects must carry a stated cache policy, and only the router's.
//
// 2026-12-20: the rule said no-store, so every read of the redirect still cost a Worker request - the edge
// was told not to answer a question it had already answered. It now states a bounded policy (60 s, the same
// lifetime the row itself is cached for) and the release cannot be outrun by more than that.
//
// 2026-12-14: /dl/cortex/windows on aethon-dl answered 302 with cache-control: no-store, while
// /latest/cortex/windows on the same host answered a bare 302 with no cache-control at all - a static
// _redirects rule is answered before the Worker, so the Worker's header never applied. A redirect naming a
// release that was then pulled to draft could be held by anything in between.
//
// Asserted on the generator's source (the generated files are build output and not in a clean checkout):
//   1. the --assets block writes a _headers file with a /latest/* rule whose Cache-Control is a bounded
//      public max-age, not no-store and not absent;
//   2. the Pages site's _headers template, written for every other mode, has no /latest/ rule - the site
//      lane's file is not changed by the router's rule.
// Both go red: delete the writeFileSync and (1) fails; paste the rule into the site template and (2) fails.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const src = fs.readFileSync('tools/release/derive-downloads.mjs', 'utf8');
/* the locator had drifted: it looked for a comment that begins "The router", and the block now begins with
   "DECISION, so nobody re-litigates it". A check that cannot find its subject fails for the wrong reason and
   would have gone on failing whatever the rule said, so the locator names the block by its own first word. */
const assetsStart = src.indexOf('if (ASSETS_OUT) {\n  /* DECISION');
assert.ok(assetsStart > 0, 'cannot find the --assets block that writes the router table');
const m = /writeFileSync\(join\(ASSETS_OUT, '_headers'\), '([^']*)'\)/.exec(src.slice(assetsStart));
assert.ok(m, 'the --assets block writes no _headers: the static /latest redirects have no stated cache policy');
const body = m[1].replace(/\\n/g, '\n');
assert.match(body, /^\/latest\/\*\n  Cache-Control: public, max-age=60$/m, 'the router _headers has no "/latest/*" rule with a bounded public max-age (found: ' + JSON.stringify(body) + ')');
assert.ok(!/no-store/.test(body), 'the router _headers still tells the edge not to cache /latest: every read costs a Worker request');
const siteStart = src.indexOf("writeFileSync(join(OUT, '_headers'), `");
const siteEnd = src.indexOf('`)', siteStart + 40);
assert.ok(siteStart > 0 && siteEnd > siteStart, 'cannot find the Pages _headers template');
const site = src.slice(siteStart, siteEnd);
assert.ok(!/^\/latest\//m.test(site), 'the Pages site _headers carries a /latest/ rule: that file is the site lane\'s and the router rule belongs only in --assets');
console.log('PASS: the router _headers (--assets) states a bounded public max-age on /latest/*, and the Pages site _headers has no /latest rule');
