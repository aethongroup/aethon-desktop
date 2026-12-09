// Mechanical pass: re-translate only the strings where an own product or brand name was translated away,
// with the names protected (translate="no"). Writes no words of any language itself. Resumable and idempotent.
import { readFileSync, writeFileSync, readdirSync } from 'fs';
const NAMES = ['Visual Studio', 'Developer Studio', 'CORTEX', 'DATUM', 'AETHON', 'LUCID', 'PRISM', 'EON', 'SENTRIX', 'FORGE', 'REDLINE', 'ORION', 'REGEN'];
const SKIP = new Set(['en', 'ar', 'ha', 'ig', 'index', 'notice']);
const budget = (+process.argv[2] || 90) * 1000, t0 = Date.now();
const re = n => new RegExp('(?<![A-Za-z])' + n + '(?![A-Za-z])', 'i');
// value side: name may carry a short grammatical affix
const reV = n => new RegExp('(?<![A-Za-z])' + n + "(?:[\\w'\u2019]{1,4})?(?![A-Za-z])", 'i');
const PH = /\$\{[^}]*\}|\{\w+\}|%[sd]/g;
const dec = s => s.replace(/<\/?span[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const langs = readdirSync('public/i18n').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(l => !SKIP.has(l));
const src = JSON.parse(readFileSync('i18n-src.json', 'utf8'));
let fixed = 0, kept = 0, remaining = 0;
for (const l of langs) {
  if (Date.now() - t0 > budget) { remaining++; continue; }
  const f = `public/i18n/${l}.json`; const d = JSON.parse(readFileSync(f, 'utf8'));
  const todo = src.filter(k => d[k] && NAMES.some(n => re(n).test(k) && !reV(n).test(d[k])));
  if (!todo.length) continue;
  for (let i = 0; i < todo.length; i += 25) {
    const batch = todo.slice(i, i + 25);
    const p = new URLSearchParams();
    for (const k of batch) p.append('q', k.replace(/cortex\s*:\s*\/{1,2}/gi, 'cortex://').replace(/(cortex:\/\/|Visual Studio|Developer Studio|CORTEX|DATUM|AETHON|LUCID|PRISM|EON|SENTRIX|FORGE|REDLINE|ORION|REGEN)/gi, '<span translate="no" class="notranslate">$1</span>'));
    p.append('format', 'html');
    let out = null;
    for (let a = 0; a < 3 && !out; a++) {
      try { const r = await fetch('https://translate.googleapis.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=' + encodeURIComponent(l), { method: 'POST', body: p }); if (r.ok) { const j = await r.json(); if (Array.isArray(j) && j.length === batch.length) out = j; } } catch {}
      if (!out) await new Promise(r => setTimeout(r, 800));
    }
    if (!out) { remaining++; continue; }
    batch.forEach((k, j) => {
      const v = dec(typeof out[j] === 'string' ? out[j] : '');
      const ok = v && (!/cortex:\/\//i.test(k) || v.includes('cortex://')) && NAMES.every(n => !re(n).test(k) || reV(n).test(v)) && JSON.stringify(k.match(PH)) === JSON.stringify(v.match(PH));
      if (ok) { d[k] = v; fixed++; } else kept++;
    });
  }
  writeFileSync(f, JSON.stringify(d, null, 0).replace(/^\{/, "{\n").replace(/","/g, "\",\n\""));
}
console.log(JSON.stringify({ fixed, kept, langsLeftOrFailed: remaining }));
