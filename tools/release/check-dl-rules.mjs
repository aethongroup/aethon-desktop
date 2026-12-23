#!/usr/bin/env node
/* One deployed tree, two artifacts, one question: does every download the feed promises RESOLVE?
 *
 * WHAT THIS REPLACES, AND WHY
 * ---------------------------
 * This file first demanded an exact /dl/<product>/<platform> rule for every pair the feed named. That was the
 * right question while the table carried a rule per pair. It stopped being the right question on 2026-12-21,
 * when the table reached 106 entries and every entry past the 100th stopped being applied: the four newest
 * pairs answered 404 while the feed advertised them, and the file that carried their rules was never wrong.
 * Measured that night by publishing the exact uploaded file to a scratch project - entries 99 and 100 answered
 * 302, entries 101 through 104 did not, on a different project with the same file, while uniform tables of 106
 * rules applied in full. The boundary follows the table's shape, not the host.
 *
 * So the table is now about sixteen entries: the ORION ISO parts keep their own rules, everything else goes
 * through one /dl/* catch-all onto the Worker, which answers all 90 pairs (measured 2026-12-22 00:23, 90 of 90
 * answered 302 with the final URL recorded for each). A per-pair rule is no longer the promise; resolution is.
 *
 * The question this asks, per pair the feed names:
 *   - which rule in the table answers this path, by entry index, in file order;
 *   - whether that rule lands on the release asset the feed names, or on the Worker with the path preserved;
 *   - and if neither, what it lands on - because "the site's own page" and "the site's 404" are the two ways a
 *     download link fails while the file looks complete.
 *
 * WHAT IT DOES NOT DO: it does not follow the second hop. A pair resolved through the catch-all is answered by
 * the Worker, and whether the Worker answers that pair is the deploy's own readback against the live host, not
 * something a file comparison can see. This check says so per pair rather than implying it was proved here.
 *
 * USAGE
 *   node tools/release/check-dl-rules.mjs [--tree downloads] [--json] [--self-test]
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};
const TREE = argOf('--tree', 'downloads');
const AS_JSON = argv.includes('--json');
const SELF_TEST = argv.includes('--self-test');

const WORKER_HOSTS = ['aethon-dl.aethongroup.workers.dev'];

/* A pair is named by the feed when its row carries a tag: that is the field that says "a build exists and it
 * is this release". A row with no tag is a card with no download, and correctly needs no rule. */
export function pairsNamedByFeed(feed) {
  const out = [];
  const products = feed && feed.products;
  if (!products || typeof products !== 'object') return out;
  for (const [product, body] of Object.entries(products)) {
    const platforms = (body && body.platforms) || {};
    for (const [os, row] of Object.entries(platforms)) {
      /* The row's own retirement fields travel with it. A retired row carries its own tag (for /version) and
         its successor's asset (for the download), and a check that dropped the second pair of fields could not
         tell which of the two a rule named - it called a correct rule wrong on 2026-12-23 for exactly that. */
      if (row && typeof row === 'object' && row.tag) {
        out.push({ pair: `${product}/${os}`, tag: row.tag, file: row.file || '', url: row.url || '',
          retired_of: (body && body.retired_of) || row.retired_of || '', successor_tag: row.successor_tag || '' });
      };
    }
  }
  return out;
}

/* The table, in file order, with the entry index a person reads off the file. */
export function rulesInOrder(text) {
  const out = [];
  let entry = 0;
  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [src, dest] = line.split(/\s+/);
    entry += 1;
    out.push({ entry, src, dest: dest || '', line });
  }
  return out;
}

/* Does a rule's source answer this path? Exact, a trailing * (prefix), or a :placeholder segment. */
function matches(src, path) {
  if (src === path) return true;
  if (src.endsWith('*') && !src.includes(':')) return path.startsWith(src.slice(0, -1));
  if (src.includes(':')) {
    const re = new RegExp('^' + src.replace(/[.*+?^${}()|[\]\\]/g, (m) => (m === '*' ? '\\*' : '\\' + m))
      .replace(/\\\*/g, '[^/]*')
      .replace(/:[A-Za-z_]+/g, '[^/]+') + '$');
    if (re.test(path)) return true;
    // A placeholder rule with a trailing * covers the rest of the path, e.g. /gh/* against /gh/a/b/c.
    if (src.includes('*')) {
      const head = src.slice(0, src.indexOf('*')).replace(/:[A-Za-z_]+/g, '[^/]+');
      return new RegExp('^' + head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\[/g, '[').replace(/\\\]/g, ']') + '').test(path);
    }
  }
  return false;
}

