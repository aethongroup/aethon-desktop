const fs = require('fs');
const vm = require('vm');
const SITE = '/downloads/mishkat/site';
const SRC = '/downloads/mishkat/data-src';
function norm(s) {
  return (s || '').replace(/[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED\u0640\u06E0-\u06E4]/g, '')
    .replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
const enMap = new Map();
const seenEn = JSON.parse(fs.readFileSync(SRC + '/adhkar-morning-evening-seen.json', 'utf8').replace(/^\uFEFF/, ''));
for (const r of seenEn) if (r.translation && r.content) enMap.set(norm(r.content), r.translation.trim());
const h3 = JSON.parse(fs.readFileSync(SRC + '/duas-hisnulmuslim-sehal.json', 'utf8').replace(/^\uFEFF/, '')).segments;
for (const seg of h3) for (const c of seg.categories) for (const t of c.titles) for (const d of t.duas)
  if (d.translation && d.arabic && !enMap.has(norm(d.arabic))) enMap.set(norm(d.arabic), d.translation.trim());

const sb = { window: {} }; sb.window = sb; vm.createContext(sb);
vm.runInContext(fs.readFileSync(SITE + '/data/adhkar.js', 'utf8'), sb);
const ADH = sb.MK_ADHKAR;

const keys = [...enMap.keys()];
let miss = 0, near = 0;
for (const cat of ADH.cats) for (const it of cat.items) {
  const k = norm(it.t);
  if (enMap.has(k)) continue;
  miss++;
  /* nearest key by shared prefix */
  let best = null, bestLen = 0;
  for (const kk of keys) {
    let i = 0;
    while (i < Math.min(k.length, kk.length) && k[i] === kk[i]) i++;
    if (i > bestLen) { bestLen = i; best = kk; }
  }
  if (bestLen > 40) { near++; if (near <= 12) console.log('NEAR', bestLen, '|', k.slice(0, 45), '||', best.slice(0, 45)); }
  else if (miss <= 12) console.log('MISS', cat.id, '|', k.slice(0, 60));
}
console.log('unmatched', miss, 'near-matches', near, 'map size', enMap.size);
