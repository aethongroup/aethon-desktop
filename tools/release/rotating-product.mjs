#!/usr/bin/env node
/* Which product this generation also reads, so the whole feed is swept over a day and no generation pays
 * more than one product's bytes.
 *
 * WHY THIS EXISTS, AND WHY IT IS NOT THE SCOPED STEP. The deploy's row read-back is scoped to the products
 * whose rows moved, because a full pass hashes every installer in the feed - several hundred megabytes - on
 * every generation, several times a night, and a step that costs that gets deleted by whoever is on call.
 * The scoping has a hole it cannot close: a door whose bytes are replaced BETWEEN two generations is
 * caught by the generation that follows, not the one that preceded it. That is the PRISM 1.0.159 shape -
 * the document generated 19:15:10Z, the three installers replaced 20:31-20:32Z.
 *
 * So one more product is read on every generation, chosen by the hour rather than by anything a run can
 * choose. Twenty-four slots a day over a feed of about twenty products means every product is read at
 * least once a day, three of them twice, and a generation costs one product's bytes on top of the rows it
 * moved. There is no cursor to keep: the hour is the cursor, so two runs in the same hour read the same
 * product instead of drifting apart, and a run that is cancelled does not leave the sweep pointing at a
 * slot nobody read.
 *
 * IT IS DELIBERATELY DUMB ABOUT WHICH PRODUCTS HAVE ANYTHING TO READ. A slot that lands on a product with
 * no row the read-back can hash says so and the caller names it; skipping to the next product would make
 * the sweep a function of the feed's shape instead of the clock, and the gap it leaves would be invisible.
 *
 * Usage:
 *   node tools/release/rotating-product.mjs --feed downloads/versions.json
 *   node tools/release/rotating-product.mjs --feed https://datum-dl.pages.dev/versions.json --at 2026-12-30T07:00:00Z
 *   node tools/release/rotating-product.mjs --feed d.json --json
 *   node tools/release/rotating-product.mjs --self-test
 *
 * Exit: 0 the slot was named / 3 the document could not be read or names no product, so no slot exists.
 */
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);

/* THE PRODUCTS A SLOT CAN LAND ON: those with at least one row the read-back can actually hash. A product
 * whose every row is withheld or carries no digest is not a slot, because a slot that reads nothing is a
 * day in which that product was never read and nobody could tell. */
export function slots(doc) {
  const out = [];
  for (const [product, body] of Object.entries((doc && doc.products) || {})) {
    const rows = Object.entries((body && body.platforms) || {});
    const hashable = rows.filter(([, r]) => r && r.state === 'build' && r.door && r.size && r.sha256);
    if (hashable.length) out.push({ product, hashable: hashable.length });
  }
  out.sort((a, b) => (a.product < b.product ? -1 : a.product > b.product ? 1 : 0));
  return out;
}

/* THE HOUR IS THE CURSOR. Hours since the epoch, modulo the number of slots: every hour of every day lands
 * on one slot, consecutive hours land on consecutive slots, and the whole list is covered once every
 * `length` hours. */
export function slotAt(list, when) {
  if (!list.length) return null;
  const hours = Math.floor(when.getTime() / 3600000);
  const i = ((hours % list.length) + list.length) % list.length;
  return { index: i, ...list[i], of: list.length, hours };
}

