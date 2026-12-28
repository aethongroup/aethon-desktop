#!/usr/bin/env node
// What a product's Android build is allowed to publish to - read from the record, never taken from a caller.
//
// tools/android/publish-destinations.txt says it itself: "A destination is a fact about the product, not a
// choice a dispatch makes." On 2026-12-14 an Al-Mahdi publish run was dispatched with the store URL as a
// browser shows it (a trailing slash), the publish job's own guard compared it to the literal without the
// slash, the job was SKIPPED and the red landed on the wrong thing.
//
// Measured 2026-12-28, and this is why the file exists: tools/release/dispatch-apk-cut.mjs never reads the
// record at all, and apk-cuts.json's almahdy entry has `needs: ["site"]` - so the dispatcher REFUSES to act
// without a caller-supplied destination and has no way to look one up. The dispatcher demanded exactly the
// choice the record forbids. This module is the lookup that closes it, so the dispatcher can read a
// destination instead of requiring one.
//
// THE FILE'S SHAPE: one line per destination, whitespace separated - PRODUCT  URL  [role]. A role of `gate`
// marks a gate destination rather than the publish one, so a product can record both without the publish
// lookup ever picking the gate by accident.
//
// USAGE (library)
//   import { destinationFor, destinations } from './publish-destination.mjs';
//   destinationFor('ALMAHDY')            -> 'https://almahdy-store.pages.dev'
//   destinationFor('ALMAHDY', 'gate')    -> 'https://almahdy-store-gate.pages.dev'
//   destinationFor('NOPE')               -> null
// USAGE (cli)
//   node tools/release/publish-destination.mjs --product ALMAHDY [--role gate]
//   node tools/release/publish-destination.mjs --self-test
//
// EXIT: 0 the destination was found and printed, 1 the product has no recorded destination (a refusal by
// name), 3 the record could not be read (an inability to look is never a pass).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
export const RECORD = join(HERE, '..', 'android', 'publish-destinations.txt');

/** Every destination in the record: [{product, url, role}]. Comments and blank lines are skipped. */
export function destinations(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const parts = t.split(/\s+/);
    if (parts.length < 2) continue;
    rows.push({ product: parts[0], url: parts[1], role: parts[2] || 'publish' });
  }
  return rows;
}

/** The destination for a product and role, or null when the record does not carry one. */
export function destinationFor(product, role = 'publish', text = null) {
  const body = text === null ? readFileSync(RECORD, 'utf8') : text;
  const want = String(product).trim().toUpperCase();
  const hit = destinations(body).find((r) => r.product.toUpperCase() === want && r.role === role);
  return hit ? hit.url : null;
}

/** Does a caller-supplied destination agree with the record? Returns {ok, recorded, why}. */
export function agreesWithRecord(product, given, role = 'publish', text = null) {
  const recorded = destinationFor(product, role, text);
  if (!recorded) return { ok: false, recorded: null, why: `${product} has no recorded destination for role ${role}` };
  const norm = (u) => String(u).trim().replace(/\/+$/, '');
  if (norm(given) === norm(recorded)) return { ok: true, recorded, why: '' };
  return { ok: false, recorded, why: `the dispatch said ${given} and the record says ${recorded}` };
}

const FIXTURES = {
  'the-record-carries-the-publish-destination': ['ALMAHDY      https://almahdy-store.pages.dev\n', 'ALMAHDY', 'publish', 'https://almahdy-store.pages.dev'],
  'the-gate-is-a-separate-role': ['ALMAHDY      https://almahdy-store.pages.dev\nALMAHDY      https://almahdy-store-gate.pages.dev   gate\n', 'ALMAHDY', 'gate', 'https://almahdy-store-gate.pages.dev'],
  'a-product-with-no-record-is-null': ['ALMAHDY      https://almahdy-store.pages.dev\n', 'NOPE', 'publish', null],
  // A trailing slash is the SAME destination - the 2026-12-14 defect was a guard comparing them literally.
  'a-trailing-slash-agrees': ['ALMAHDY      https://almahdy-store.pages.dev\n', 'ALMAHDY', 'publish', 'https://almahdy-store.pages.dev'],
};

function selfTest() {
  let bad = 0;
  for (const [name, [text, product, role, want]] of Object.entries(FIXTURES)) {
    const got = destinationFor(product, role, text);
    const ok = got === want;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${JSON.stringify(got)}${ok ? '' : ` (wanted ${JSON.stringify(want)})`}`);
    if (!ok) bad++;
  }
  // The refusal that matters: a dispatch naming a different destination must be caught by comparison.
  const disagree = agreesWithRecord('ALMAHDY', 'https://evil.example', 'publish',
    'ALMAHDY      https://almahdy-store.pages.dev\n');
  if (disagree.ok || !disagree.why.includes('https://evil.example')) {
    console.log('FAIL a disagreeing site is refused by name');
    bad++;
  } else {
    console.log(`ok   a disagreeing site is refused by name: ${disagree.why}`);
  }
  const slash = agreesWithRecord('ALMAHDY', 'https://almahdy-store.pages.dev/', 'publish',
    'ALMAHDY      https://almahdy-store.pages.dev\n');
  if (!slash.ok) {
    console.log('FAIL a trailing slash on the same destination is agreement, not a disagreement');
    bad++;
  } else {
    console.log('ok   a trailing slash on the same destination agrees with the record');
  }
  if (bad) {
    console.log(`self-test: FAILED on ${bad} case(s)`);
    return 1;
  }
  console.log('self-test: all cases behaved - the record answers the publish and gate roles separately, a '
    + 'product with no record is null rather than a guess, a trailing slash agrees, and a disagreeing site is '
    + 'refused by name');
  return 0;
}

function main(argv) {
  if (argv.includes('--self-test')) return selfTest();
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : null;
  };
  const product = arg('--product');
  const role = arg('--role') || 'publish';
  if (!product) {
    console.error('usage: publish-destination.mjs --product NAME [--role gate] | --self-test');
    return 3;
  }
  let text;
  try {
    text = readFileSync(RECORD, 'utf8');
  } catch (e) {
    console.error(`COULD-NOT-RUN: the destination record ${RECORD} could not be read (${e.message})`);
    return 3;
  }
  const url = destinationFor(product, role, text);
  if (!url) {
    console.error(`REFUSED: ${product} has no recorded destination for role ${role} in ${RECORD} - a dispatch `
      + 'does not get to choose where a product publishes, and this one has nothing to read');
    return 1;
  }
  console.log(url);
  return 0;
}

if (process.argv[1] && process.argv[1].endsWith('publish-destination.mjs')) {
  process.exit(main(process.argv.slice(2)));
}
