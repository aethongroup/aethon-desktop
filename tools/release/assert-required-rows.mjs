#!/usr/bin/env node
/* A watch that builds its coverage out of the document it audits cannot report the document shrinking.
 *
 * dl-route-watch builds the routes it checks by iterating the feed's own products[*].platforms, so a row
 * that disappears takes its own check with it and the run still prints green over whatever is left. That
 * is the one change the watch exists to catch, and it was the one it could not see.
 *
 * So: the pairs the feed carries are written down in dl-required-rows.json, and every one of them must
 * still be there before anything is looped over. A row that disappears is a red naming it.
 *
 * AND THE LIST HAS TO BE CURRENT, NOT MERELY NON-SHRINKING. Until 2026-12-22 a row the feed carried and the
 * file had never heard of printed as "free, and checked" - true of the watch, false of the claim it was
 * feeding: "every product is on Windows, Android and Linux" was measured against a set written on
 * 2026-12-13 while 17 of the feed's 90 rows had arrived since (every alhayat-room and hub row, datum-tv's
 * Android one, ident's web one, and five of majlis's). So an unrecorded pair is exit 4 now, named, and the
 * fix is one commit adding it with the reason. The watch already checks those rows either way; what the
 * code refuses is a completeness sentence measured against a list nobody has refreshed.
 *
 * One rule here is a promise rather than a snapshot: every product must carry a web row, because "every
 * program installs from the browser" is what the user told people. Whether a product is exempt is read from
 * the two places that know - the router's product table, and the feed's own unavailable.web.kind - never from
 * a list of names kept here. A missing build is a gap even when the table declares no web family, because the
 * feed is the source that says a build is owed.
 *
 *   node tools/release/assert-required-rows.mjs /tmp/site-feed.json
 * exit 0 every required row is present and the snapshot is current / 1 a row the snapshot carried is gone /
 * 2 a product has no web row and no product decision / 3 the feed or the list could not be read /
 * 4 the snapshot is stale - the feed carries rows it has never heard of.
 *
 * TWO ANSWERS THAT WERE ONE. Both a vanished row and a product with no web row used to exit 1, and the
 * workflow around this file turned that 1 into "this run covered fewer rows than the feed carried".
 * Measured 2026-12-20 (run 50582938670): 73 required rows, the feed carried 85, 12 of them new since the
 * snapshot and checked - coverage was complete - and the failure was cortex-full, whose web absence the
 * feed calls "missing_build" rather than a decision. The run told its reader a row had gone missing when
 * the thing to fix was one product's missing build, and the reader cannot act on the sentence it was given.
 * So they are two codes now, and the caller prints a sentence about the one that happened.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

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
    /* A PRODUCT WITH NO web KEY IS IN THE TABLE AND DECLARES NO WEB FAMILY - it is not missing from the
       table. Measured 2026-12-22: majlis was added on 2026-12-21 as `{ repo, desk: ["v"] }` with no web key,
       and this parser skipped it, so the run reported "it is not in the router's product table at all" -
       a sentence about the table that was false, pointing a reader at the wrong file. The two states are
       different and both are now read: absent from the table (undefined) versus present with no web
       family ([]). */
    out[pm[1]] = !web ? [] : (web[1] === 'null' ? [] : [...web[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]));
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

/* THE CLASSIFICATION, as one function so it can be planted and checked rather than reasoned about. The table
   says whether a row is expected; the feed's kind says whether the absence was decided. Two kinds are
   decisions - product_decision (no browser build by choice) and release_policy (how releases are published,
   not a build that is owed) - and missing_build is the only kind that is a gap. A kind nobody wrote down is a
   gap too: a claim nobody made cannot be a decision. */
const DECIDED_KINDS = new Set(['product_decision', 'release_policy']);

/* THE EXIT CODE, computed from the two counts so it can be checked rather than reasoned about. Coverage
   comes first because a row that has gone is a route nobody is checking any more; a product with no web
   row is a product gap. They are different sentences to different people, and one code for both is how
   this run told its reader to hunt a missing row when a product had no web build. */
function verdictCode(missingCount, gapCount, staleCount = 0) {
  if (missingCount > 0) return 1;
  if (gapCount > 0) return 2;
  if (staleCount > 0) return 4;
  return 0;
}