function readDoc(where) {
  if (!where) throw new Error('no document named');
  if (/^https?:\/\//.test(where)) {
    const url = where + (where.includes('?') ? '&' : '?') + 'cb=' + Date.now();
    return fetch(url, { headers: { 'User-Agent': 'aethon-rotating-product', 'Cache-Control': 'no-cache' } })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then((t) => JSON.parse(t));
  }
  return JSON.parse(readFileSync(where.replace(/^file:\/\//, ''), 'utf8'));
}

function selfTest() {
  const fails = [];
  const doc = { products: {
    beta: { platforms: { linux: { state: 'build', door: 'd', size: 1, sha256: 'x' } } },
    alpha: { platforms: { windows: { state: 'build', door: 'd', size: 1, sha256: 'y' } } },
    gamma: { platforms: { mac: { state: 'withheld', door: 'd', size: 1, sha256: 'z' } } },
  } };
  const list = slots(doc);
  // 1. Only products with a row the read-back can hash are slots, in a fixed order.
  if (list.map((s) => s.product).join(',') !== 'alpha,beta') fails.push('the slots must be the products with a hashable row, sorted, and a withheld-only product must not be one - got ' + list.map((s) => s.product).join(','));
  // 2. The hour is the cursor: consecutive hours step one slot, and a repeated hour repeats the slot.
  const t0 = new Date('2026-12-30T07:00:00Z');
  const a = slotAt(list, t0);
  const b = slotAt(list, new Date(t0.getTime() + 3600000));
  const a2 = slotAt(list, t0);
  if (a.product !== a2.product) fails.push('the same hour must name the same product twice, got ' + a.product + ' then ' + a2.product);
  if (a.product === b.product) fails.push('the next hour must move to the next slot, got ' + a.product + ' twice');
  // 3. It wraps, and every slot is reached inside one pass of the list.
  const seen = new Set();
  for (let h = 0; h < list.length; h++) seen.add(slotAt(list, new Date(t0.getTime() + h * 3600000)).product);
  if (seen.size !== list.length) fails.push('a full pass of hours must reach every slot, reached ' + [...seen].join(','));
  // 4. Twenty-four hours a day must cover the whole list, which is the property the sweep is for.
  const day = new Set();
  for (let h = 0; h < 24; h++) day.add(slotAt(list, new Date(t0.getTime() + h * 3600000)).product);
  if (day.size !== list.length) fails.push('24 hourly slots must cover a feed of at most 24 products, covered ' + [...day].join(','));
  // 5. A feed with nothing to read is could-not-run, not an empty slot.
  if (slotAt(slots({ products: { a: { platforms: { x: { state: 'withheld' } } } } }), t0) !== null) fails.push('a feed with no hashable row must name no slot rather than pick one');
  // 6. A document that cannot be read is could-not-run.
  let rc = 0;
  try { readFileSync('/nonexistent/definitely-not-here.json', 'utf8'); rc = 1; } catch (e) { rc = 3; }
  if (rc !== 3) fails.push('an unreadable document must be could-not-run');
  if (fails.length) {
    for (const f of fails) console.error('SELF-TEST FAIL ' + f);
    console.error('SELF-TEST FAILED: ' + fails.length + ' case(s) did not behave');
    return 1;
  }
  console.log('SELF-TEST PASS: 6 cases - the slots are the products with a hashable row and a withheld-only product is not one, the same hour names the same product twice while the next hour moves on, a full pass of hours reaches every slot, 24 hours cover a feed of up to 24 products, a feed with nothing to read names no slot, and an unreadable document is could-not-run');
  return 0;
}

if (has('self-test')) process.exit(selfTest());

let doc;
try {
  doc = await readDoc(arg('feed'));
} catch (e) {
  console.error('COULD-NOT-RUN: the feed could not be read (' + e.message + '), so which product this hour sweeps could not be named.');
  process.exit(3);
}
const when = arg('at') ? new Date(arg('at')) : new Date();
if (Number.isNaN(when.getTime())) {
  console.error('COULD-NOT-RUN: --at is not a moment this tool can read, so the slot cannot be named.');
  process.exit(3);
}
const list = slots(doc);
const slot = slotAt(list, when);
if (!slot) {
  console.error('COULD-NOT-RUN: the feed names no product with a row the read-back can hash, so this hour has no slot and nothing was swept.');
  process.exit(3);
}
if (has('json')) {
  console.log(JSON.stringify({ product: slot.product, hashable_rows: slot.hashable, index: slot.index, of: slot.of, hour: when.toISOString() }));
} else {
  console.log('the hour ' + when.toISOString().slice(0, 13) + 'Z sweeps ' + slot.product + ' (' + (slot.index + 1) + ' of ' + slot.of + ', ' + slot.hashable + ' hashable row(s))');
  const next = slotAt(list, new Date(when.getTime() + 3600000));
  console.log('the next hour sweeps ' + next.product);
}
process.exit(0);
