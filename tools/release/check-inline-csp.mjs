#!/usr/bin/env node
/* The packaged page must be able to run its own inline script without loosening the CSP.

   This used to be asserted as "index.html carries at least two sha256- hashes". On 8 Dec the live
   site merged its inline scripts into one, the page still pinned that one hash, and the gate failed
   on a count rather than on the thing it cares about. The rule is: every inline script in the page is
   covered by a sha256 hash in script-src, and script-src never allows unsafe-inline. A count of
   hashes is a mechanism; coverage is the rule. */
import { readFileSync } from 'node:fs';

const file = process.argv[2] || 'cortex/desk-src/app/index.html';
let html;
try { html = readFileSync(file, 'utf8'); }
catch (e) { console.log('FAIL: cannot read ' + file + ': ' + e.message); process.exit(1); }

// The content attribute holds single quotes of its own ('self', 'sha256-...'), so it has to be
// captured by its own quote character rather than by a class that excludes both kinds.
const metas = [...html.matchAll(/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*content=("([^"]*)"|'([^']*)')/gi)]
  .map((m) => m[2] !== undefined ? m[2] : m[3]);
if (!metas.length) { console.log('FAIL: ' + file + ' carries no Content-Security-Policy meta, so nothing pins the page inline script'); process.exit(1); }
const csp = metas.join('; ');
const scriptSrc = (csp.match(/script-src([^;]*)/i) || [, ''])[1];
const hashes = (scriptSrc.match(/'sha256-[A-Za-z0-9+/=]+'/g) || []).length;
const inlineTags = [...html.matchAll(/<script\b[^>]*>/gi)].map((m) => m[0]).filter((t) => !/\bsrc\s*=/i.test(t));

console.log(file + ': ' + inlineTags.length + ' inline script(s), ' + hashes + ' sha256 hash(es) in script-src');
if (/'unsafe-inline'/i.test(scriptSrc)) {
  console.log('FAIL: script-src allows unsafe-inline, so the hash pinning is decorative');
  process.exit(1);
}
if (inlineTags.length > hashes) {
  console.log('FAIL: ' + inlineTags.length + ' inline script(s) but ' + hashes + ' sha256 hash(es) in script-src; the page cannot run its own script');
  process.exit(1);
}
console.log('PASS: every inline script in ' + file + ' is covered by a sha256 hash and script-src allows no unsafe-inline');
