#!/usr/bin/env node
/* Put a product's registered name back into the cells where a translation replaced it.
 *
 * A name that gets translated creates a second name for the same product, and then one page calls it
 * PRISM and another calls it प्रिज्म. The repair cannot be a mechanical substitution: the translator did not
 * leave a marker where the name was, and guessing which run of foreign letters stands for it is how a
 * wrong word gets written into 30 languages. So the cell is translated again, and the result is accepted
 * only if every name in the source survives verbatim. If it does not, the cell falls back to the English
 * source - which carries the name exactly - and says so, rather than shipping a guess.
 *
 * Usage: node tools/release/i18n_pin_names.mjs --findings <sweep.json> [--apply] [--provenance <sidecar>]
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const findingsFile = opt('--findings');
const apply = argv.includes('--apply');
const provFile = opt('--provenance');
if (!findingsFile) { console.error('pin: --findings <sweep.json> is required'); process.exit(2); }
const all = JSON.parse(fs.readFileSync(findingsFile, 'utf8')).findings.filter((f) => f.kind === 'lost-name');
/* An optional sidecar is either read or refused: a file that was named and is not there is not the same
   as a sidecar that was never offered, and a null standing in for it is a measurement this check did not
   take. */
let prov = null;
if (provFile) {
  if (!fs.existsSync(provFile)) { console.error('pin: --provenance was given but there is no file at ' + provFile + ', so nothing was read from it'); process.exit(2); }
  prov = JSON.parse(fs.readFileSync(provFile, 'utf8'));
}
const today = new Date().toISOString().slice(0, 10);
const dirs = { PRISM: 'prism/desk-src/app/i18n', 'CORTEX desk': 'cortex/desk-src/app/i18n', 'CORTEX site': 'cortex/site-src/public/i18n', 'FORGE site': 'forge-site/i18n' };

let pinned = 0, fellBack = 0, failed = 0;
for (const f of all) {
  const dir = dirs[f.product];
  const file = path.join(dir, f.locale + '.json');
  if (!dir || !fs.existsSync(file)) { failed++; continue; }
  /* Two routes, because keeping a name is a property of the model, not of the request: the instruct model
     tends to translate a name it does not recognise, and m2m100 tends to leave it. The first answer that
     keeps every name verbatim wins; if neither does, the cell falls back to English. */
  let out = '';
  let keepsNames = false;
  for (const route of ['/translate-instruct', '/translate']) {
    const payload = route === '/translate' ? { strings: [f.key], source: 'en', target: f.locale } : { strings: [f.key], source: 'en', target: f.locale, model: 'llama', max_tokens: 320 };
    const r = await fetch('https://datum-tr.aethongroup.workers.dev' + route, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
      body: JSON.stringify(payload),
    });
    const j = await r.json().catch(() => ({}));
    const candidate = ((j.results || [])[0] || {}).out || '';
    if (candidate && f.lost.every((t) => candidate.includes(t))) { out = candidate; keepsNames = true; break; }
    if (!out) out = candidate;
  }
  const text = fs.readFileSync(file, 'utf8');
  const pack = JSON.parse(text);
  const old = pack[f.key];
  const next = keepsNames ? out : f.key;
  if (!keepsNames) fellBack++;
  else pinned++;
  console.log(`${keepsNames ? 'PINNED ' : 'ENGLISH'} ${f.product}/${f.locale} ${f.lost.join(',')} :: ${String(next).slice(0, 70)}`);
  if (!apply) continue;
  const frag = JSON.stringify(f.key) + ': ' + JSON.stringify(old);
  if (!text.includes(frag)) { console.log('  skip: the cell changed since the sweep'); continue; }
  fs.writeFileSync(file, text.replace(frag, JSON.stringify(f.key) + ': ' + JSON.stringify(next)));
  if (prov) {
    prov[f.locale] = prov[f.locale] || {};
    prov[f.locale][f.key] = keepsNames
      ? { source: 'machine', route: 'instruct', model: 'llama', pinned_names: f.lost, at: today }
      : { source: 'fallback', reason: 'the route could not keep ' + f.lost.join(', ') + ' verbatim, so the cell is the English source rather than a guess', at: today };
  }
}
if (prov && apply) fs.writeFileSync(provFile, JSON.stringify(prov, null, 1));
console.log(`\n${pinned} pinned, ${fellBack} fell back to English, ${failed} unreadable${apply ? '' : ' (dry run)'}`);
