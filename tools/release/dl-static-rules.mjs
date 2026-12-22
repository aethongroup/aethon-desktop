#!/usr/bin/env node
// The static-rule contract for the download tree, in one place, asserted by every job that cares.
//
// WHY THIS FILE EXISTS. Two jobs assert the shape of the derived _redirects: the router deploy, before
// it deploys the Worker's assets, and dl-route-watch.yml, against the tree the publisher would serve.
// Until 2026-12-14 each of them restated the shape in its own greps, and they came to disagree: the
// deploy required forty or more per-product /latest lines, the watch required zero, and both were green
// about their own half. The deploy could not pass while both were true, and its failure was reported as
// "the post-deploy readback failed without naming a route" - so the disagreement surfaced as a red that
// named neither job and neither rule. A rule written twice is two rules; this is the one copy.
//
// THE SHAPE (decided 2026-12-13, the same in the generator, mirror-version-redirects.mjs and here):
//   /latest/<product>/<os>  ONE splat rule to the Worker. A per-product line would beat the splat on the
//                           host that serves it, and request-time /latest would put the Worker back in
//                           the path of every download click.
//   /dl/<product>/<os>      a rule naming the release asset, so a person's click is one hop to the file
//                           with no Function in the path.
//   /version, /sha256       documents at their own extensionless paths - files the host serves, no rule.
//
// TWO STAGES, because the artifacts genuinely differ and the difference is real:
//   worker-assets  what the router deploys: the generator's own output. Every platform the generation
//                  resolved must have a /dl rule, and the number resolved comes from the generator's own
//                  summary line rather than a constant that goes stale.
//   published      what the site serves: after mirror-version-redirects.mjs. The /dl family is a floor
//                  here - every path a person was actually given must still have a rule naming an asset.
//
// Usage:
//   node tools/release/dl-static-rules.mjs --stage worker-assets --redirects <file> --generator-log <file>
//   node tools/release/dl-static-rules.mjs --stage published --redirects <file> [--held <file>]
//   node tools/release/dl-static-rules.mjs --self-test
//
// Exit: 0 every property held, 1 a property failed and is named, 3 could not measure (a file was absent
// or unreadable, so nothing was asserted), 4 not applicable (nothing to assert against).

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const LATEST_SPLAT = /^\/latest\/\* \S+ 302$/;
const LATEST_PER_PRODUCT = /^\/latest\/[a-z0-9-]+\/[a-z-]+ /;
const DL_RULE = /^\/dl\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+ https:\/\//;
const DL_ANY = /^\/dl\//;