function webRowVerdict({ hasRow, tableFams, cell }) {
  if (hasRow) return { state: 'row', line: '' };
  const kind = cell && cell.kind ? String(cell.kind) : '';
  const said = cell && cell.reason ? String(cell.reason).replace(/\s+/g, ' ').slice(0, 200) : '';
  if (!Array.isArray(tableFams)) return { state: 'gap', line: 'it is not in the router\'s product table at all, so nothing declares whether a web row is expected' };
  if (tableFams.length) return { state: 'gap', line: `the router declares ${tableFams.join(', ')} for it and the feed carries no web row` };
  if (DECIDED_KINDS.has(kind)) return { state: 'declared', line: said || `declared no web build (${kind})` };
  return { state: 'gap', line: `the router declares no web family, but the feed calls its absence "${kind || 'undeclared'}" rather than a decision${said ? ` - ${said}` : ''}` };
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  let n = 0, bad = 0;
  const ok = (cond, name, detail) => { n += 1; if (!cond) { bad += 1; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); } };
  const cell = (kind, reason) => ({ kind, reason });
  ok(webRowVerdict({ hasRow: true, tableFams: ['x-web-v'], cell: null }).state === 'row', 'a product with a web row passes, whatever else is declared');
  ok(webRowVerdict({ hasRow: false, tableFams: [], cell: cell('product_decision', 'desktop program') }).state === 'declared', 'product_decision passes as a decision');
  ok(webRowVerdict({ hasRow: false, tableFams: [], cell: cell('release_policy', 'only a prerelease exists') }).state === 'declared', 'release_policy passes as a decision about how releases are published, not a build that is owed');
  ok(webRowVerdict({ hasRow: false, tableFams: [], cell: cell('missing_build', 'not cut yet') }).state === 'gap', 'missing_build is a gap: the feed says a build is owed');
  ok(webRowVerdict({ hasRow: false, tableFams: [], cell: null }).state === 'gap', 'no declaration at all is a gap: a claim nobody wrote down cannot be a decision');
  ok(webRowVerdict({ hasRow: false, tableFams: [], cell: cell('', '') }).state === 'gap', 'an empty kind is a gap, not a decision');
  ok(webRowVerdict({ hasRow: false, tableFams: ['ident-web-v'], cell: cell('product_decision', 'x') }).state === 'gap', 'a declared web family with no row is a gap even when the feed calls it a decision');
  ok(webRowVerdict({ hasRow: false, tableFams: undefined, cell: cell('product_decision', 'x') }).state === 'gap', 'a product missing from the router table is a gap');
  ok(/missing_build/.test(webRowVerdict({ hasRow: false, tableFams: [], cell: cell('missing_build', 'not cut yet') }).line), 'the gap line names the kind it read');
  ok(/desktop program/.test(webRowVerdict({ hasRow: false, tableFams: [], cell: cell('product_decision', 'desktop program') }).line), 'the declared line prints the feed\'s own sentence');
  /* THE CODE THAT REACHES THE CALLER, from the two facts it is computed from. A row gone and a web rule
     broken are different sentences and different people; one code for both is how a run told its reader
     to go looking for a missing row on 2026-12-20 when a product had no web build. */
  ok(verdictCode(0, 0) === 0, 'nothing wrong is a pass');
  ok(verdictCode(1, 0) === 1, 'a gone row is 1');
  ok(verdictCode(0, 2) === 2, 'a broken web rule is 2, not 1');
  ok(verdictCode(3, 4) === 1, 'both wrong answers 1, and the coverage failure is the one named first');
  /* A LIST THAT HAS GONE STALE IS ITS OWN ANSWER. Rows the feed carries and the snapshot has never heard
     of used to be printed as "free, and checked", so the file could sit at a ten-day-old set and the
     completeness sentence would keep quoting it. Measured 2026-12-22: 17 of the feed's 90 rows were not in
     the snapshot, including every alhayat-room and hub row and datum-tv's Android one. */
  ok(verdictCode(0, 0, 3) === 4, 'a stale list is 4, not a pass');
  ok(verdictCode(1, 0, 3) === 1, 'a gone row outranks a stale list');
  ok(verdictCode(0, 2, 3) === 2, 'a broken web rule outranks a stale list');
  if (bad) { console.log(`self-test FAILED: ${bad} of ${n}`); process.exit(1); }
  console.log(`self-test: ${n} checks passed`);
  process.exit(0);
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
const gone = required.filter((p) => !have.has(p));
/* A ROW CAN GO FOR A REASON, AND THEN IT IS A LINE AND NOT A RED. Measured 2026-12-24: ferry/mac and
   ferry/mac-intel were carried on 2026-12-22 and are gone, because the newest FERRY release carries no dmg -
   the last one that did was v0.1.6 - and mac builds have been blocked since 22 December. That is a fact about
   a platform, not a defect in the feed, and tools/release/blocked-platforms.json is where the fleet already
   declares it, with a reason, a since date and an owner. A row whose platform is declared there is printed
   with that declaration and does not fail this check; the declaration goes stale on its own terms when the
   platform publishes again, so this cannot become a permanent exemption. */
let blockedDecl = [];
try {
  const bp = JSON.parse(readFileSync(join(here, "blocked-platforms.json"), "utf8"));
  blockedDecl = (bp.blocked || []).filter((b) => b && b.platform && b.reason && b.since);
} catch (e) {
  blockedDecl = [];
}
/* A DECLARED PLATFORM COVERS ITS OWN VARIANTS. mac is one build wall and the feed carries mac and mac-intel
   as separate rows, so matching the row name exactly would have covered ferry/mac and left ferry/mac-intel
   red - the same fact failing twice under two names. A row matches a declared platform when its os is that
   platform or begins with it and a dash. */
