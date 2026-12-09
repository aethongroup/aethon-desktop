// Turns a translation run's report into the list of languages the picker must not offer.
// A language the model cannot do is not a failure to retry: it is a language we do not ship until a
// person translates it, and offering it would show the wrong language under the right name.
//
// usage: node tools/lang-verdicts.mjs [report.json] [--write]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const report = JSON.parse(readFileSync(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/tmp/translate-report.json', 'utf8'));
const write = process.argv.includes('--write');

const SHIP = new Set(['accepted', 'accepted, incomplete', 'nothing missing', 'hand-written, excluded']);
const unsupported = [], failed = [];
for (const [code, v] of Object.entries(report)) {
  if (code === 'en' || code === 'ar') continue;               // English is the source; Arabic is hand-written
  if (v.status && v.status.startsWith('unsupported')) { unsupported.push({ code, detail: v.detail || v.verdict || '' }); continue; }
  if (!SHIP.has(v.status)) failed.push({ code, status: v.status });
}
const out = { generated: new Date().toISOString().slice(0, 10), unsupported: unsupported.map(x => x.code), detail: unsupported, failed };
console.log(JSON.stringify(out, null, 1));
if (write) { writeFileSync('public/i18n/unsupported.json', JSON.stringify(out, null, 1)); console.log('\nwrote public/i18n/unsupported.json'); }
