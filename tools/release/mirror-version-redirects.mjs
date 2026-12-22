#!/usr/bin/env node
/* Make datum-dl.pages.dev a mirror instead of a second opinion.
 *
 * Why this exists: the Pages project published its own /version/<product>/<os>, /sha256/... and
 * /latest/... files from the generated tree, so the static copy could disagree with the Worker - and
 * on 2026-12-11 it did: datum-dl answered eon 1.12.17 with a /gh proxy link while the app's own
 * update host answered 1.12.19 with the release asset. A person reading the site's copy was told an
 * older version was current, and the router's own deploy proof read the mirror and failed for it.
 *
 * The generator (tools/release/derive-downloads.mjs) still emits those files, and that file belongs
 * to another lane. This runs after generation and before the deploy: it puts three rules at the top
 * of the generated _redirects so the host answers those paths with a redirect to the Worker, which is
 * the only thing that knows what is current.
 *
 * /dl is not a redirect at all any more. A person asked for a download link on our own name and the
 * 302 put github.com in his address bar and his download manager, so mirror/_worker.js streams the
 * asset instead and this script drops the generated /dl rules so nothing in front of that worker can
 * turn the link back into a hop. The splats below are for machines: /version, /sha256 and /latest.
 *
 * /latest is a splat, not a line per product. The generated set wrote a line only for the products it
 * happened to enumerate, and on 2026-12-11 the deployed mirror answered 404 for all of nur, orion,
 * sentrix and stash, and for mac-arm64 and mac-x64 on every product - while the Worker answered 302
 * for every one of the 94 paths. A missing line is indistinguishable from a broken product to
 * whoever clicks the link, so the mirror now defers the whole shape to the Worker and keeps no
 * per-product opinion about it.
 *
 * A client that does not follow redirects now gets a 302 where it used to get JSON. That was checked
 * against shipped installers, not the source tree: LUCID 1.10.15 (net.fetch, fetch default follows),
 * PRISM 1.0.122 and FORGE 1.0.31 (the 30x branch in the packaged main.js), FORGE android 1.0.31
 * (setInstanceFollowRedirects in the shipped dex). NUR and ORION android poll the Worker directly,
 * and every shell app gets its updateBase from assemble.mjs, which writes the Worker.
 *
 * Usage: node tools/release/mirror-version-redirects.mjs --dir downloads [--worker URL] [--self-test]
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const dir = arg('dir', 'downloads');
const worker = (arg('worker', 'https://aethon-dl.aethongroup.workers.dev')).replace(/\/+$/, '');

/* Pages answers the first matching rule, so these go first. The splat keeps the path, which is what
   a mirror does: /version/eon/windows answers the Worker's /version/eon/windows. 302 and not 301,
   because a permanent redirect in a client's cache would outlive the day the Worker moves. */
const MARK = '# the mirror answers /latest from the Worker; /version and /sha256 are generated from the feed';
/* /dl used to have no rule on purpose: mirror/_worker.js answered it and streamed the file, so a rule
   in front of that worker would have put the release host back in the address bar. The tree no longer
   ships a _worker.js - a Pages Function is an invocation per request and the allowance is what ran out
   - so the same rule now means every /dl/<product>/<os> answers the site's HTML 404. What is dropped
   is only a /dl rule that names our own door: that one hands a person to the router and then to a
   throttle. A /dl rule naming the release asset is the download and it stays. */
const DROPPED = /^\/dl\/\S+\s+https?:\/\/[^ ]*(?:workers\.dev|pages\.dev)\/gh\//;
/* /version and /sha256 are NOT splatted to the Worker any more. Both are a fact the feed already knows
   at generation time - the tag and the digest - so the generator writes one rule per product and
   platform onto its own document, and an app checking for an update reads that. Deferring them to the
   Worker put a Function in the path of every update check, which is why five Android updaters died
   whenever the account's allowance was spent, with the answer sitting in the feed all along.
   /latest stays a splat on the account owner's decision of 2026-12-13: a request-time /latest would
   put the Worker back in the path of every download click, and a one-generation lag that a gate
   catches beats an outage a gate cannot see. */
/* /latest is answered HERE, per product and platform, from the rule the generator already writes onto
   the release asset. Until 2026-12-14 this file dropped those lines and put one splat in front of them,
   which sent every /latest click to the Worker: measured on run 49190258130, /latest/eon/windows
   answered 302 to https://aethon-dl.aethongroup.workers.dev/latest/eon/windows, so a download from a
   datum link still died whenever the account's daily allowance was spent. The splat stays, last, as the
   fallback for a path nobody holds - it is no longer the answer for a path the feed knows.
   Order matters and the vendor says so: the first matching rule wins, so per-product lines come first. */