/* One pair, resolved through the table in file order. */
export function resolvePair(table, row) {
  const path = `/dl/${row.pair}`;
  const hit = table.find((r) => matches(r.src, path));
  if (!hit) return { pair: row.pair, verdict: 'unresolved', why: 'no rule in the table answers this path, so the host serves its own 404 or its index page' };
  const dest = hit.dest;
  const isWorker = WORKER_HOSTS.some((h) => dest.includes(h));
  if (isWorker && (dest.includes(':splat') || dest.includes(':product'))) {
    return { pair: row.pair, verdict: 'catch-all', entry: hit.entry, rule: hit.src, dest, why: 'the catch-all hands this path to the Worker, which is where the pair is answered' };
  }
  // An explicit rule must name the release asset this row is about - and a retired row is about two things,
  // so the rule may name either one. Measured 2026-12-23: alhayat is retired in favour of alhayat-room, /dl
  // hands out the room's build on purpose, and the row keeps its own tag because /version must answer this
  // product's last own build. The check read only row.tag, called the rule wrong, and refused the page - so
  // it now reads the successor's tag from the row itself and says WHICH of the two it matched, because a
  // failure that says "the rule and the row disagree" without saying which row it read took three runs to
  // find. The row names its successor in retired_of and successor_tag; without those this is the old rule.
  /* A RETIRED DOOR POINTS AT THE SUCCESSOR'S DOOR, AND THAT IS THE WHOLE ROW. main's decision, 2026-12-23
     04:55: /dl/alhayat/android answers 302 to /dl/alhayat-room/android, which resolves like any other door,
     so a retired pair needs nothing from the successor except its name. This check asked for an asset and
     called the door wrong - "WRONG-TARGET ... names neither this row's asset nor its successor's" - which is
     the shape it was written for (a rule and a row disagreeing about a FILE) applied to a row that has no
     file at all. */
  const os = String(row.pair || '').split('/')[1] || '';
  const doorPath = row.retired_of ? `/dl/${row.retired_of}/${os}` : null;
  if (doorPath && dest === doorPath) {
    return { pair: row.pair, verdict: 'explicit', entry: hit.entry, rule: hit.src, dest,
      why: `a retired door: this row is retired_of ${row.retired_of} and its rule hands the click to /dl/${row.retired_of}/${os}, which resolves on its own` };
  }
  const namesOwnTag = row.tag && dest.includes(`/download/${row.tag}/`);
  const namesSuccessorTag = Boolean(row.retired_of && row.successor_tag) && dest.includes(`/download/${row.successor_tag}/`);
  const namesTag = namesOwnTag || namesSuccessorTag;
  const namesFile = !row.file || dest.endsWith(row.file) || dest.includes(`/${row.file}`);
  if (namesTag && namesFile) {
    return { pair: row.pair, verdict: 'explicit', entry: hit.entry, rule: hit.src, dest,
      why: namesOwnTag ? 'an explicit rule names this pair\'s release asset'
        : `an explicit rule names the successor's asset (${row.successor_tag}); this row is retired_of ${row.retired_of} and keeps ${row.tag} for /version` };
  }
  return {
    pair: row.pair, verdict: 'wrong-target', entry: hit.entry, rule: hit.src, dest,
    /* WHICH ROW IT READ, in the failure itself. "The rule and the row disagree" cost three runs on
       2026-12-23 because the sentence never said whether it had compared against the product's own tag or its
       successor's. Now it prints the row's own tag, its file, and - when the row is retired - the successor it
       should have named instead. */
    why: `the first rule that answers this path (${dest}) names neither this row's asset (tag ${row.tag || '-'}, file ${row.file || '-'})`
      + (row.retired_of ? ` nor its successor's (retired_of ${row.retired_of}, successor_tag ${row.successor_tag || 'not on the row'})` : '')
      + ' - so the feed and the rule disagree about what a person would download'
  };
}

export function compare(feed, redirectsText) {
  const rows = pairsNamedByFeed(feed);
  const table = rulesInOrder(redirectsText);
  const results = rows.map((r) => resolvePair(table, r));
  const failing = results.filter((r) => r.verdict === 'unresolved' || r.verdict === 'wrong-target');
  return { rows, table, results, failing };
}