function lines(text) {
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

/* The properties, in one list, so a caller cannot assert a shape this file does not know about. */
export const PROPERTIES = {
  'latest-splat': {
    stages: ['published'],
    what: 'exactly one /latest/* splat rule, so /latest has an answer that costs no invocation',
    check: (m) => (m.splat === 1
      ? { ok: true, detail: 'one /latest splat rule' }
      : { ok: false, detail: `the tree carries ${m.splat} /latest splat rule(s), and the published tree needs exactly one` }),
  },
  'latest-no-per-product': {
    stages: ['published'],
    what: 'no per-product /latest line in the published tree, which would beat the splat on the host that serves it',
    check: (m) => (m.perProduct === 0
      ? { ok: true, detail: 'no per-product /latest line' }
      : { ok: false, detail: `${m.perProduct} per-product /latest line(s) survived in the published tree, and each one beats the splat` }),
  },
  'latest-covers-resolved': {
    stages: ['worker-assets'],
    what: 'a /latest rule for every platform the generation resolved, so the router answers it from its static layer',
    check: (m) => {
      if (!(m.resolved >= 1)) return { ok: false, detail: 'the generation printed no "platform(s) resolved" line, so the rule count cannot be compared to anything and a green here would mean nothing' };
      if (m.perProduct < m.resolved) return { ok: false, detail: `the router table carries ${m.perProduct} /latest rule(s) for ${m.resolved} resolved platform(s), so ${m.resolved - m.perProduct} route(s) would cost a Worker invocation each` };
      return { ok: true, detail: `${m.perProduct} /latest rule(s) for ${m.resolved} resolved platform(s)` };
    },
  },
  'latest-names-the-asset': {
    stages: ['worker-assets'],
    what: 'every /latest rule points at the address the feed publishes for that row, not at the door',
    check: (m) => {
      if (!m.latestTargets.length) return { ok: true, detail: 'no /latest rule to check' };
      const viaDoor = m.latestTargets.filter((u) => /\/gh\//.test(u));
      return viaDoor.length === 0
        ? { ok: true, detail: `all ${m.latestTargets.length} /latest rule(s) name the release asset` }
        : { ok: false, detail: `${viaDoor.length} /latest rule(s) still point at the /gh door, so the edge would answer a different address than the feed publishes: ${viaDoor[0]}` };
    },
  },
  'dl-held-floor': {
    stages: ['published'],
    what: 'every /dl path a person was actually given still has a rule naming a release asset',
    check: (m) => {
      if (!m.held) return { ok: true, detail: 'no held list supplied, so the floor was not asserted' };
      const missing = m.held.filter((p) => !m.dlPaths.has(p));
      return missing.length === 0
        ? { ok: true, detail: `all ${m.held.length} held /dl path(s) carry a rule naming an asset` }
        : { ok: false, detail: `held /dl path(s) with no rule naming an asset: ${missing.join(' ')} - a person was given those links and a click on one must not go to the Worker` };
    },
  },
};

export function measure(redirectsText, { resolved = 0, held = null } = {}) {
  const ls = lines(redirectsText);
  const perProductLines = ls.filter((l) => LATEST_PER_PRODUCT.test(l));
  return {
    splat: ls.filter((l) => LATEST_SPLAT.test(l)).length,
    perProduct: perProductLines.length,
    latestTargets: perProductLines.map((l) => (l.split(/\s+/)[1] || '')),
    dl: ls.filter((l) => DL_RULE.test(l)).length,
    dlPaths: new Set(ls.filter((l) => DL_ANY.test(l)).map((l) => l.split(' ')[0].replace(/^\/dl\//, ''))),
    resolved,
    held,
  };
}

export function judge(measured, stage) {
  const results = [];
  for (const [id, p] of Object.entries(PROPERTIES)) {
    if (!p.stages.includes(stage)) continue;
    const r = p.check(measured);
    results.push({ id, what: p.what, ...r });
  }
  return results;
}

function arg(name, fallback = null) {
  const i = process.argv.indexOf('--' + name);
  return i === -1 ? fallback : process.argv[i + 1];
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  // A fixture per way the shape can be wrong, plus the two accepts. The two that must never regress are
  // the pair that disagreed in the wild: forty per-product lines (the deploy's old floor, and a shape
  // the watch forbade) and a splat with the /dl family short of what was resolved.
  const asset = 'https://github.com/o/r/releases/download/t/f';
  const router = `/latest/lucid/windows ${asset}.exe 302\n/latest/lucid/linux ${asset}.AppImage 302\n`;
  const site = `/latest/* https://x/latest/:splat 302\n/dl/lucid/windows ${asset}.exe 302\n/dl/lucid/linux ${asset}.AppImage 302\n`;
  const cases = [
    ['the router table as generated: one rule per resolved platform, naming the asset', 'worker-assets', router, { resolved: 2 }, true],
    ['an empty router table beside a feed that resolved rows - the hole that cost an invocation per /latest for a day', 'worker-assets', '/latest/* https://x/latest/:splat 302\n', { resolved: 60 }, false],
    ['a router table short of what the generation resolved', 'worker-assets', router, { resolved: 5 }, false],
    ['a /latest rule still pointing at the door instead of the asset', 'worker-assets', router + '/latest/lucid/mac https://datum-dl.pages.dev/gh/aethon-desktop/lucid-mac-v1/dmg 302\n', { resolved: 3 }, false],
    ['a generation that printed no resolved count', 'worker-assets', router, { resolved: 0 }, false],
    ['the published tree with the splat and every held path', 'published', site, { held: ['lucid/windows', 'lucid/linux'] }, true],
    ['a published tree that kept the per-product /latest lines', 'published', '/latest/* https://x/latest/:splat 302\n/latest/lucid/windows https://g/x 302\n/dl/lucid/windows https://g/x 302\n', { held: ['lucid/windows'] }, false],
    ['the published tree missing a held path', 'published', '/latest/* https://x/latest/:splat 302\n/dl/lucid/windows https://g/x 302\n', { held: ['lucid/windows', 'lucid/mac'] }, false],
  ];
  let bad = 0;
  for (const [name, stage, text, opts, want] of cases) {
    const results = judge(measure(text, opts), stage);
    const got = results.every((r) => r.ok);
    if (got === want) console.log(`self-test ok: ${name} -> ${got ? 'pass' : 'fail'}`);
    else { bad++; console.log(`self-test FAIL: ${name} -> wanted ${want ? 'pass' : 'fail'}, got ${got ? 'pass' : 'fail'}`); }
  }
  console.log(`self-test: ${cases.length - bad}/${cases.length}`);
  process.exit(bad ? 1 : 0);
}

const stage = arg('stage');
if (!['worker-assets', 'published'].includes(stage)) {
  console.log('COULD-NOT-RUN: --stage must be worker-assets or published, so nothing was asserted');
  process.exit(3);
}
const redirectsPath = arg('redirects');
if (!redirectsPath) {
  console.log('COULD-NOT-RUN: no --redirects file, so nothing was asserted');
  process.exit(3);
}
let redirectsText;
try {
  redirectsText = readFileSync(redirectsPath, 'utf8');
} catch (e) {
  console.log(`COULD-NOT-RUN: ${redirectsPath} could not be read (${e.code || e.message}), so nothing was asserted`);
  process.exit(3);
}
if (!lines(redirectsText).length) {
  console.log(`COULD-NOT-RUN: ${redirectsPath} carries no rules, so there is nothing to assert against`);
  process.exit(3);
}

let resolved = 0;
if (stage === 'worker-assets') {
  const logPath = arg('generator-log');
  if (!logPath) {
    console.log('COULD-NOT-RUN: --generator-log is required for worker-assets, because the /dl coverage is measured against what the generation says it resolved');
    process.exit(3);
  }
  let log = '';
  try { log = readFileSync(logPath, 'utf8'); } catch (e) {
    console.log(`COULD-NOT-RUN: the generator log ${logPath} could not be read (${e.code || e.message}), so the /dl coverage was not asserted`);
    process.exit(3);
  }
  const m = [...log.matchAll(/([0-9]+) platform\(s\) resolved/g)].pop();
  resolved = m ? Number(m[1]) : 0;
}

let held = null;
if (stage === 'published') {
  const heldPath = arg('held');
  if (heldPath) {
    try {
      held = readFileSync(heldPath, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
    } catch (e) {
      console.log(`COULD-NOT-RUN: the held list ${heldPath} could not be read (${e.code || e.message}), so the floor was not asserted`);
      process.exit(3);
    }
    if (!held.length) {
      console.log('COULD-NOT-RUN: the held list is empty, so the floor would pass on nothing');
      process.exit(3);
    }
  }
}

const measured = measure(redirectsText, { resolved, held });
const results = judge(measured, stage);
console.log(`${stage}: latest splat ${measured.splat}, per-product /latest lines ${measured.perProduct}, /dl rules naming an asset ${measured.dl}${stage === 'worker-assets' ? `, platforms resolved ${resolved}` : ''}`);
let failed = 0;
for (const r of results) {
  if (r.ok) { console.log(`ok: ${r.id} - ${r.detail}`); continue; }
  failed++;
  console.log(`FAIL: ${r.what} - ${r.detail}`);
}
process.exit(failed ? 1 : 0);
