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
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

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
const rules = () => [
  `/latest/* ${worker}/latest/:splat 302`,
];
/* Only the per-product /latest lines are superseded by the splat. The generated /version and /sha256
   rules are what this host is supposed to answer, so they are kept. */
const COVERED = /^\/latest\//;

/* One decider per shape: whatever the generator wrote for these three paths is dropped, and the three
   rules go in front of everything else. /dl is left alone - the generator's lines there point straight
   at the release asset, which is the same place the Worker's /dl points. */
/* THE RULE BUDGET, measured on this project three times on 2026-12-13, on the live deployment and not a
   preview: on a 232-rule table the last applied rule was #99 of 232; on a 461-rule table, #99 of 461; and
   on the 113-rule table, the last plain rule applied was #96 (/dl/cortex/mac-x64, total entry 100) while
   #97 (/dl/redline/mac-arm64) was dropped. The cut is at the hundredth entry, so the safe count is what
   fits below it, not the 120 an earlier reading suggested. A _redirects over the boundary is not
   rejected - it is applied up to the hundredth entry and the rest dropped in silence, which is how
   /versions, /build and every legacy alias answered the HTML 404 while the deploy reported success. So
   the count is a gate here, in the one file that writes the table that actually ships: 96 leaves four
   entries of headroom under the last measurement. */
export const MAX_RULES = 96;

export function applyRedirects(current) {
  const lines = current.split('\n');
  const kept = lines.filter((l) => !COVERED.test(l) && !DROPPED.test(l) && l !== MARK);
  const stale = lines.filter((l) => COVERED.test(l) || DROPPED.test(l));
  const body = [MARK, ...rules(), ...kept].join('\n');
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
  ok(out[1].startsWith('/latest/* ') && out[1].endsWith(' 302'), '/latest is a splat to the Worker, not a line per product');
  ok(!out.some((l) => /^\/latest\/[a-z]/.test(l)), 'no per-product /latest line survives');
  ok(out.some((l) => l.startsWith('/version/lucid/windows /version/lucid/windows.json 200')), 'the generated /version rule survives: the feed knows the answer, so no Function is in an update check');
  ok(out.some((l) => l.startsWith('/sha256/lucid/windows /sha256/lucid/windows.txt 200')), 'the generated /sha256 rule survives');
  ok(!out.some((l) => /^\/version\/\* /.test(l)), 'no /version splat to the Worker is written');
  ok(out.some((l) => l.startsWith('/dl/lucid/windows https://github.com/')), 'a /dl rule naming the release asset survives: with no _worker.js it is the only thing that answers the download');
  const doorFixture = fixture + '\n/dl/eon/windows https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/eon-desktop-v1.0.0/EON.exe 302';
  const doorOut = applyRedirects(doorFixture).body.split('\n');
  ok(!doorOut.some((l) => l.includes('/gh/')), 'a /dl rule naming our own door is dropped: it would send a person through the router');
  ok(out.some((l) => l.startsWith('/lucid/windows /latest/lucid/windows 301')), 'a legacy 301 shape is not mistaken for a /latest rule');
  ok(stale.length === 2, 'every dropped or replaced line is counted (' + stale.length + ') - the two per-product /latest lines, and the /version, /sha256 and asset /dl rules are not among them');
  const again = applyRedirects(body).body;
  ok(again === body, 'running twice changes nothing');
  ok((again.match(new RegExp(MARK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length === 1, 'the mark appears once');
  /* The budget refusal, fired rather than described. The measured boundary is about a hundred entries
     (three measurements, in the comment on MAX_RULES), so a table at the limit passes and one over it is
     refused with the sentence that says what the boundary costs. */
  ok(overBudget(MAX_RULES) === MAX_RULES, 'a table exactly at the budget passes the rule count');
  let budgetRefusal = '';
  try { overBudget(MAX_RULES + 1); } catch (e) { budgetRefusal = e.message; }
  ok(budgetRefusal.includes('this table would carry'), 'a table over the budget is refused, and the refusal names the count it judged');
  ok(budgetRefusal.includes('applies at most'), 'the refusal states the limit it compared against, so the reader knows which number moved');
  console.log(`\nself-test: ${n} checks passed`);
}

if (process.argv.includes('--self-test')) { selfTest(); process.exit(0); }

const file = path.join(dir, '_redirects');
if (!existsSync(file)) {
  console.error(`FAIL: ${file} does not exist, so there is nothing to put the mirror rules in front of. The generator must run first.`);
  process.exit(1);
}

/* The rule, in one place so the self-test can fire it: a table over the budget is refused, because
   everything past the hundredth entry is dropped in silence rather than reported. Returns the count it
   judged and throws on refusal, so a case can assert the refusal without exiting the process. */
export function overBudget(ruleCount) {
  if (ruleCount > MAX_RULES) {
    throw new Error(`this table would carry ${ruleCount} rules and this host applies at most ${MAX_RULES}. Everything past the boundary is dropped in silence, which is how /versions, /build and every legacy alias answered the HTML 404 on 2026-12-13 while the deploy reported success. Cut a family - tools/release/legacy-aliases.txt holds the ones already cut - or move the route somewhere a rule is not needed.`);
  }
  return ruleCount;
}

const { body, stale } = applyRedirects(readFileSync(file, 'utf8'));
const ruleCount = body.split('\n').filter((l) => l.trim() && !l.startsWith('#')).length;
try {
  overBudget(ruleCount);
} catch (e) {
  console.error('FAIL: ' + e.message);
  process.exit(1);
}
console.log(`redirect rules: ${ruleCount} of a ${MAX_RULES}-rule budget`);
writeFileSync(file, body);

/* Read back what was written. A rule that silently failed to land is the failure this whole file
   exists to prevent, so the check is on the bytes on disk, not on the array we just built. */
const written = readFileSync(file, 'utf8').split('\n');
const missing = rules().filter((r) => written[1 + rules().indexOf(r)] !== r);
if (written[0] !== MARK || missing.length) {
  console.error('FAIL: the mirror rules did not land at the top of ' + file + (missing.length ? ': missing ' + missing.join(', ') : ''));
  process.exit(1);
}

console.log(`mirror rules written to ${file}:`);
for (const r of rules()) console.log('  ' + r);
if (stale.length) console.log(`  replaced or dropped ${stale.length} generated rule(s) for /version, /sha256, /latest and /dl`);
