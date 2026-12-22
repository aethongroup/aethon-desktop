#!/usr/bin/env node
/* LUCID's own reader, held to the pack shape the packs actually have.
 *
 * A pack now carries _meta, the record of who wrote it: an object, not a string, under a key that
 * begins with _. app.js builds two things out of a pack - the entry list it substitutes with and the
 * substitution pattern - and it filtered by key length alone, so a 5-character metadata key went into
 * both. A reader that counts metadata as interface is how a key count reads one high on every pack and
 * how the literal string "_meta" becomes something the app will substitute.
 *
 * This runs the real code out of lucid-web/app.js, sliced at run time rather than copied, against a pack
 * that carries _meta. It exits 3 if it cannot find that code, so a refactor cannot turn it into a pass.
 *
 * Usage: node tests/lucid-pack-meta-reader.mjs
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync('lucid-web/app.js', 'utf8');
const start = src.indexOf('const isMeta = (k) =>');
if (start < 0) {
  console.log('COULD-NOT-RUN: app.js no longer carries the metadata rule, so this check cannot say what the reader does');
  process.exit(3);
}
const endMark = '  return v;\n}';
const end = src.indexOf(endMark, start);
if (end < 0) {
  console.log('COULD-NOT-RUN: app.js no longer carries subsFor in the shape this check slices');
  process.exit(3);
}
const slice = src.slice(start, end + endMark.length);

const pack = { 'Hello there': 'Hallo daar', 'Message Lucid…': 'Boodskap Lucid…', _meta: { machine: 'x', date: '2026-12-22' } };
const ctx = { window: { LUCIDTR: { 'nl-NL': pack } }, S: { lang: 'nl-NL' }, console };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(slice + '\n;globalThis.__r = { entriesFor, hasPack, subsFor };', ctx);

const entries = ctx.__r.entriesFor('nl-NL').map(([k]) => k);
const pattern = String(ctx.__r.subsFor('nl-NL').re);
const bad = entries.includes('_meta') || /_meta/.test(pattern) || !ctx.__r.hasPack('nl-NL');
console.log('entries the site builds: ' + JSON.stringify(entries) + '; hasPack ' + ctx.__r.hasPack('nl-NL'));
console.log((bad ? 'RED' : 'ok') + ': ' + (bad ? '_meta reached the reader as an interface key' : '_meta is metadata to the site reader: not an entry, not a substitution, and the pack still counts as present'));
process.exit(bad ? 1 : 0);