const blockedOf = (pair) => {
  const os = pair.slice(pair.indexOf("/") + 1);
  return blockedDecl.find((b) => os === b.platform || os.startsWith(b.platform + "-"));
};
const missing = gone.filter((p) => !blockedOf(p));
const goneBlocked = gone.filter((p) => blockedOf(p));
for (const p of goneBlocked) {
  const b = blockedOf(p);
  console.log(`${p}: gone from the feed, and ${b.platform} is declared blocked since ${b.since} - ${b.reason}`);
}
if (goneBlocked.length) {
  console.log(`   ${goneBlocked.length} row(s) gone with a declared reason; they are not counted as a shrink. The declaration in tools/release/blocked-platforms.json goes stale when ${[...new Set(goneBlocked.map((p) => blockedOf(p).platform))].join(", ")} publishes again.`);
}
const added = [...have].filter((p) => !required.includes(p)).sort();
console.log(`required rows: ${required.length}, the feed carries ${have.size}, of which ${added.length} are not in the snapshot`);
if (added.length) {
  /* THE SNAPSHOT MUST BE CURRENT, NOT MERELY NON-SHRINKING. A row the feed carries and the file has never
     heard of used to be printed as "free, and checked", which is true of the watch and false of the claim:
     "every product is on Windows, Android and Linux" was being measured against a set written on
     2026-12-13 while 17 of the feed's 90 rows had arrived since. So an unrecorded pair is a red that names
     itself, and the fix is one commit adding it - the watch still checks the row either way. */
  console.error(`STALE: ${added.length} row(s) the feed carries are not in the snapshot taken ${req.taken_at}: ${added.join(", ")}`);
  console.error(`   Add them to tools/release/dl-required-rows.json in a commit. The watch already checks them; what this refuses is a coverage claim measured against a list nobody has refreshed.`);
}

/* THE PROMISE, READ FROM BOTH SOURCES THAT KNOW IT. The router's table says whether a web row is expected;
   the feed's own products[<product>].unavailable.web says whether its absence is a decision or a gap. They are
   different facts and neither may silence the other: a table entry of null with a feed kind of
   "product_decision" is a product with no browser build by choice, and no row is expected; a table entry of
   null whose feed kind is "missing_build" is the feed saying the build has not been cut yet, which is a gap
   and stays red; a table entry that declares a web family with no row is a gap whatever the feed says.
   Measured 2026-12-17: cortex-full's declaration reads "this is a missing build rather than a product
   decision" and stash's reads "No build is published for this platform" - both passed under a rule that read
   the table alone, which is one source silencing the other. */
let failed = false;
/* Declared out here, not inside the branch: the verdict code below is computed from this list, and a
   name that only exists inside one branch is how the run above crashed instead of answering. */
const gaps = [];
if (req.web_everywhere) {
  const products = Object.keys(feed.products || {});
  const decided = [];
  for (const p of products) {
    const v = webRowVerdict({
      hasRow: have.has(`${p}/web`),
      tableFams: webFamilies[p],
      cell: ((feed.products[p] || {}).unavailable || {}).web || null,
    });
    if (v.state === 'declared') decided.push(`${p} (${v.line})`);
    else if (v.state === 'gap') gaps.push(`${p}: ${v.line}`);
  }
  console.log(`web rows: ${products.length - decided.length - gaps.length} of ${products.length} product(s) carry a web row; ${decided.length} declare no web build by decision, in the router's table and in the feed's own words:`);
  for (const d of decided) console.log(`   ${d}`);
  if (gaps.length) {
    failed = true;
    console.error(`FAIL: ${gaps.length} product(s) have no web row and no product decision either, and every product is meant to install from the browser:`);
    for (const g of gaps) console.error(`   ${g}`);
    console.error("   A missing build is not an exemption: the feed's own kind says whether the absence was decided or is a gap, and a name list is not an answer.");
  }
} else {
  console.log("the every-product-has-a-web-row rule is switched off in the required-row list");
}

if (added.length) {
  failed = true;
}
if (missing.length) {
  failed = true;
  console.error(`FAIL: ${missing.length} row(s) the feed carried on ${req.taken_at} are gone: ${missing.join(", ")}`);
  console.error("   A row disappearing is a red, not a smaller green: the watch would otherwise stop checking it and still pass.");
}
if (failed) {
  const code = verdictCode(missing.length, gaps.length, added.length);
  console.error(`RESULT: ${code === 1 ? 'a required row is gone, so this run covered fewer rows than the snapshot carried'
    : code === 2 ? 'the every-product-has-a-web-row rule broke; every row this run was meant to check is present'
    : 'the snapshot is stale: the feed carries rows it has never heard of, so a completeness claim would be measured against an old list'}`);
  process.exit(code);
}
console.log(`OK: every one of the ${required.length} rows in the snapshot is still in the feed`);