/* Every desktop app's update bridge asks /version/<product>/win, the short spelling, and this table only
   ever answered the long one. Measured 2026-12-19 on the deployed host: /version/redline/windows answered
   0.8.52 and /version/redline/win answered 404, for all nine products, while the Worker answered both
   spellings with the same version. A shipped app cannot be edited, so the alias belongs here - in the file
   that writes the deployed table, which is the one thing a request actually reads. The generator writes a
   rule for the long spelling and nothing for the short one; a second producer is how the alias got lost the
   first time, so it is written here and nowhere else. One line per product that has a windows route, taken
   from the table itself rather than a list kept by hand. */
const WIN_ALIAS = /^\/version\/(?:[a-z0-9-]+|:p)\/win\s/;  // the splat this file writes counts as an alias line too, so a second run replaces it instead of stacking another
/* THE PRODUCT LIST COMES FROM THE TREE, NOT FROM THE TABLE. It used to be read from
   `^/version/<product>/windows <target>` lines, and the generated table carries no such line at all:
   /version/<product>/windows is a FILE in the tree, which is why the long spelling answers 200 on the host.
   Measured 2026-12-19 on the edge-tree artifact of run 50509743866 - 103 entries, zero /version/<p>/windows
   lines, zero /version/<p>/win lines - so the alias list came back empty for every product and the rules were
   written for nobody, while this file's own read-back passed because it compared the table against the same
   empty list. A table line is still honoured when one exists, so a generation that writes them keeps working. */
const productsWithWindows = (current, treeDir = null) => {
  const fromTree = [];
  if (treeDir) {
    try {
      for (const p of readdirSync(path.join(treeDir, 'version'))) {
        try { if (statSync(path.join(treeDir, 'version', p, 'windows')).isFile()) fromTree.push(p); } catch { /* this product has no windows document */ }
      }
    } catch { /* no version directory: the table's own lines are the only source */ }
  }
  return [...new Set([
    ...fromTree,
    ...[...String(current).matchAll(/^\/version\/([a-z0-9-]+)\/windows\s/gm)].map((m) => m[1]),
  ])].sort();
};
const rules = (current = '', treeDir = null) => [
  // Same host, onto /dl, which is itself a static rule onto the release asset: one entry instead of 74,
  // and no Worker in the path of a download click.
  `/latest/* /dl/:splat 302`,
  /* ONE RULE, NOT ONE PER PRODUCT. Written per product it was 18 entries at the front of a table that the host
     applies only as far as its cut - measured 2026-12-19: with the 18 lines in, downloads-page run 50516824992
     went red on "16 alias shape(s) do not answer on https://datum-dl.pages.dev", /dl/<product>/mac, /linux and
     /android 404ing for ferry and orion among others, because 18 new entries pushed the tail of the table past the
     boundary. A splat answers every product now and the long spelling it points at is still the document that
     exists, so a product with no windows row costs nothing and nothing has to be enumerated. */
  `/version/:p/win /version/:p/windows 302`,
];
/* Nothing the generator writes is superseded any more: /version, /sha256 and /latest are all facts the feed
   knows at generation time, and each one is written onto the release asset or onto our own document. The
   splat is a fallback, not a replacement, so it is appended after the kept rules instead of in front of
   them - and the only line this pattern matches is that splat itself, so running twice replaces it rather
   than stacking a second copy. */
const COVERED = /^\/latest\/\*/;

/* /latest answers on our own host: each generated per-product line is rewritten to point at that product's
   /dl path, which is itself a static rule onto the release asset. Two hops, and the first one never leaves
   datum-dl - which is what the deploy readback asserts, and what keeps the Worker out of a person's
   download when the allowance is spent. A /latest line that named github.com directly would satisfy the
   "no Worker" half and fail the "stays on our host" half. */
const latestToDl = (line) => {
  const m = /^\/latest\/(\S+)\s+\S+\s+302$/.exec(line);
  return m ? `/latest/${m[1]} /dl/${m[1]} 302` : line;
};

/* One decider per shape: whatever the generator wrote for these three paths is dropped, and the three
   rules go in front of everything else. /dl is left alone - the generator's lines there point straight
   at the release asset, which is the same place the Worker's /dl points. */
