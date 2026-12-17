#!/usr/bin/env node
/* A watch that builds its coverage out of the document it audits cannot report the document shrinking.
 *
 * dl-route-watch builds the routes it checks by iterating the feed's own products[*].platforms, so a row
 * that disappears takes its own check with it and the run still prints green over whatever is left. That
 * is the one change the watch exists to catch, and it was the one it could not see.
 *
 * So: the pairs the feed carried on 2026-12-13 are written down in dl-required-rows.json, and every one of
 * them must still be there before anything is looped over. Rows added later are free - the watch checks the
 * feed plus this list - and a row that disappears is a red naming it.
 *
 * One rule here is a promise rather than a snapshot: every product must carry a web row, because "every
 * program installs from the browser" is what the user told people. An exemption is a decision with a reason
 * in this file, never a quiet skip.
 *
 *   node tools/release/assert-required-rows.mjs /tmp/site-feed.json
 * exit 0 every required row is present / 1 a row is missing / 3 the feed or the list could not be read
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/* THE ROUTER'S OWN DECLARATION, read as text the way the generator reads its other tables out of
   worker.js. A product whose entry declares no web family (web: null) has no browser build by decision, and
   this assertion must say that in the router's own terms rather than keep a second list of names that says the
   same thing. Measured 2026-12-17: the run named hub and datum-tv as "2 product(s) carry no web row" while
   worker.js said web: null for both - hub's comment says it is a desktop program, and datum-tv's page is
   served at datum-tv.pages.dev from the tree with no separate package. A name list beside the table drifts
   from it; the table is the place the decision is written. */
function webFamiliesFrom(text) {
  const m = /var PRODUCTS = \{([\s\S]*?)\n\};/.exec(String(text));
  if (!m) return null;
  const out = {};
  for (const pm of m[1].matchAll(/^\s*"?([A-Za-z0-9_-]+)"?\s*:\s*\{([^}]*)\}/gm)) {
    const web = /web\s*:\s*(null|\[[^\]]*\])/.exec(pm[2]);
    if (!web) continue;
    out[pm[1]] = web[1] === 'null' ? [] : [...web[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  }
  return out;
}
const routerPath = join(here, 'datum-dl-worker', 'worker.js');
let webFamilies;
try {
  webFamilies = webFamiliesFrom(readFileSync(routerPath, 'utf8'));
} catch (e) {
  webFamilies = null;
}
if (!webFamilies) {
  console.error(`CANNOT MEASURE: the router's product table could not be read out of ${routerPath}, so whether a product declares a web build is unknown - and a promise checked against an unknown declaration is not checked`);
  process.exit(3);
}

const feedPath = process.argv[2];
if (!feedPath) {
  console.error("CANNOT MEASURE: no feed file was named, so nothing was compared against the required rows");
  process.exit(3);
}
let feed, req;
try {
  feed = JSON.parse(readFileSync(feedPath, "utf8"));
} catch (e) {
  console.error(`CANNOT MEASURE: the feed at ${feedPath} could not be read (${e.message}), so no row was compared`);
  process.exit(3);
}
try {
  req = JSON.parse(readFileSync(join(here, "dl-required-rows.json"), "utf8"));
} catch (e) {
  console.error(`CANNOT MEASURE: the required-row list could not be read (${e.message}), so a missing row could not be told from a missing list`);
  process.exit(3);
}
const have = new Set();
for (const [prod, body] of Object.entries(feed.products || {})) {
  for (const os of Object.keys((body && body.platforms) || {})) have.add(`${prod}/${os}`);
}
const required = req.required_pairs || [];
const missing = required.filter((p) => !have.has(p));
const added = [...have].filter((p) => !required.includes(p)).sort();
console.log(`required rows: ${required.length}, the feed carries ${have.size}, of which ${added.length} were not in the snapshot (free, and checked)`);
if (added.length) console.log(`   new since the snapshot: ${added.join(", ")}`);

/* THE PROMISE, NOT A NAME LIST. Every product is meant to install from the browser, and a product with no
   web row is accounted for by the router table's own declaration, read above. A product whose table entry
   declares a web family and has no row is a real gap and stays red; a product whose entry declares web: null
   is a decision, printed in the router's terms. This also fails when a declaration disappears, which the name
   list it replaces could not see. */
let failed = false;
if (req.web_everywhere) {
  const products = Object.keys(feed.products || {});
  const declared = [];
  const noWeb = [];
  for (const p of products) {
    if (have.has(`${p}/web`)) continue;
    const fams = webFamilies[p];
    if (Array.isArray(fams) && fams.length === 0) declared.push(p);
    else if (!Array.isArray(fams)) noWeb.push(`${p} (it is not in the router's product table at all)`);
    else noWeb.push(`${p} (the router declares ${fams.join(", ")} for it)`);
  }
  console.log(`web rows: ${products.length - declared.length - noWeb.length} of ${products.length} product(s) carry a web row; ${declared.length} declare no web build in the router table, so there is no row to expect: ${declared.join(", ")}`);
  if (noWeb.length) {
    failed = true;
    console.error(`FAIL: ${noWeb.length} product(s) carry no web row, and every product is meant to install from the browser:`);
    for (const n of noWeb) console.error(`   ${n}`);
    console.error("   Either the product gains a web row, or the router's product table declares web: null for it. A name list is not an answer: it is the same fact kept in two places.");
  }
} else {
  console.log("the every-product-has-a-web-row rule is switched off in the required-row list");
}

if (missing.length) {
  failed = true;
  console.error(`FAIL: ${missing.length} row(s) the feed carried on ${req.taken_at} are gone: ${missing.join(", ")}`);
  console.error("   A row disappearing is a red, not a smaller green: the watch would otherwise stop checking it and still pass.");
}
if (failed) process.exit(1);
console.log(`OK: every one of the ${required.length} rows in the snapshot is still in the feed`);
