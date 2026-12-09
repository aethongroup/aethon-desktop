const fs = require('fs'), vm = require('vm');
function norm(s) {
  return (s || '')
    .replace(/[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED\u0640\u06E0-\u06E4]/g, '')
    .replace(/[\u0671\u0622\u0623\u0625]/g, '\u0627')
    .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
    .replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
const SITE = '/downloads/mishkat/site';
const sb = { window: {} }; sb.window = sb; vm.createContext(sb);
vm.runInContext(fs.readFileSync(SITE + '/data/quran.js', 'utf8'), sb);
const ayahs = [];
for (let n = 1; n <= 114; n++) {
  const f = SITE + '/data/q/q-' + String(n).padStart(3, '0') + '.js';
  vm.runInContext(fs.readFileSync(f, 'utf8'), sb);
  const d = sb.MK_Q[n]; if (!d) continue;
  for (const v of d.ayahs) ayahs.push({ n, a: v.a, ar: norm(v.ar), en: v.en });
}
vm.runInContext(fs.readFileSync(SITE + '/data/adhkar.js', 'utf8'), sb);
const ADH = sb.MK_ADHKAR;
const targets = [];
for (const c of ADH.cats) for (const it of c.items) {
  const k = norm(it.t);
  if (/الكرسي|قل هو الله احد|قل اعوذ برب الفلق|قل اعوذ برب الناس|امن الرسول/.test(k)) targets.push({ c: c.id, k, it });
}
console.log('candidates', targets.length);
for (const t of targets.slice(0, 5)) {
  let best = null;
  for (const v of ayahs) {
    const i = t.k.indexOf(v.ar);
    if (i !== -1 && (!best || v.ar.length > best.v.ar.length)) best = { v, i };
  }
  console.log(t.c, '| len', t.k.length, '| best', best ? best.v.n + ':' + best.v.a + ' aylen ' + best.v.ar.length + ' at ' + best.i : 'NONE');
  if (best) console.log('   entry head:', t.k.slice(0, 60), '|| ayah head:', best.v.ar.slice(0, 60));
}
