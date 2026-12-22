#!/usr/bin/env node
// Does the feed document itself name this release? Read the document, not the thing that triggered it.
//
// Why this exists: the publish path dispatches the feed regeneration, and a confirmed dispatch is not a
// regeneration. A dispatched run can be dropped before it executes; a run can finish having deployed nothing new;
// a deploy can go out from a release list read before the release existed. In all three the trigger is true and
// the document is stale, so the document has to answer for itself.
//
// WHERE IT ANSWERS: products.<product>.platforms.<os>.tag is the row a person's download link is built from.
// freshness.measured is only the newest release the generator saw, across every product - it is provenance, not
// this row's state, and reading it as this row's state is how a cortex release published a minute later would make
// a stale prism row look fresh. So the row is the subject and the claim is reported alongside it.
//
// EXIT: 0 fresh (the row names the expected tag, or a newer one), 4 behind (the row names a different tag - both
// printed), 3 unmeasured (the document could not be read, or it has no row for this product and os).
// A missing row is never fresh: a document that does not mention the release is not evidence that it has it.
//
// USAGE
//   feed-row-names.mjs --product prism --os android --expect prism-android-v1.0.155
//   ... [--feed <url>] [--json] [--self-test]
import { argv, exit } from 'node:process';

const DEFAULT_FEED = 'https://datum-dl.pages.dev/versions.json';

function parseArgs(a) {
  const o = { product: '', os: '', expect: '', feed: DEFAULT_FEED, json: false, selfTest: false };
  for (let i = 2; i < a.length; i++) {
    const k = a[i];
    if (k === '--product') o.product = a[++i] || '';
    else if (k === '--os') o.os = a[++i] || '';
    else if (k === '--expect') o.expect = a[++i] || '';
    else if (k === '--feed') o.feed = a[++i] || DEFAULT_FEED;
    else if (k === '--json') o.json = true;
    else if (k === '--self-test') o.selfTest = true;
    else { console.error(`unknown flag ${k}`); exit(2); }
  }
  return o;
}

