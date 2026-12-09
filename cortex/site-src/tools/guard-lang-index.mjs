// The language picker and the served packs must not drift apart.
//
// This was a real defect: the picker's grouping came from a hard-coded Set in the source, the served
// index advertised a different fleet, and a language could be offered with nothing behind it (the
// loader fetched the app shell with HTTP 200, JSON.parse threw, and the UI fell back to English).
// The cure is that index.json is generated here from the packs actually on disk, so a language is
// offered if and only if it has a pack, and the build stops when a promise and a pack disagree.
//
// Failures, all hard:
//   - a code in `primary` with no pack and no inline text  (offered, nothing behind it)
//   - a code in `pending` that now has a pack              (the gap closed: move it to primary)
//   - a reviewed code that is not served
// Nothing here may grow silently: the generated index is printed as a diff against the last one.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const packDir = root + 'public/i18n';
const dataPath = root + 'tools/lang-primary.json';
const indexPath = packDir + '/index.json';
const INLINE = ['en']; // the base language lives in the source, not in a pack

const packs = readdirSync(packDir)
  .filter(f => f.endsWith('.json') && f !== 'index.json' && f !== 'notice.json')
  .map(f => f.slice(0, -5))
  .sort();

const data = JSON.parse(readFileSync(dataPath, 'utf8'));
const primary = data.primary || [];
const pending = data.pending || {};
const reviewed = data.reviewed || [];
const have = new Set([...INLINE, ...packs]);

const errors = [];
for (const c of primary) {
  if (!have.has(c)) errors.push(`primary code "${c}" has no pack and no inline text: the picker would offer a language with nothing behind it`);
}
for (const c of Object.keys(pending)) {
  if (have.has(c)) errors.push(`pending code "${c}" now has a pack: move it from pending to primary in tools/lang-primary.json so it is offered`);
}
for (const c of reviewed) {
  if (!have.has(c)) errors.push(`reviewed code "${c}" is not served: the picker would claim a hand-written language it cannot load`);
}
if (errors.length) {
  console.error('lang-index guard FAILED:');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}

// A pack for the inline base language (en.json) is shipped so the payload build can see a file for
// every listed code, but the picker must still list it once: 'en' comes from INLINE, and the pack of
// the same name is not a second language.
const languages = ['en', ...packs.filter(c => c !== 'en')];
const next = {
  languages,
  primary: primary.filter(c => languages.includes(c)),
  reviewed: reviewed.filter(c => languages.includes(c)),
};

// Print what this build changes about the offered fleet, before writing it.
const before = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : { languages: [] };
const added = next.languages.filter(c => !before.languages.includes(c));
const removed = (before.languages || []).filter(c => !next.languages.includes(c));
if (added.length || removed.length) {
  console.log(`lang-index: offered fleet changed | added: ${added.join(' ') || 'none'} | removed: ${removed.join(' ') || 'none'}`);
}

writeFileSync(indexPath, JSON.stringify(next, null, 0) + '\n');

// Read the written file back and assert on it: a generator that trusts its own output is not a check.
const written = JSON.parse(readFileSync(indexPath, 'utf8'));
const bad = [];
if (written.languages.length !== new Set([...packs, ...INLINE]).size) bad.push(`index lists ${written.languages.length} codes for ${new Set([...packs, ...INLINE]).size} distinct codes across ${packs.length} packs + ${INLINE.length} inline`);
if (new Set(written.languages).size !== written.languages.length) bad.push(`index lists a code twice: ${written.languages.filter((c,i,a)=>a.indexOf(c)!==i).join(' ')}`);
for (const c of packs) if (!written.languages.includes(c)) bad.push(`pack ${c} missing from the served index`);
for (const c of written.primary) if (!written.languages.includes(c)) bad.push(`primary ${c} missing from the served index`);
if (bad.length) {
  console.error('lang-index guard FAILED after write:');
  for (const b of bad) console.error('  - ' + b);
  process.exit(1);
}
const extra = written.languages.filter(c => !written.primary.includes(c));
console.log(`lang-index ok: ${written.languages.length} codes served, ${written.primary.length} in the company set, ${extra.length} additional (${extra.join(' ')}), pending: ${Object.keys(pending).join(' ') || 'none'}`);
