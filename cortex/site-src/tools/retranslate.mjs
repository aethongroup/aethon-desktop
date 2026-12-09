// Fill the untranslated strings for one language from the English source, then let the guards decide.
// Nothing is invented here: the text comes from the same batch endpoint the dictionaries were built
// with, and the wrong-script guard runs immediately after so a bad batch cannot land quietly.
import { readFileSync, writeFileSync } from 'node:fs';
const [code, limitArg] = process.argv.slice(2);
const limit = +(limitArg || 999);
const base = JSON.parse(readFileSync('tools/untranslated-baseline.json', 'utf8'));
const keys = (base[code] || []).slice(0, limit);
if (!keys.length) { console.log(`${code}: nothing on the baseline`); process.exit(0); }
const file = `public/i18n/${code}.json`;
const dict = JSON.parse(readFileSync(file, 'utf8'));
const batch = 40; let done = 0, failed = 0;
for (let i = 0; i < keys.length; i += batch) {
  const chunk = keys.slice(i, i + batch);
  const params = new URLSearchParams();
  for (const t of chunk) params.append('q', t);
  const url = 'https://translate.googleapis.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=' + encodeURIComponent(code);
  let out = null;
  for (let a = 0; a < 3 && !out; a++) {
    try {
      const r = await fetch(url, { method: 'POST', body: params });
      const d = await r.json();
      if (Array.isArray(d) && d.length === chunk.length) out = d;
    } catch { await new Promise(r => setTimeout(r, 600)); }
  }
  if (!out) { failed += chunk.length; continue; }
  chunk.forEach((k, j) => {
    const v = typeof out[j] === 'string' ? out[j].trim() : '';
    if (v && v !== k) { dict[k] = v; done++; }
  });
}
writeFileSync(file, JSON.stringify(dict, null, 1));
console.log(`${code}: translated ${done}/${keys.length}${failed ? `, ${failed} failed` : ''}`);
