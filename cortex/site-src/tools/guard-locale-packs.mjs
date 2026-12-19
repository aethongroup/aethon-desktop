#!/usr/bin/env node
/* The site's locale packs and the app's must say the same thing.
 *
 * WHY THIS EXISTS. The site's packs are generated from cortex/desk-src/app/i18n by tools/sync-locale-packs.mjs, and that
 * is a SEQUENCE: sync, commit, build, commit, deploy. The day someone skips the sync, the site serves packs a version
 * behind the app and nothing says so - which is exactly how the first drift happened: nine key-instances missing across
 * eight locales, the site serving English for those strings, and the parity gate blind to it because the English
 * reference matched in both trees.
 *
 * So the tree demands it instead of a runbook. This compares every locale the app carries against the site's copy and
 * names the locale and the key that differ - a key the app has and the site lacks, a key the site has and the app lacks,
 * or the same key with different text. Exit 1 when they differ, 3 when the comparison cannot be made at all.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const desk = path.join(here, '..', '..', 'desk-src', 'app', 'i18n');
const site = path.join(here, '..', 'public', 'i18n');
if (!existsSync(desk)) { console.error(`COULD-NOT-RUN: no app i18n tree at ${desk}`); process.exit(3); }
if (!existsSync(site)) { console.error(`COULD-NOT-RUN: no site i18n tree at ${site}`); process.exit(3); }

/* index.json and notice.json are the pack INDEX and the site's own notice strings, not locale packs: index.json lists the
   languages and notice.json carries the banner text per locale, and both are the site's to own. Comparing them would
   report the site's own metadata as drift, which is the false red this guard must not produce on its first run. */
const NOT_A_PACK = new Set(['index.json', 'notice.json']);
const locales = readdirSync(desk).filter((f) => f.endsWith('.json') && !NOT_A_PACK.has(f)).sort();
if (!locales.length) { console.error('COULD-NOT-RUN: the app tree carries no locale packs, so there is nothing to compare'); process.exit(3); }
let bad = 0;
for (const f of locales) {
  const a = JSON.parse(readFileSync(path.join(desk, f), 'utf8'));
  let b;
  try { b = JSON.parse(readFileSync(path.join(site, f), 'utf8')); } catch { console.error(`FAIL: ${f} is in the app tree and not in the site's packs`); bad++; continue; }
  const missing = Object.keys(a).filter((k) => !(k in b));
  const extra = Object.keys(b).filter((k) => !(k in a));
  const differ = Object.keys(a).filter((k) => k in b && a[k] !== b[k]);
  for (const k of missing) console.error(`FAIL: ${f} is missing "${k}" - the app has it and the site does not`);
  for (const k of extra) console.error(`FAIL: ${f} carries "${k}" and the app does not`);
  for (const k of differ) console.error(`FAIL: ${f} disagrees on "${k}"`);
  if (missing.length + extra.length + differ.length) bad++;
}
if (bad) {
  console.error(`FAIL: ${bad} locale pack(s) disagree with the app tree. Run node cortex/site-src/tools/sync-locale-packs.mjs, then build, then commit - the site's packs are generated from the app's, never edited.`);
  process.exit(1);
}
console.log(`locale packs agree with the app tree: ${locales.length} locale(s) compared key by key`);
