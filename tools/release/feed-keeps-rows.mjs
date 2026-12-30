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

// THE SECOND READ IS THE POINT. A Pages alias can answer the previous deployment for a minute after a
// generation, and `cache-control: no-cache` on the request does not stop that: the answer is a real 200 from a
// real deployment, just not the current one. On 2026-12-13 that shape made a check red about a row the live
// feed never dropped, and the deploy that would have published the row was the thing it blocked. So when the
// comparison is about to refuse, the live feed is read a second time with a query the alias cannot have cached,
// and the two answers are compared by their own `generated` stamp. Same stamp twice: the row really is gone.
// Different stamp: the first answer was behind, and the newer one is the one this run is compared against.
function bust(where) {
  if (!/^https?:\/\//.test(where)) return where;
  const u = new URL(where);
  u.searchParams.set('_settle', String(Date.now()));
  return u.toString();
}

function stampOf(feed) {
  return (feed && (feed.generated || feed.generated_at || feed.stamp)) || '(no generated stamp)';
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

export async function check({ live, next, read = readFeed, out = say, settle = true } = {}) {
  let liveFeed, nextFeed;
  try { liveFeed = await read(live); } catch (e) {
    out(`COULD-NOT-RUN: the feed the site serves could not be read (${e.message}), so no row was compared`);
    return 3;
  }
  try { nextFeed = await read(next); } catch (e) {
    out(`COULD-NOT-RUN: the feed this run generated could not be read (${e.message}), so no row was compared`);
    return 3;
  }
  let before = rowsOf(liveFeed);
  const after = rowsOf(nextFeed);
  const withheld = withheldOf(nextFeed);
  out(`reading: ${live} generated ${stampOf(liveFeed)} (${before.size} row(s)) against ${next} generated ${stampOf(nextFeed)} (${after.size} row(s), plus ${withheld.size} withheld with a reason). A row present in the first and absent from both is a build that would leave the page.`);
  const goneOf = (rows) => { const g = []; for (const [pair, tag] of rows) if (!after.has(pair) && !withheld.has(pair)) g.push([pair, tag]); return g; };
  let gone = goneOf(before);
  // About to refuse: read the live feed once more, past any cached answer, and compare the two by their own
  // generated stamp before the refusal is allowed to stand.
  if (gone.length && settle && /^https?:\/\//.test(live)) {
    let again;
    try { again = await read(bust(live)); } catch (e) {
      out(`COULD-NOT-RUN: the feed the site serves answered once (generated ${stampOf(liveFeed)}) and could not be read again to settle whether it was current (${e.message}), so whether ${gone.length} row(s) would disappear was not measured`);
      return 3;
    }
    if (stampOf(again) !== stampOf(liveFeed)) {
      out(`  note: the first answer was behind this deployment: it said generated ${stampOf(liveFeed)}, the settled read says ${stampOf(again)}. Compared against the settled read, not the cached one.`);
      liveFeed = again;
      before = rowsOf(again);
      gone = goneOf(before);
    } else {
      out(`  note: read twice, both answers generated ${stampOf(again)}, so the row(s) below are not a stale answer.`);
    }
  }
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
  // The settling read comes back with a query the alias cannot have cached, so the fake matches on the
  // prefix: 'l' and 'l?_settle=...' are both the live feed.
  const readPair = (liveFeed, nextFeed) => async (where) => (where.startsWith('l') ? liveFeed : nextFeed);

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

  // THE COSTUME THIS FIXTURE EXISTS FOR. The first answer is the previous deployment: it carries a row this
  // generation does not, so a one-read check refuses a generation that dropped nothing. The settled read is the
  // current deployment, which does not carry the row either - and the run must pass, saying which answer it
  // used and why.
  const behind = { generated: '2026-12-13T00:00:00Z', products: {
    nur: { platforms: { android: { tag: 'nur-android-v1.0.7' }, windows: { tag: 'nur-desktop-v0.1.6' } } },
  } };
  const current = { generated: '2026-12-13T00:12:41Z', products: {
    nur: { platforms: { windows: { tag: 'nur-desktop-v0.1.6' } } },
  } };
  const lagging = (() => { let n = 0; return async () => (n++ === 0 ? behind : current); })();
  const lagLines = [];
  rc = await check({ live: 'https://example.invalid/versions.json', next: 'n', read: lagging, out: (s3) => lagLines.push(s3) });
  if (rc !== 0) fail('an alias answering the previous deployment is settled, not refused', `exit ${rc}, wanted 0; it said: ${lagLines.slice(-1)[0] || ''}`);
  else if (!lagLines.some((l) => l.includes('the first answer was behind this deployment'))) fail('an alias answering the previous deployment is settled, not refused', 'it passed without saying the first answer was behind');
  else if (!lagLines.some((l) => l.includes('2026-12-13T00:00:00Z') && l.includes('2026-12-13T00:12:41Z'))) fail('an alias answering the previous deployment is settled, not refused', 'it did not print both generated stamps');
  else pass('an alias answering the previous deployment is settled, not refused, and both stamps are printed');

  // And the settle must not hide a row that really is gone: the same answer twice refuses.
  rc = await check({ live: 'https://example.invalid/versions.json', next: 'n', read: async (where) => (String(where).includes('_settle') ? live : live), out: () => {}, settle: true });
  if (rc === 0) pass('a live feed that is unchanged on the settling read still passes'); else fail('a live feed that is unchanged on the settling read still passes', `exit ${rc}, wanted 0`);
  const goneNext = { generated: 'z', products: { nur: { platforms: { windows: { tag: 'nur-desktop-v0.1.6' } } }, lucid: { platforms: { android: { tag: 'lucid-android-v1.10.24' } } } } };
  const sgLines = [];
  rc = await check({ live: 'https://example.invalid/versions.json', next: 'n', read: async (where) => (String(where).includes('example.invalid') ? live : goneNext), out: (s4) => sgLines.push(s4) });
  if (rc !== 1) fail('a row that is gone on the settled read is still refused', `exit ${rc}, wanted 1`);
  else if (!sgLines.some((l) => l.includes('FAIL nur/android') && l.includes('nur-android-v1.0.7'))) fail('a row that is gone on the settled read is still refused', 'it did not name nur/android and its tag');
  else if (!sgLines.some((l) => l.includes('read twice, both answers generated'))) fail('a row that is gone on the settled read is still refused', 'it refused without saying the answer was read twice and agreed');
  else pass('a row that is gone on the settled read is still refused, naming the pair and the tag');

  // A live read that answers once and then cannot be read again is a cannot-look, not a refusal and not a pass.
  let calls = 0;
  rc = await check({ live: 'https://example.invalid/versions.json', next: 'n', read: async () => { calls += 1; if (calls === 1) return live; throw new Error('503'); }, out: () => {} });
  if (rc === 3) pass('a settling read that cannot be answered is could-not-run'); else fail('a settling read that cannot be answered is could-not-run', `exit ${rc}, wanted 3`);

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