function versionOf(tag) {
  const m = String(tag || '').match(/(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function cmp(a, b) { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; }

export function judge(doc, product, os, expectTag) {
  const generated = doc && doc.generated ? String(doc.generated) : '';
  const row = doc && doc.products && doc.products[product] && doc.products[product].platforms
    ? doc.products[product].platforms[os] : null;
  const claimTag = doc && doc.freshness && doc.freshness.measured ? String(doc.freshness.measured.tag || '') : '';
  if (!row) {
    return { code: 3, state: 'unmeasured', measured: '', claim: claimTag, say:
      `the feed has no row for ${product}/${os}, so it says nothing about ${expectTag} (generated ${generated || 'unknown'})` };
  }
  const tag = String(row.tag || '');
  if (!tag) {
    return { code: 3, state: 'unmeasured', measured: '', claim: claimTag, say:
      `the feed's row for ${product}/${os} names no tag, so it cannot say whether ${expectTag} is there (generated ${generated || 'unknown'})` };
  }
  if (tag === expectTag) {
    return { code: 0, state: 'fresh', measured: tag, claim: claimTag, say:
      `the feed's ${product}/${os} row names ${tag} (generated ${generated || 'unknown'})` };
  }
  const vT = versionOf(tag), vE = versionOf(expectTag);
  if (vT && vE && cmp(vT, vE) > 0) {
    return { code: 0, state: 'fresh', measured: tag, claim: claimTag, say:
      `the feed's ${product}/${os} row names ${tag}, newer than ${expectTag} (generated ${generated || 'unknown'})` };
  }
  return { code: 4, state: 'behind', measured: tag, claim: claimTag, say:
    `the feed's ${product}/${os} row still names ${tag}, not ${expectTag} (generated ${generated || 'unknown'})` };
}

const o = parseArgs(argv);

if (o.selfTest) {
  let pass = 0, fail = 0;
  const ok = (n, c, x = '') => { if (c) { console.log(`PASS: ${n}`); pass++; } else { console.log(`FAIL: ${n}${x ? ' - ' + x : ''}`); fail++; } };
  const doc = (rowTag, claim = '') => ({
    generated: '2026-12-22T05:33:26Z',
    freshness: { measured: claim ? { tag: claim } : null },
    products: { prism: { platforms: { android: { state: 'build', tag: rowTag, version: rowTag.replace(/^.*-v/, '') } } } },
  });

  let r = judge(doc('prism-android-v1.0.155', 'prism-android-v1.0.155'), 'prism', 'android', 'prism-android-v1.0.155');
  ok('the row naming the expected tag is fresh', r.code === 0 && r.state === 'fresh', JSON.stringify(r));
  r = judge(doc('prism-android-v1.0.154', 'prism-android-v1.0.154'), 'prism', 'android', 'prism-android-v1.0.155');
  ok('the row naming the previous tag is behind, not fresh', r.code === 4 && r.state === 'behind', JSON.stringify(r));
  ok('the behind message names both tags', r.say.includes('v1.0.154') && r.say.includes('v1.0.155'), r.say);
  r = judge({ generated: 'x', products: {} }, 'prism', 'android', 'prism-android-v1.0.155');
  ok('a document with no row for this product is unmeasured, never fresh', r.code === 3 && r.state === 'unmeasured', JSON.stringify(r));
  r = judge(doc(''), 'prism', 'android', 'prism-android-v1.0.155');
  ok('a row with no tag is unmeasured', r.code === 3, JSON.stringify(r));
  r = judge(doc('prism-android-v1.0.156', 'prism-android-v1.0.156'), 'prism', 'android', 'prism-android-v1.0.155');
  ok('a row newer than the expected tag is fresh, and says so', r.code === 0 && r.say.includes('newer than'), r.say);
  r = judge(doc('prism-android-v1.0.99'), 'prism', 'android', 'prism-android-v1.0.100');
  ok('version order is compared by number, not by string', r.code === 4, JSON.stringify(r));
  // The defect this instrument was rewritten for: a newer release in ANOTHER lane moves freshness.measured, and a
  // check that reads the claim instead of the row would call a stale row fresh.
  r = judge({ generated: 'x', freshness: { measured: { tag: 'cortex-android-v9.0.0', product: 'cortex', os: 'android' } },
              products: { prism: { platforms: { android: { tag: 'prism-android-v1.0.154' } } } } },
            'prism', 'android', 'prism-android-v1.0.155');
  ok('a newer claim from another product does not make this row fresh', r.code === 4, JSON.stringify(r));
  ok('the behind message still names the row and the expected tag', r.say.includes('v1.0.154') && r.say.includes('v1.0.155'), r.say);

  const live = { generated: '2026-12-22T05:33:26.644Z', freshness: { measured: { tag: 'prism-android-v1.0.154', product: 'prism', os: 'android' } },
                 products: { prism: { platforms: { android: { state: 'build', tag: 'prism-android-v1.0.154' } } } } };
  r = judge(live, 'prism', 'android', 'prism-android-v1.0.154');
  ok("today's real document is fresh for 1.0.154", r.code === 0, r.say);
  r = judge(live, 'prism', 'android', 'prism-android-v1.0.155');
  ok("today's real document is behind for 1.0.155, which is the case it exists for", r.code === 4, r.say);

  console.log(`\n${pass} passed, ${fail} failed`);
  exit(fail ? 1 : 0);
}

if (!o.product || !o.os || !o.expect) { console.error('usage: feed-row-names.mjs --product <p> --os <os> --expect <tag> [--feed <url>] [--json]'); exit(2); }
let doc;
try {
  const res = await fetch(o.feed, { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  doc = await res.json();
} catch (e) {
  const say = `the feed document could not be read from ${o.feed}: ${e.message}`;
  if (o.json) console.log(JSON.stringify({ state: 'unmeasured', measured: '', expect: o.expect, say }));
  else console.log(`COULD-NOT-MEASURE: ${say}`);
  exit(3);
}
const r = judge(doc, o.product, o.os, o.expect);
if (o.json) console.log(JSON.stringify({ ...r, expect: o.expect, feed: o.feed }));
else if (r.code === 0) console.log(`FRESH: ${r.say}`);
else if (r.code === 4) console.log(`BEHIND: ${r.say}`);
else console.log(`COULD-NOT-MEASURE: ${r.say}`);
exit(r.code);