/* THE RULE BUDGET, and what the host actually does.
   The vendor's documented limits are 2,000 static redirects (301/302/303/307/308) and 100 dynamic ones
   (the 200 proxies), static counted before dynamic. Those are the numbers this file enforces.

   This file used to carry a different story - "the host applies about the first hundred entries and drops
   the rest" - with three measurements behind it, and a 96-entry gate built on them. That story was wrong,
   and it was wrong in the expensive direction: it named the host for an outage the host had not caused.
   Measured 2026-12-16 on a scratch Pages project (datum-rules-probe2, since deleted):
     - 160 plain static rules, all applied.
     - a 130-entry table, last rule applied.
   So there is no hundred-rule static cut. What was measured the same evening on the real table from run
   49885756355 (107 rules, /latest last): every one of the first 106 rules applied, and the 107th - the
   /latest splat - did not. The same rule moved to the first position after the mark applied. A trailing
   comment line did not change it. The mechanism behind that is not known; a synthetic 130-rule table
   applied its last rule, so "the last rule is always dropped" is false and is not claimed here.

   What that leaves is a position rule, not a count rule: /latest goes first after the mark, and the
   readback below refuses any table where it is not. That requirement is justified by the measurement
   above and by nothing else. */
export const MAX_RULES = 100;
export const MAX_STATIC_RULES = 2000;

export function applyRedirects(current, treeDir = null) {
  const lines = current.split('\n');
  /* Blank lines are dropped rather than carried: with the splat appended last, a carried empty line lands
     between the generated rules and the splat, and the second run stops being the first run. */
  /* A per-product /latest line is dropped rather than kept: the splat answers every one of them onto
     /dl, and a per-product line would beat the splat on the host that serves it. */
  const PER_PRODUCT_LATEST = /^\/latest\/(?!\*)\S+\s/;
  /* The short-spelling alias is regenerated from the table on every run, so an alias line is dropped here
     rather than kept: keeping it would stack a second copy each time this script runs, and a duplicate
     source line can never fire. */
  const kept = lines.filter((l) => l.trim() !== '' && !COVERED.test(l) && !DROPPED.test(l) && !PER_PRODUCT_LATEST.test(l) && !WIN_ALIAS.test(l) && l !== MARK);
  const stale = lines.filter((l) => COVERED.test(l) || DROPPED.test(l) || PER_PRODUCT_LATEST.test(l));
  /* The /latest splat goes FIRST, not last. The host applies this table up to about the hundredth entry and
     drops the rest in silence - measured three times on 2026-12-13 and again on 2026-12-16, when the table
     reached 107 entries with datum-tv and the splat, as the last line, was dropped: every /latest/<product>/<os>
     answered 404 on datum-dl.pages.dev for all 84 rows while /dl on the same host answered 302, because /dl is
     written earlier in the table. A rule that must always answer cannot sit where a growing table pushes it past
     the cut, and nothing per-product is left to beat it: the per-product /latest lines are dropped below. */
  const body = [MARK, ...rules(current, treeDir), ...kept].join('\n');
  return { body: body.endsWith('\n') ? body : body + '\n', stale };
}

