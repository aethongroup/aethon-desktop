// Removes languages the model cannot do from the picker. The picker builds its list from
// public/i18n/index.json (langmodal fill() filters that list by HOUSE), so taking a code out of index.json
// is what makes its entry come out; nothing else has to change.
//
// The dictionary file stays on disk: a person may translate that language later, and the guards should
// keep reporting on it.
//
// usage: node tools/apply-lang-verdicts.mjs [--write]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const write = process.argv.includes('--write');
const u = JSON.parse(readFileSync('public/i18n/unsupported.json', 'utf8'));
const idx = JSON.parse(readFileSync('public/i18n/index.json', 'utf8'));
const drop = new Set(u.unsupported || []);
const keep = idx.languages.filter((c) => !drop.has(c));
const removed = idx.languages.filter((c) => drop.has(c));
console.log(`picker: ${idx.languages.length} languages -> ${keep.length}; removing ${removed.length}: ${removed.join(' ')}`);
console.log(`reviewed list unchanged: ${(idx.reviewed || []).join(',')}`);
// Without --write this is a check: a picker that still offers a language the last run called unsupported
// fails, so a rebuilt index.json cannot quietly bring the entry back.
if (!write && removed.length) { console.error(`picker still offers unsupported languages: ${removed.join(' ')}`); process.exit(1); }
if (write) {
  writeFileSync('public/i18n/index.json', JSON.stringify({ ...idx, languages: keep, unsupported: [...drop] }, null, 1));
  console.log('wrote public/i18n/index.json');
}
