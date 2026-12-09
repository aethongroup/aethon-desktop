/* Attach English to the adhkar cards, one record, one card.

   Order of precedence, per card:
   1. Pure Quran run -> Saheeh International, rebuilt per ayah from our own mushaf (data/q/*.js),
      with the ayah references under it. Unchanged from the reviewed version.
   2. The card's Arabic matches a hisnmuslim.com record exactly (ignoring only a leading basmala
      and a trailing repetition note) -> that record's English. Arabic untouched.
   3. The card's Arabic is a strict prefix of exactly one hisnmuslim.com record -> the card is
      completed to that record's full Arabic, and takes that record's English. No reference line,
      because hisnmuslim.com publishes none.
   4. Anything else -> Arabic only, no English.

   Nothing is translated, paraphrased or shortened by us; no translator is named. */
const fs = require('fs');
const vm = require('vm');

const SITE = '/downloads/mishkat/site';
const HM = '/tmp/hmch';
const IN = '/downloads/mishkat/ar-base/adhkar.js';
const OUT = '/downloads/mishkat/en-wip/adhkar.js';

function norm(s) {
  return (s || '')
    .replace(/[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED\u0640\u06E0-\u06E4]/g, '')
    .replace(/[\u06C0\u06C1\u06C2\u06BE]/g, '\u0647').replace(/[\u06CC\u06D2\u06D3]/g, '\u064A')
    .replace(/\u06A9/g, '\u0643').replace(/\u06C3/g, '\u0629')
    .replace(/[\u0671\u0622\u0623\u0625]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
    .replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
function norm2(s) { return norm(s).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim(); }
function skel(s) { return norm2(s).replace(/[\u0621\u0623\u0624\u0625\u0626\u0627\u0648\u064A]/g, '').replace(/\s+/g, ' ').trim(); }

const COUNT = /(سبع مرات|سبعا|ثلاث مرات|ثلاثا|مرتين|اربع مرات|خمس مرات|ست مرات|عشر مرات|عشرا|مائه مره|مره واحده|مره|اذا اصبح|اذا امسي)$/;
const BASMALA = /^بسم الله الرحمن الرحيم /;
function dhikrKey(k) { return k.replace(BASMALA, '').replace(COUNT, '').replace(/\s+/g, ' ').trim(); }

const records = [];
for (const f of fs.readdirSync(HM)) {
  if (f === '126.json') continue; /* their file has a broken key */
  let raw = fs.readFileSync(HM + '/' + f, 'utf8').replace(/^\uFEFF/, '');
  let d; try { d = JSON.parse(raw); } catch (e) { d = JSON.parse(raw.replace(/[\u0000-\u001F]/g, ' ')); }
  for (const title of Object.keys(d)) for (const it of d[title]) {
    const ar = (it.ARABIC_TEXT || '').trim();
    const en = (it.TRANSLATED_TEXT || '').trim();
    const k = dhikrKey(norm2(ar));
    if (!k || en.length < 15) continue;
    records.push({ ch: f.replace('.json', ''), id: it.ID, title, ar, en, k });
  }
}
const exactMap = new Map();
for (const r of records) if (!exactMap.has(r.k)) exactMap.set(r.k, r);

const sb = { window: {} }; sb.window = sb; vm.createContext(sb);
vm.runInContext(fs.readFileSync(SITE + '/data/quran.js', 'utf8'), sb);
const bySurah = [];
for (let n = 1; n <= 114; n++) {
  const f = SITE + '/data/q/q-' + String(n).padStart(3, '0') + '.js';
  if (!fs.existsSync(f)) continue;
  vm.runInContext(fs.readFileSync(f, 'utf8'), sb);
  const d = sb.MK_Q[n]; if (!d) continue;
  bySurah.push(d.ayahs.map(v => ({ n, a: v.a, sk: skel(v.ar), en: v.en || '' })));
}
function quranRun(keySk) {
  let best = null;
  for (const ay of bySurah) {
    for (let s = 0; s < ay.length; s++) {
      let joined = '';
      for (let k = s; k < ay.length && k < s + 10; k++) {
        joined = joined ? joined + ' ' + ay[k].sk : ay[k].sk;
        if (joined.length > keySk.length) break;
        if (keySk.indexOf(joined) !== -1) {
          const run = ay.slice(s, k + 1);
          const total = run.reduce((x, v) => x + v.sk.length, 0);
          if (!best || total > best.total) best = { run: run.slice(), total };
        }
      }
    }
    const hits = [];
    for (let k = 0; k < ay.length; k++) {
      const v = ay[k];
      if (v.sk.length < 90) continue;
      const head = v.sk.slice(0, 60), tail = v.sk.slice(-60);
      const i = keySk.indexOf(head);
      if (i === -1 || keySk.indexOf(tail, i + 40) === -1) continue;
      hits.push({ k, i, v });
    }
    for (let x = 0; x < hits.length; x++) {
      let run = [hits[x]], total = hits[x].v.sk.length;
      for (let y = x + 1; y < hits.length; y++) {
        if (hits[y].k !== run[run.length - 1].k + 1 || hits[y].i <= hits[y - 1].i) break;
        run.push(hits[y]); total += hits[y].v.sk.length;
      }
      if (!best || total > best.total) best = { run: run.map(r => r.v), total };
    }
  }
  return best;
}

vm.runInContext(fs.readFileSync(IN, 'utf8'), sb);
const ADH = sb.MK_ADHKAR;

const changed = [], ambiguous = [];
for (const cat of ADH.cats) {
  for (const it of cat.items) {
    const k = norm2(it.t), keySk = skel(it.t);
    const run = quranRun(keySk);
    const cov = run ? run.total / keySk.length : 0;
    if (run && cov >= 0.9 && run.run.every(v => v.en)) {
      it.en = run.run.map(v => v.en).join('\n');
      it.ensrc = 'Saheeh International';
      it.enq = run.run.map(v => v.n + ':' + v.a);
      continue;
    }
    const ex = exactMap.get(dhikrKey(k));
    if (ex) {
      it.en = ex.en; it.ensrc = 'hisnmuslim.com';
      delete it.enq;
      continue;
    }
    /* No completion pass. A card keeps its own Arabic and its own reference, or it stays Arabic
       only: a card with English and no reference line does not ship. */
    const cands = records.filter(r => r.k.length > k.length + 8 && r.k.startsWith(k));
    if (cands.length) ambiguous.push(cat.id + ' ' + k.slice(0, 50) + ' -> ' + cands.length);
    delete it.en; delete it.ensrc; delete it.enq;
  }
}

ADH.meta.enSources = 'English: hisnmuslim.com; Quranic passages: Saheeh International';
fs.writeFileSync(OUT, 'window.MK_ADHKAR=' + JSON.stringify(ADH) + ';');

const all = ADH.cats.flatMap(c => c.items);
console.log('entries', all.length,
  '| Saheeh', all.filter(i => i.enq).length,
  '| hisnmuslim.com', all.filter(i => i.en && !i.enq).length,
  '| Arabic only', all.filter(i => !i.en).length,
  '| completed from a published record', changed.length);
console.log('--- per section (items / with English / Arabic only) ---');
for (const c of ADH.cats) {
  const t = c.items.length, en = c.items.filter(i => i.en).length;
  const q = c.items.filter(i => i.enq).length;
  const comp = changed.filter(x => x.cat === c.id).length;
  console.log(c.id.padEnd(8), t, '| en', en, '| saheeh', q, '| completed', comp, '| arabic only', t - en);
}
console.log('--- ambiguous (left alone) ---', ambiguous.length);
console.log(ambiguous.slice(0, 10).join('\n'));
console.log('--- reference audit ---');
{
  const all = ADH.cats.flatMap(c => c.items);
  const withRef = all.filter(i => (i.s || '').trim()).length;
  const withEn = all.filter(i => i.en).length;
  const enNoRef = all.filter(i => i.en && !(i.s || '').trim());
  console.log('cards', all.length, '| cards with a reference', withRef, '| cards with English', withEn,
    '| English cards missing a reference', enNoRef.length);
  if (withRef !== all.length || enNoRef.length) { console.error('AUDIT FAILED'); process.exit(1); }
  console.log('audit: every card carries a reference, and every English card carries one too');
}
console.log('--- completed cards ---');
for (const x of changed) {
  console.log('[' + x.cat + '] rec ' + x.rec + ' | old: ' + norm2(x.was).slice(0, 60));
  console.log('     now: ' + norm2(x.now).slice(0, 90));
  console.log('     en : ' + x.en.slice(0, 90));
}