function selfTest() {
  let n = 0;
  /* A failed case stops the run. The message is the case's own words, so it is dynamic by nature - the
     fixture-coverage lint reads a refusal's static fragment and cannot credit a case for this line, which
     is why the budget rule is asserted through overBudget() instead: that refusal carries a fixed
     sentence a case can name. */
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
  const fixture = [
    '# Generated by tools/release/derive-downloads.mjs. Do not edit: the publish step writes this.',
    '/dl/lucid/windows https://github.com/aethongroup/aethon-desktop/releases/download/x/LUCID.Setup.exe 302',
    '/latest/lucid/windows https://github.com/aethongroup/aethon-desktop/releases/download/x/LUCID.Setup.exe 302',
    '/latest/lucid/mac-arm64 https://github.com/aethongroup/aethon-desktop/releases/download/x/LUCID.dmg 302',
    '/version/lucid/windows /version/lucid/windows.json 200',
    '/sha256/lucid/windows /sha256/lucid/windows.txt 200',
    '/lucid/windows /latest/lucid/windows 301',
  ].join('\n');
  const { body, stale } = applyRedirects(fixture);
  const out = body.split('\n');
  ok(out[0] === MARK, 'the mark is the first line');
  const lastIdx = out.findIndex((l) => l.startsWith('/latest/* '));
  ok(lastIdx === 1, 'the /latest rule is the first rule after the mark, so no table growth can push it past the host cut');
  const perProduct = out.map((l, i) => [l, i]).filter(([l]) => /^\/latest\/[a-z]/.test(l));
  ok(perProduct.length === 0, 'no per-product /latest line survives: one splat answers them all, and a per-product line would beat it');
  ok(out[lastIdx] === '/latest/* /dl/:splat 302', 'the one /latest rule is a splat onto /dl on our own host, so no download click reaches the Worker');
  ok(out.filter((l) => l.startsWith('/latest/')).length === 1, 'the /latest family is a single entry, which is what keeps the table inside the host\'s hundred');
  ok(out.some((l) => l.startsWith('/dl/lucid/windows https://github.com/')), 'the /dl rules the /latest lines point at name the release asset itself, so the second hop is a static rule and not the Worker');
  ok(out.some((l) => l.startsWith('/version/lucid/windows /version/lucid/windows.json 200')), 'the generated /version rule survives: the feed knows the answer, so no Function is in an update check');
  ok(out.some((l) => l.startsWith('/sha256/lucid/windows /sha256/lucid/windows.txt 200')), 'the generated /sha256 rule survives');
  ok(!out.some((l) => /^\/version\/\* /.test(l)), 'no /version splat to the Worker is written');
  ok(out.includes('/version/:p/win /version/:p/windows 302'), 'the short spelling /version/<p>/win is written here, in the file that the deployed table actually comes from');
  ok(out.filter((l) => l.includes('/win ')).length === 1, 'one alias line in the whole table, not one per product and not one per run');
  ok(out.filter((l) => l.includes('/win ')).every((l) => l === '/version/:p/win /version/:p/windows 302'), 'the only alias line is the splat, so no line can point at a product that has no windows document');
  ok(out.some((l) => l.startsWith('/dl/lucid/windows https://github.com/')), 'a /dl rule naming the release asset survives: with no _worker.js it is the only thing that answers the download');
  const doorFixture = fixture + '\n/dl/eon/windows https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/eon-desktop-v1.0.0/EON.exe 302';
  const doorOut = applyRedirects(doorFixture).body.split('\n');
  ok(!doorOut.some((l) => l.includes('/gh/')), 'a /dl rule naming our own door is dropped: it would send a person through the router');
  ok(out.some((l) => l.startsWith('/lucid/windows /latest/lucid/windows 301')), 'a legacy 301 shape is not mistaken for a /latest rule');
  ok(stale.length === 2, 'the two per-product /latest lines in the fixture are dropped and counted, so the drop is never silent (' + stale.length + ')');
  const doorStale = applyRedirects(doorFixture).stale;
  ok(doorStale.length === 3, 'every line this file removes is counted - the two per-product /latest lines and the /dl rule naming our own door - so a drop can never be silent (' + doorStale.length + ')');
  const again = applyRedirects(body).body;
  ok(again === body, 'running twice changes nothing');
  ok((again.match(new RegExp(MARK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length === 1, 'the mark appears once');
  /* The budget refusal, fired rather than described. The measured boundary is about a hundred entries
     (three measurements, in the comment on MAX_RULES), so a table at the limit passes and one over it is
     refused with the sentence that says what the boundary costs. */
  ok(overBudget(MAX_STATIC_RULES, MAX_RULES).dynamicCount === MAX_RULES, 'a table exactly at both budgets passes');
  let overDynamic = '';
  try { overBudget(0, MAX_RULES + 1); } catch (e) { overDynamic = e.message; }
  ok(overDynamic.includes('dynamic rule'), 'a table one dynamic rule over the budget is refused, and the refusal names the family it counted');
  let overStatic = '';
  try { overBudget(MAX_STATIC_RULES + 1, 0); } catch (e) { overStatic = e.message; }
  ok(overStatic.includes('static redirect'), 'a table one static redirect over the budget is refused, and the refusal names the family it counted');
  ok(overDynamic.includes('this table would carry'), 'a refusal names the count it judged');
  ok(overStatic.includes('applies at most'), 'a refusal states the limit it compared against, so the reader knows which number moved');
  /* THE ALIAS MUST COME FROM THE TREE. On 2026-12-19 the deployed table carried no /version/<p>/windows line at
     all - the long spelling is a file - so the list read from those lines was empty and every product lost its
     short spelling while this file's read-back passed against the same empty list. These two cases are that
     failure and its control: with the document in the tree the alias is written, and with no document it is not,
     so the rule can never point at something that does not exist. */
  const tree = mkdtempSync(path.join(tmpdir(), 'mirror-tree-'));
  mkdirSync(path.join(tree, 'version', 'lucid'), { recursive: true });
  writeFileSync(path.join(tree, 'version', 'lucid', 'windows'), '{}');
  const noWindowsLine = fixture.split('\n').filter((l) => !l.startsWith('/version/lucid/windows ')).join('\n');
  const fromTree = applyRedirects(noWindowsLine, tree).body.split('\n');
  ok(fromTree.includes('/version/:p/win /version/:p/windows 302'), 'the short spelling is answered for every product by one rule, whatever the tree carries');
  ok(fromTree.filter((l) => l.includes('/win ')).length === 1, 'one entry for the whole family, not one per product: a table that grows past the host cut loses its tail, and 18 entries at the front did exactly that on 2026-12-19');
  ok(applyRedirects(noWindowsLine).body.split('\n').filter((l) => l.includes('/win ')).length === 1, 'the rule is written whether or not a product list can be built, because a splat needs no list');
  console.log(`\nself-test: ${n} checks passed`);
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) { selfTest(); process.exit(0); }

const file = path.join(dir, '_redirects');
if (!existsSync(file)) {
  console.error(`FAIL: ${file} does not exist, so there is nothing to put the mirror rules in front of. The generator must run first.`);
  process.exit(1);
}

/* The two budgets, counted separately because the vendor counts them separately: 2,000 static redirects
   and 100 dynamic (proxy) rules. The rule, in one place so the self-test can fire it: a table over either
   budget is refused, because everything past the boundary is dropped in silence rather than reported.
   Returns the counts it judged and throws on refusal, so a case can assert the refusal without exiting. */
const STATIC_CODES = new Set(['301', '302', '303', '307', '308']);
export function overBudget(staticCount, dynamicCount) {
  if (dynamicCount > MAX_RULES) {
    throw new Error(`this table would carry ${dynamicCount} dynamic rule(s) and this host applies at most ${MAX_RULES}. Everything past the boundary is dropped in silence, which is how /versions, /build and every legacy alias answered the HTML 404 on 2026-12-13 while the deploy reported success. Cut a family - tools/release/legacy-aliases.txt holds the ones already cut - or move the route somewhere a rule is not needed.`);
  }
  if (staticCount > MAX_STATIC_RULES) {
    throw new Error(`this table would carry ${staticCount} static redirect(s) and this host applies at most ${MAX_STATIC_RULES}, so the surplus would be dropped in silence. Cut a family before adding one.`);
  }
  return { staticCount, dynamicCount };
}

const generated = readFileSync(file, 'utf8');
const { body, stale } = applyRedirects(generated, dir);
const allRules = body.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
const staticCount = allRules.filter((l) => STATIC_CODES.has((l.trim().split(/\s+/)[2] || '302'))).length;
const ruleCount = allRules.length - staticCount;
try {
  overBudget(staticCount, ruleCount);
} catch (e) {
  console.error('FAIL: ' + e.message);
  process.exit(1);
}
console.log(`redirect rules: ${ruleCount} of a ${MAX_RULES}-rule budget`);
writeFileSync(file, body);

/* Read back what was written. A rule that silently failed to land is the failure this whole file
   exists to prevent, so the check is on the bytes on disk, not on the array we just built. */
const written = readFileSync(file, 'utf8').split('\n').filter((l) => l.trim() !== '');
const splat = rules(generated, dir)[0];
const firstRule = written[1];
const missing = rules(generated, dir).filter((r) => !written.includes(r));
if (written[0] !== MARK || missing.length || firstRule !== splat) {
  console.error('FAIL: the mirror rules did not land as written in ' + file + (missing.length ? ': missing ' + missing.join(', ') : '') + (firstRule !== splat ? ': the /latest rule is not the first rule, so a table that grows past the host cut would drop it and every /latest path would answer 404' : ''));
  process.exit(1);
}
/* The table's size, stated on every run so a reader can see it grow, and the two budgets the vendor
   documents named beside it. No claim is made here about entries past some hundredth: the measurements
   above say there is no such boundary, and the position rule is what protects /latest. */
const entryCount = written.filter((l) => !l.startsWith('#')).length;
console.log(`table: ${entryCount} entry(s); budgets 2,000 static and ${MAX_RULES} dynamic; /latest is first after the mark`);

console.log(`mirror rules written to ${file}:`);
for (const r of rules('', dir)) console.log('  ' + r);
if (stale.length) console.log(`  replaced or dropped ${stale.length} generated rule(s) for /version, /sha256, /latest and /dl`);
