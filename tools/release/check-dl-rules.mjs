#!/usr/bin/env node
/* One deployed tree, two artifacts, one question: does the tree promise a download it cannot answer?
 *
 * WHAT THIS EXISTS FOR
 * --------------------
 * derive-downloads.mjs writes versions.json (the feed: which product/platform pairs have a build) and
 * _redirects (the edge: one /dl/<product>/<platform> rule per pair). They are written from the same
 * resolution in the same process, so they agree when nothing goes wrong - and on 2026-12-21 they did
 * not. The generation that went live at 21:29:15Z named ferry/mac, ferry/mac-intel, ferry/android and
 * ferry/linux-deb in versions.json and carried no rule for any of the four in _redirects; all four
 * answered 404 on datum-dl.pages.dev while the feed said the build was there. The four assets were
 * uploaded to the ferry-v0.1.18 release in stages, so one generation ran between two of them: the feed
 * rows were written from a later read than the rules were. Nothing compared the two before upload, so
 * a tree that promised four downloads it could not serve was published and stayed published.
 *
 * This is the comparison. It runs before the upload and refuses the tree, so the failure is a red
 * deploy naming four paths rather than four 404s a person finds.
 *
 * WHAT IT DOES NOT DO: it does not write, repair or reorder either file. A tree whose two artifacts
 * disagree is not made consistent here - it is refused, and the next generation (a single read of the
 * release list) writes both from one answer.
 *
 * USAGE
 *   node tools/release/check-dl-rules.mjs [--tree downloads] [--json] [--self-test]
 *     --tree DIR   directory holding versions.json and _redirects (default: downloads)
 *     --json       machine-readable result on stdout
 *     --self-test  run the cases below and exit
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

/* A pair is named by the feed when its row carries a tag: that is the field that says "a build exists
 * and it is this release". A row with no tag is a card with no download (a product with no build for
 * that platform), and it correctly has no rule. */
export function pairsNamedByFeed(feed) {
  const out = [];
  const products = feed && feed.products;
  if (!products || typeof products !== 'object') return out;
  for (const [product, body] of Object.entries(products)) {
    const platforms = (body && body.platforms) || {};
    for (const [os, row] of Object.entries(platforms)) {
      if (row && typeof row === 'object' && row.tag) out.push(`${product}/${os}`);
    }
  }
  return out;
}

/* Exact two-segment /dl rules only. /dl/<product> (one segment) and /dl/* (the catch-all) are not a
 * rule for a pair: the catch-all is answered by the Worker, and the whole point of the per-pair rule is
 * that a click does not have to reach a Function. Counting the splat as coverage is how this check
 * would go green on a tree whose four paths 404. */
