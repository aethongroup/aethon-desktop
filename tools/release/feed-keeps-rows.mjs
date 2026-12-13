#!/usr/bin/env node
// A generation that drops a platform row deletes that build from the download page.
//
// Why: at 00:12:41Z on 2026-12-13 a generation published a feed whose products.nur.platforms carried
// windows, linux, linux-deb, mac and mac-intel and no android - while nur-android-v1.0.7 was published, not a
// draft, and reachable. The page still showed it because the page it was rendered from predates that
// generation; the NEXT publish would have taken NUR's Android tile off the page. A stale link still gives
// someone a file. A missing row gives them nothing.
//
// What this compares, and what it does not. It reads the feed the site is serving now and the feed this run
// generated, and refuses a generated feed that carries fewer (product, platform) rows than the live one. It
// does not judge whether a row is CORRECT - that is latest-vs-version's job - and it does not need to know any
// product's tag shape, which is why it cannot go red on a product it has never seen.
//
// A row can legitimately disappear: a release can be withdrawn. That is why the refusal names every missing
// pair and says what it means, so the answer is "yes, that build was withdrawn" and a line in the caller, not
// a puzzle.
//
//   node tools/release/feed-keeps-rows.mjs --new downloads/versions.json --live https://datum-dl.pages.dev/versions.json
//   node tools/release/feed-keeps-rows.mjs --self-test
//
// exit: 0 every row the live feed carries is in the new one / 1 a row is missing, named / 3 either feed could
// not be read, so nothing was compared.

import { pathToFileURL } from 'node:url';

function say(s) { process.stdout.write(s + '\n'); }

