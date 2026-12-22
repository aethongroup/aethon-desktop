#!/usr/bin/env node
// Did promoting one build change anything else in the feed?
//
// The pin is the risk in draft-then-promote: for a few minutes the fleet feed advertises a candidate so
// the app can find it and prove its own updater. After promotion, the feed must be exactly what it was
// before the pin, except the one product and platform that was promoted. This compares the two reads and
// says which entries moved.
//
// It fails on three things, and says which:
//   - a pin is still in the feed. A pin left behind is the whole risk: a draft stays advertised after
//     the run that needed it is over, and every installed app is offered a build nobody promoted.
//   - the promoted product/platform is not at the version that was promoted.
//   - any other product or platform changed version between the two reads.
//
// Usage:
//   node tools/release/feed-diff.mjs --before before.json --after after.json --product orion --os android --expect 0.5.2
//   node tools/release/feed-diff.mjs --self-test

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return dflt;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

function versions(feed) {
  const out = new Map();
  const products = (feed && feed.products) || {};
  for (const [p, body] of Object.entries(products)) {
    const platforms = (body && body.platforms) || {};
    for (const [os, v] of Object.entries(platforms)) {
      out.set(`${p}/${os}`, { version: v && v.version, advertised: !!(v && v.advertised) });
    }
  }
  return out;
}

function pinsIn(feed) {
  const found = [];
  const walk = (node, path) => {
    if (!node || typeof node !== 'object') return;
    if (node.advertised && node.advertised.pin) found.push(`${path || 'feed'}: run ${node.advertised.run_id}, expires ${node.advertised.expires}`);
    for (const [k, v] of Object.entries(node)) if (v && typeof v === 'object') walk(v, path ? `${path}.${k}` : k);
  };
  walk(feed, '');
  return found;
}

export function diffFeeds(before, after, product, os, expect) {
  const problems = [];
  const moved = [];
  const pins = pinsIn(after);
  for (const p of pins) problems.push(`a pin is still advertised (${p}); the feed was not told to forget it`);
  const b = versions(before);
  const a = versions(after);
  const key = `${product}/${os}`;
  for (const [k, av] of a) {
    const bv = b.get(k);
    if (k === key) {
      if (av.version !== expect) problems.push(`${k} is ${av.version || 'nothing'}, and this run promoted ${expect}`);
      continue;
    }
    if (!bv) { moved.push(`${k}: appeared as ${av.version}`); problems.push(`${k} appeared in the feed as ${av.version}; only the promoted entry may change`); continue; }
    if (bv.version !== av.version) { moved.push(`${k}: ${bv.version} -> ${av.version}`); problems.push(`${k} moved from ${bv.version} to ${av.version}; only the promoted entry may change`); }
  }
  for (const [k, bv] of b) {
    if (!a.has(k) && k !== key) { moved.push(`${k}: ${bv.version} -> gone`); problems.push(`${k} disappeared from the feed; only the promoted entry may change`); }
  }
  return { ok: problems.length === 0, problems, moved, key, expect, pins };
}

function selfTest() {
  const before = { products: {
    orion: { platforms: { android: { version: '0.5.1' }, windows: { version: '0.5.2' } } },
    lucid: { platforms: { android: { version: '1.9.97' } } }
  } };
  const promoted = JSON.parse(JSON.stringify(before));
  promoted.products.orion.platforms.android = { version: '0.5.2' };
  const cases = [];
  cases.push(['a clean promotion passes', diffFeeds(before, promoted, 'orion', 'android', '0.5.2').ok, true]);

  const withPin = JSON.parse(JSON.stringify(promoted));
  withPin.products.orion.platforms.android.advertised = { pin: true, run_id: '4833', expires: '2026-12-09T15:20:00Z' };
  const r1 = diffFeeds(before, withPin, 'orion', 'android', '0.5.2');
  cases.push(['a leftover pin fails', r1.ok, false]);
  cases.push(['and it names the run', r1.problems.join(' ').includes('4833'), true]);

  const wrongVersion = JSON.parse(JSON.stringify(before));
  const r2 = diffFeeds(before, wrongVersion, 'orion', 'android', '0.5.2');
  cases.push(['the promoted entry not at the promoted version fails', r2.ok, false]);

  const collateral = JSON.parse(JSON.stringify(promoted));
  collateral.products.lucid.platforms.android.version = '1.9.98';
  const r3 = diffFeeds(before, collateral, 'orion', 'android', '0.5.2');
  cases.push(['another product moving fails', r3.ok, false]);
  cases.push(['and it is named in the moved list', r3.moved.join(' ').includes('lucid/android: 1.9.97 -> 1.9.98'), true]);

  const vanished = JSON.parse(JSON.stringify(promoted));
  delete vanished.products.lucid;
  const r4 = diffFeeds(before, vanished, 'orion', 'android', '0.5.2');
  cases.push(['a product disappearing fails', r4.ok, false]);

  let bad = 0;
  for (const [label, got, want] of cases) {
    if (got !== want) { bad++; console.log(`FAIL ${label}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); }
    else console.log(`ok   ${label}`);
  }
  console.log(bad === 0 ? 'SELFTEST PASS: a clean promotion passes, and a leftover pin, a wrong promoted version, collateral movement and a vanished product each fail by name' : `SELFTEST FAIL: ${bad} case(s)`);
  process.exit(bad === 0 ? 0 : 1);
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) selfTest();
else {
  const beforePath = arg('before', '');
  const afterPath = arg('after', '');
  const product = arg('product', '');
  const os = arg('os', '');
  const expect = arg('expect', '');
  if (!beforePath || !afterPath || !product || !os || !expect || [beforePath, afterPath, product, os, expect].some((v) => v === true)) {
    console.error('usage: feed-diff.mjs --before FILE --after FILE --product P --os OS --expect VERSION');
    process.exit(2);
  }
  const r = diffFeeds(JSON.parse(readFileSync(String(beforePath), 'utf8')), JSON.parse(readFileSync(String(afterPath), 'utf8')), String(product), String(os), String(expect));
  if (r.moved.length) { console.log('entries that moved between the two reads:'); for (const m of r.moved) console.log('  ' + m); }
  if (r.ok) { console.log(`PASS: ${r.key} is ${r.expect} and nothing else in the feed changed, and no pin is left advertised`); process.exit(0); }
  for (const p of r.problems) console.log('FAIL: ' + p);
  process.exit(1);
}