export function pairRulesInRedirects(text) {
  const out = new Set();
  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [src] = line.split(/\s+/);
    const m = /^\/dl\/([^/*]+)\/([^/*]+)$/.exec(src || '');
    if (m) out.add(`${m[1]}/${m[2]}`);
  }
  return out;
}

export function compare(feed, redirectsText) {
  const named = pairsNamedByFeed(feed);
  const rules = pairRulesInRedirects(redirectsText);
  const missing = named.filter((p) => !rules.has(p));
  const extra = [...rules].filter((p) => !named.includes(p));
  return { named, rules: [...rules], missing, extra };
}

function selfTest() {
  const cases = [];
  const ok = (name, cond, detail) => cases.push({ name, pass: Boolean(cond), detail });

  // 1. The shape that went live on 2026-12-21: the feed names six ferry pairs, the tree carries two.
  const ferryFeed = { products: { ferry: { platforms: {
    windows: { tag: 'ferry-v0.1.18' }, linux: { tag: 'ferry-v0.1.18' },
    'linux-deb': { tag: 'ferry-v0.1.18' }, mac: { tag: 'ferry-v0.1.18' },
    'mac-intel': { tag: 'ferry-v0.1.18' }, android: { tag: 'ferry-v0.1.18' }
  } } } };
  const twoRules = ['# hdr',
    '/dl/ferry/windows https://x/gh/a/b/t/FERRY-x64.exe 302',
    '/dl/ferry/linux https://x/gh/a/b/t/FERRY.AppImage 302',
    '/dl/* https://worker/dl/:splat 302'].join('\n');
  const c1 = compare(ferryFeed, twoRules);
  ok('feed names 6, tree answers 2 -> 4 missing', c1.missing.length === 4, c1.missing.join(','));
  ok('the catch-all does not cover a pair', c1.rules.length === 2, String(c1.rules.length));

  // 2. Agreement is green, and a single-segment /dl/<product> rule is not a pair rule either.
  const full = ['/dl/ferry/windows https://x/a 302', '/dl/ferry/linux https://x/b 302',
    '/dl/ferry/linux-deb https://x/c 302', '/dl/ferry/mac https://x/d 302',
    '/dl/ferry/mac-intel https://x/e 302', '/dl/ferry/android https://x/f 302',
    '/dl/ferry / 302', '/dl/* https://worker/dl/:splat 302'].join('\n');
  const c2 = compare(ferryFeed, full);
  ok('six rules, six pairs -> nothing missing', c2.missing.length === 0, c2.missing.join(','));

  // 3. A row with no tag is a card with no download and needs no rule.
  const cardOnly = { products: { forge: { platforms: { web: { state: 'web' }, windows: { tag: 'forge-desktop-v1.0.56' } } } } };
  const c3 = compare(cardOnly, '/dl/forge/windows https://x/a 302');
  ok('untagged row needs no rule', c3.missing.length === 0 && c3.named.length === 1, c3.named.join(','));

  // 4. A rule with no pair behind it is reported, not refused: a stale rule is a redirect to a
  //    release the feed no longer names, which is worth naming and is not this check's refusal.
  const c4 = compare({ products: {} }, '/dl/ghost/windows https://x/a 302');
  ok('orphan rule is extra, not missing', c4.extra.length === 1 && c4.missing.length === 0, c4.extra.join(','));

  // 5. A missing or unreadable feed is a COULD-NOT-RUN, never a pass: an empty products object would
  //    otherwise make every tree green.
  const c5 = compare(null, '');
  ok('no feed -> no pairs to demand, but the caller must treat it as could-not-run',
    c5.named.length === 0, 'named=' + c5.named.length);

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
    /* COULD-NOT-RUN, said in those words. A tree missing one of the two artifacts is not a tree this
     * check can compare, and it must not read as agreement. */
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
const named = pairsNamedByFeed(feed);
if (!named.length) {
  console.error(`COULD-NOT-RUN: ${feedPath} names no product/platform pair at all (no products, or no row with a tag), which is not the same as a tree that needs no rule. Nothing was compared.`);
  process.exit(2);
}
const result = compare(feed, readFileSync(redirectsPath, 'utf8'));

if (AS_JSON) {
  console.log(JSON.stringify({
    tree: TREE,
    generated: feed.generated || null,
    named_count: result.named.length,
    rule_count: result.rules.length,
    missing: result.missing,
    extra: result.extra
  }, null, 2));
} else {
  console.log(`feed names ${result.named.length} product/platform pair(s); _redirects carries ${result.rules.length} exact /dl/<product>/<platform> rule(s)`);
  if (result.extra.length) console.log(`  rule(s) with no pair behind them in this feed (reported, not refused): ${result.extra.join(', ')}`);
  if (result.missing.length) {
    console.error(`  ${result.missing.length} pair(s) the feed names and the tree cannot answer: ${result.missing.join(', ')}`);
  }
}

if (result.missing.length) {
  console.error(`FAIL: ${result.missing.length} of ${result.named.length} pair(s) named by ${feedPath} have no rule in ${redirectsPath}. `
    + `This tree would publish a download that answers 404. Nothing was uploaded.`);
  process.exit(1);
}
if (!AS_JSON) console.log(`OK: every pair the feed names has a rule. ${result.named.length} named, ${result.rules.length} rules.`);