async function readFeed(where) {
  if (/^https?:\/\//.test(where)) {
    const r = await fetch(where, { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) throw new Error(`${where} answered ${r.status}`);
    return r.json();
  }
  const { readFileSync } = await import('node:fs');
  return JSON.parse(readFileSync(where, 'utf8'));
}

export function rowsOf(feed) {
  const out = new Map();
  const products = (feed && feed.products) || {};
  for (const [name, row] of Object.entries(products)) {
    for (const [os, spec] of Object.entries((row && row.platforms) || {})) {
      if (!spec) continue;
      out.set(`${name}/${os}`, spec.tag || spec.version || '(no tag)');
    }
  }
  return out;
}

// A row that is withheld is not a row that vanished. products.<p>.unavailable.<os> is a row the generator
// wrote on purpose, with a code and a reason, saying it will not offer this build - the page keeps a cell
// there that explains itself. Counting only `platforms` made a deliberate withhold read as a silent drop,
// and that is what closed a loop on 2026-12-13: prism-android-v1.0.124 was withheld because /latest still
// answered v1.0.122, the withhold failed this check, the page deploy that would have published the row
// never happened, and /latest went on answering v1.0.122 for 47 minutes. The refusal below still catches a
// row that is in neither map, which is the thing it was built for.
export function withheldOf(feed) {
  const out = new Map();
  const products = (feed && feed.products) || {};
  for (const [name, row] of Object.entries(products)) {
    for (const [os, spec] of Object.entries((row && row.unavailable) || {})) {
      if (!spec) continue;
      out.set(`${name}/${os}`, spec.code || 'withheld');
    }
  }
  return out;
}

export async function check({ live, next, read = readFeed, out = say } = {}) {
  let liveFeed, nextFeed;
  try { liveFeed = await read(live); } catch (e) {
    out(`COULD-NOT-RUN: the feed the site serves could not be read (${e.message}), so no row was compared`);
    return 3;
  }
  try { nextFeed = await read(next); } catch (e) {
    out(`COULD-NOT-RUN: the feed this run generated could not be read (${e.message}), so no row was compared`);
    return 3;
  }
  const before = rowsOf(liveFeed);
  const after = rowsOf(nextFeed);
  const withheld = withheldOf(nextFeed);
  out(`reading: the rows in the feed the site serves now (${before.size}) against the rows in the feed this run generated (${after.size}, plus ${withheld.size} withheld with a reason). A row present in the first and absent from both is a build that would leave the page.`);
  const gone = [];
  for (const [pair, tag] of before) if (!after.has(pair) && !withheld.has(pair)) gone.push([pair, tag]);
  const heldOver = [...before.keys()].filter((k) => !after.has(k) && withheld.has(k));
  if (heldOver.length) out(`  note: ${heldOver.length} row(s) are withheld in this generation with a reason, so the page keeps a cell that says why: ${heldOver.join(', ')}`);
  const added = [...after.keys()].filter((k) => !before.has(k));
  if (added.length) out(`  note: ${added.length} row(s) are new in this generation: ${added.join(', ')}`);
  if (!gone.length) {
    out(`PASS: every one of the ${before.size} row(s) the site serves is in this generation.`);
    return 0;
  }
  for (const [pair, tag] of gone) out(`  FAIL ${pair}: the site serves ${tag} and this generation has no row for it`);
  out(`FAIL: ${gone.length} row(s) the site serves would disappear from the page if this generation is published. Each is named above with the tag it serves. A row can be withdrawn on purpose - say so and remove it here deliberately rather than by dropping it from a generation.`);
  return 1;
}

async function selfTest() {
  let n = 0, bad = 0;
  const pass = (name) => { n += 1; say(`PASS self-test: ${name}`); };
  const fail = (name, why) => { n += 1; bad += 1; say(`SELF-TEST FAIL ${name}: ${why}`); };
  const live = { generated: 'x', products: {
    nur: { platforms: { android: { tag: 'nur-android-v1.0.7', size: 1 }, windows: { tag: 'nur-desktop-v0.1.6' } } },
    lucid: { platforms: { android: { tag: 'lucid-android-v1.10.24' } } },
  } };
  const dropped = { generated: 'y', products: {
    nur: { platforms: { windows: { tag: 'nur-desktop-v0.1.6' } } },
    lucid: { platforms: { android: { tag: 'lucid-android-v1.10.24' } } },
  } };
  const same = JSON.parse(JSON.stringify(live));
  const readPair = (liveFeed, nextFeed) => async (where) => (where === 'l' ? liveFeed : nextFeed);

  let rc = await check({ live: 'l', next: 'n', read: readPair(live, same), out: () => {} });
  if (rc === 0) pass('a generation that keeps every row passes'); else fail('a generation that keeps every row passes', `exit ${rc}, wanted 0`);

  const lines = [];
  rc = await check({ live: 'l', next: 'n', read: readPair(live, dropped), out: (s) => lines.push(s) });
  const named = lines.find((l) => l.includes('FAIL nur/android'));
  if (rc !== 1) fail('a generation that drops a row is refused', `exit ${rc}, wanted 1`);
  else if (!named) fail('a generation that drops a row is refused', 'it did not name nur/android');
  else if (!named.includes('nur-android-v1.0.7')) fail('a generation that drops a row is refused', `it did not name the tag the site serves: ${named}`);
  else pass('a generation that drops a row is refused, naming the product/platform and the tag it serves');

  // A withheld row is a row the generator wrote on purpose. It must not read as a disappearance, or the
  // deploy that would publish the row (and let /latest agree) is the one it blocks.
  const withheldNext = JSON.parse(JSON.stringify(live));
  delete withheldNext.products.nur.platforms.android;
  withheldNext.products.nur.unavailable = { android: { state: 'withheld', code: 'layers_disagree', reason: 'the router still names the previous build' } };
  const wlines = [];
  rc = await check({ live: 'l', next: 'n', read: readPair(live, withheldNext), out: (s2) => wlines.push(s2) });
  if (rc !== 0) fail('a row withheld with a reason is not a disappearance', `exit ${rc}, wanted 0; it said: ${wlines.slice(-1)[0] || ''}`);
  else if (!wlines.some((l) => l.includes('withheld in this generation with a reason') && l.includes('nur/android'))) fail('a row withheld with a reason is not a disappearance', 'it passed without naming the withheld row');
  else pass('a row withheld with a reason is not a disappearance, and the note names it');

  const goneEverywhere = JSON.parse(JSON.stringify(live));
  delete goneEverywhere.products.nur.platforms.android;
  goneEverywhere.products.nur.unavailable = { linux: { state: 'withheld', code: 'x' } };
  rc = await check({ live: 'l', next: 'n', read: readPair(live, goneEverywhere), out: () => {} });
  if (rc === 1) pass('a row in neither map is still refused'); else fail('a row in neither map is still refused', `exit ${rc}, wanted 1`);

  rc = await check({ live: 'l', next: 'n', read: async () => { throw new Error('403'); }, out: () => {} });
  if (rc === 3) pass('a feed that cannot be read is could-not-run, not a pass'); else fail('a feed that cannot be read is could-not-run, not a pass', `exit ${rc}, wanted 3`);

  if (bad) { say(`SELF-TEST FAILED: ${bad} of ${n} case(s) did not behave`); return 1; }
  say(`self-test: ${n}/${n} - a generation that keeps every row passes, one that drops a row is refused naming the pair and the tag, a row withheld with a reason is not a disappearance, a row in neither map is still refused, and an unreadable feed is could-not-run rather than a pass`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) {
    selfTest().then((rc) => process.exit(rc));
  } else {
    const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
    check({ live: arg('--live'), next: arg('--new') })
      .then((rc) => process.exit(rc))
      .catch((e) => { process.stderr.write(`COULD-NOT-RUN: ${e.message}\n`); process.exit(3); });
  }
}