function selfTest() {
  const cases = [];
  const ok = (name, cond, detail) => cases.push({ name, pass: Boolean(cond), detail });

  const feed = { products: {
    ferry: { platforms: {
      windows: { tag: 'ferry-v0.1.18', file: 'FERRY-0.1.18-x64.exe' },
      mac: { tag: 'ferry-v0.1.18', file: 'FERRY-0.1.18-arm64.dmg' }
    } },
    'orion-iso': { platforms: { x: { tag: 'orion-iso-v1', file: 'ORION.iso' } } }
  } };
  const catchAll = [
    '# mark',
    '/latest/* https://aethon-dl.aethongroup.workers.dev/latest/:splat 302',
    '/dl/orion-iso/x https://github.com/aethongroup/aethon-desktop/releases/download/orion-iso-v1/ORION.iso 302',
    '/dl/* https://aethon-dl.aethongroup.workers.dev/dl/:splat 302'
  ].join('\n');

  // 1. A pair served by the catch-all resolves - it is not missing just because no line names it.
  const c1 = compare(feed, catchAll);
  ok('a pair with no line of its own resolves through the catch-all', c1.failing.length === 0, JSON.stringify(c1.results.map((r) => r.verdict)));

  // 2. An explicit rule above the catch-all wins, and is reported by entry index.
  const iso = c1.results.find((r) => r.pair === 'orion-iso/x');
  ok('the ISO part keeps its own rule and is reported as explicit', iso && iso.verdict === 'explicit' && iso.entry === 2, iso ? `entry ${iso.entry} ${iso.verdict}` : 'missing');

  // 3. The shape that went live on 2026-12-21: the catch-all is the 106th entry, past the boundary, so the
  //    table's tail does not apply and the pairs it should answer fall through to the site. This check cannot
  //    see the boundary - it is a file comparison - but it must not call a table with NO catch-all resolved.
  const noCatchAll = ['# mark', '/dl/ferry/windows https://github.com/aethongroup/aethon-desktop/releases/download/ferry-v0.1.18/FERRY-0.1.18-x64.exe 302'].join('\n');
  const c3 = compare(feed, noCatchAll);
  ok('a table with no catch-all and no line for a pair reports it unresolved', c3.failing.some((r) => r.pair === 'ferry/mac'), c3.failing.map((r) => r.pair).join(','));

  // 4. A rule that lands on the site itself is a wrong target, not a pass.
  const selfTarget = ['# mark', '/dl/* / 301'].join('\n');
  const c4 = compare(feed, selfTarget);
  ok('a catch-all onto the site itself is a wrong target', c4.failing.length === 3, c4.results.map((r) => r.verdict).join(','));

  // 5. An explicit rule naming a different release is a wrong target.
  const wrongTag = ['# mark', '/dl/ferry/windows https://github.com/aethongroup/aethon-desktop/releases/download/ferry-v0.1.17/FERRY-0.1.18-x64.exe 302', '/dl/* https://aethon-dl.aethongroup.workers.dev/dl/:splat 302'].join('\n');
  const c5 = compare(feed, wrongTag);
  ok('an explicit rule naming another release is a wrong target', c5.failing.some((r) => r.pair === 'ferry/windows'), c5.results.map((r) => r.verdict).join(','));

  // 6. A feed with no pairs cannot read as agreement.
  const c6 = compare(null, '');
  ok('no feed -> no pairs, and the caller must treat it as could-not-run', c6.rows.length === 0, 'rows=' + c6.rows.length);

  let failed = 0;
  for (const c of cases) {
    if (!c.pass) failed += 1;
    console.log(`${c.pass ? 'ok  ' : 'FAIL'} ${c.name}${c.detail ? ' [' + c.detail + ']' : ''}`);
  }
  console.log(`self-test: ${cases.length - failed}/${cases.length} passed`);
  process.exit(failed ? 1 : 0);
}

if (SELF_TEST) selfTest();

const feedPath = join(TREE, 'versions.json');
const redirectsPath = join(TREE, '_redirects');
for (const p of [feedPath, redirectsPath]) {
  if (!existsSync(p)) {
    console.error(`COULD-NOT-RUN: ${p} is not in ${TREE}, so the two artifacts cannot be compared. Nothing was compared.`);
    process.exit(2);
  }
}
let feed;
try {
  feed = JSON.parse(readFileSync(feedPath, 'utf8'));
} catch (e) {
  console.error(`COULD-NOT-RUN: ${feedPath} did not parse as JSON (${e.message}). Nothing was compared.`);
  process.exit(2);
}
const rows = pairsNamedByFeed(feed);
if (!rows.length) {
  console.error(`COULD-NOT-RUN: ${feedPath} names no product/platform pair at all (no products, or no row with a tag), which is not the same as a tree that needs no rule. Nothing was compared.`);
  process.exit(2);
}
const result = compare(feed, readFileSync(redirectsPath, 'utf8'));

const counts = {};
for (const r of result.results) counts[r.verdict] = (counts[r.verdict] || 0) + 1;

if (AS_JSON) {
  console.log(JSON.stringify({
    tree: TREE,
    generated: feed.generated || null,
    pairs: result.rows.length,
    table_entries: result.table.length,
    results: result.results,
    failing: result.failing.map((r) => r.pair)
  }, null, 2));
} else {
  console.log(`feed names ${result.rows.length} product/platform pair(s); the table carries ${result.table.length} entr(y/ies)`);
  console.log(`  resolution: ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  for (const r of result.results.filter((x) => x.verdict === 'explicit')) {
    console.log(`  ${r.pair}: entry ${r.entry} names its release asset`);
  }
  for (const r of result.results.filter((x) => x.verdict === 'catch-all')) {
    console.log(`  ${r.pair}: entry ${r.entry} (${r.rule}) hands it to the Worker - the Worker's answer is the deploy's own readback, not proved here`);
  }
  for (const r of result.failing) {
    console.error(`  ${r.pair}: ${r.verdict.toUpperCase()} - entry ${r.entry || '-'} (${r.rule || 'no rule'}) -> ${r.dest || '-'}: ${r.why}`);
  }
}

if (result.failing.length) {
  console.error(`FAIL: ${result.failing.length} of ${result.rows.length} pair(s) named by ${feedPath} do not resolve to their release asset through ${redirectsPath}. `
    + `A person clicking one of those would get the site's own page or its 404. Nothing was uploaded.`);
  process.exit(1);
}
if (!AS_JSON) console.log(`OK: every pair the feed names resolves - ${counts.explicit || 0} by an explicit rule, ${counts['catch-all'] || 0} through the catch-all.`);
