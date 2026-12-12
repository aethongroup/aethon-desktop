#!/usr/bin/env node
/* Every inline script in the built page must be named by the page's own CSP, by hash.
 *
 * The build derives the CSP from the page in the same pass, so today they agree by construction. That
 * is exactly why this check exists: "by construction" is a fact about the order of operations, and
 * the order is the thing a later edit changes. On 2026-12-11 a one-line change to the pre-paint script
 * made its hash stop matching the whitelist, and the browser refused to run the script - the page
 * still loaded, only the language and theme pre-paint were gone, so nothing failed visibly. A page
 * that is wrong for one frame looks like a page.
 *
 * Two assertions, both directions, because a list of hashes can be wrong in two ways:
 *   - an inline script whose hash the CSP does not name -> the browser refuses to run it
 *   - a hash in the CSP that matches no inline script -> a whitelist entry nobody can account for
 *
 * Usage: node tools/check-csp-hashes.mjs [--page public/index.html]
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const PAGE = opt('page', 'public/index.html');
const html = readFileSync(PAGE, 'utf8');

/* The content is full of single quotes ('self', 'sha256-...'), so it has to be captured by its own
   delimiter rather than by "not a quote": the first version stopped at the first ' and read a CSP with
   no script-src in it, which is the same defect as reading a field that is not there. */
const csp = (html.match(/<meta\s+http-equiv=["']Content-Security-Policy["']\s+content=("([^"]*)"|'([^']*)')/i) || []).slice(2).find(Boolean);
if (!csp) { console.error('FAIL: the page carries no Content-Security-Policy, so there is nothing to compare against'); process.exit(3); }
const scriptSrc = (csp.match(/script-src([^;]*)/i) || [])[1];
if (!scriptSrc) { console.error('FAIL: the CSP has no script-src directive, so no script hash can be named'); process.exit(3); }
const named = new Set((scriptSrc.match(/'sha256-[^']+'/g) || []).map((s) => s.slice(1, -1)));

const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (!inline.length) { console.error('FAIL: the page has no inline script, so this check measured nothing'); process.exit(3); }

let bad = 0;
const seen = new Set();
for (const [i, body] of inline.entries()) {
  const h = 'sha256-' + createHash('sha256').update(body, 'utf8').digest('base64');
  seen.add(h);
  if (!named.has(h)) {
    console.error(`FAIL: inline script ${i + 1} (${body.length} bytes, starts ${JSON.stringify(body.trim().slice(0, 40))}) hashes to ${h}`);
    console.error('      and the CSP does not name it. The browser will refuse to run it: the page loads and is wrong.');
    bad++;
  }
}
for (const h of named) {
  if (!seen.has(h)) {
    console.error(`FAIL: the CSP names ${h} and no inline script in the page hashes to it - a whitelist entry that matches nothing`);
    bad++;
  }
}
if (bad) { console.error(`FAIL: ${bad} CSP/script disagreement(s)`); process.exit(1); }
console.log(`PASS: ${inline.length} inline script(s) in the built page, each named by the page's own CSP (${named.size} hash(es) listed, none stale)`);
