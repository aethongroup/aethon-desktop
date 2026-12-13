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

/* The promise, not the snapshot. Products with no web row break what the user told people; an exemption is
   a decision written here with its reason, so the next reader can see it was made rather than missed. */
const webExempt = req.web_exempt || {};
let failed = false;
if (req.web_everywhere) {
  /* What the promise actually covers, said out loud: an exemption is a decision with a reason, and a
     reader of a green run has to be able to see how many products the promise was applied to. */
  const exempted = Object.keys(feed.products || {}).filter((p) => p in webExempt);
  if (exempted.length) {
    console.log(`web rows: ${Object.keys(feed.products || {}).length - exempted.length} of ${Object.keys(feed.products || {}).length} product(s) are held to the promise; ${exempted.length} carry no web build by design, each with its reason in dl-required-rows.json: ${exempted.join(", ")}`);
  }
  const noWeb = Object.keys(feed.products || {}).filter(
    (p) => !have.has(`${p}/web`) && !(p in webExempt)
  );
  if (noWeb.length) {
    failed = true;
    console.error(`FAIL: ${noWeb.length} product(s) carry no web row, and every product is meant to install from the browser: ${noWeb.join(", ")}`);
    console.error(`   Either the product gains a web row, or it is listed in web_exempt in ${join(here, "dl-required-rows.json")} with the reason it has none.`);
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
