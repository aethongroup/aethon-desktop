/* Deploy gate: every story's data is consistent and the displayed reference is
   computed from its own ayah list, never typed. Fails the deploy on any mismatch. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, 'data');
const files = fs.readdirSync(dir).filter(f => /^s-.*\.js$/.test(f)).sort();
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'story-meta.js'), 'utf8'), sandbox);
const META = sandbox.window.MK_META;
/* Every verse carries a recorded sha256 of its Arabic text, made by build_verse_prov.py from the
   source. Recomputed here, so a verse cannot be edited by hand without the deploy failing: a verse
   that came from a source is reproducible, a verse someone typed is a claim.
   Scope: labels and notes are not hashed; only ayah text is. Prose is written by a person and read
   by a person, scripture is the thing that cannot be edited by hand - so a green gate is not a
   statement that nothing in a story file changed. */
const crypto = require('crypto');
const PROV = JSON.parse(fs.readFileSync(path.join(dir, 'verse-hashes.json'), 'utf8')).v;
let provFail = 0;
let fail = 0, ok = 0, totalAyah = 0;

/* The story set is pinned. A builder that quietly produces a subset - build_site.py emits 43 of
   the 68 - would otherwise upload a site that looks fine and is a third smaller. Every story that
   is in the index must have its file, and the set must be exactly this one. Adding a story means
   adding its id here, in the same commit as the story. */
const REQUIRED_STORY_IDS = ["ad-ahqaf", "adam", "ahl-qarya", "ajl", "al-ghar", "alladhina-kharaju", "alyasa", "ashab-jannah", "aykah", "ayyub", "badr", "baqara", "dawud", "dawud-sulayman-harth", "dhul-kifl", "dhul-qarnayn", "fath-makkah", "fil", "harun", "harut-marut", "hawariyyun", "hud", "hunayn", "ibrahim", "ibrahim-abih", "ibrahim-birds", "ibrahim-guests", "ibrahim-sacrifice", "ibrahim-stars", "idris", "ilyas", "imran", "isa", "ishaq", "ismail", "kahf", "khandaq", "luqman", "lut", "maidah", "muhammad", "mumin-al-firawn", "musa-egypt", "musa-firawn-dhukhan", "musa-khidr", "musa-miqat", "musa-return", "musa-saharah", "nimrud", "nuh", "qabil-habil", "qarun", "qaryah-marr", "saba", "sabt", "salih", "shuayb", "sulayman", "talut", "thamud-shams", "two-gardens", "uhud", "ukhdud", "yahya", "yaqub", "yunus", "yusuf", "zakariya"];
const store = new Map();
const seen = new Set();
if (fs.existsSync(path.join(__dirname, 'audio'))) {
  console.log('FAIL tree carries audio/: recitation is streamed from everyayah.com, bundled mp3s have no licence');
  fail++;
}
for (const f of files) {
  const id = f.slice(2, -3);
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  const at = src.indexOf('={');
  let st;
  try { st = JSON.parse(src.slice(at + 1).replace(/;\s*$/, '')); }
  catch (e) { console.log('FAIL ' + id + ': story json does not parse (' + e.message + ')'); fail++; continue; }
  const bad = [];
  if (st.id !== id) bad.push('id field ' + st.id + ' != filename ' + id);
  if (seen.has(st.id)) bad.push('duplicate story id');
  seen.add(st.id); store.set(st.id, st);
  // independent walk of the ayah list
  const perSurah = new Map(), order = [];
  let n = 0, secs = 0;
  for (const sc of st.scenes || []) {
    if (!sc.label || !sc.label.ar || !sc.label.en) bad.push('scene without a bilingual label');
    if (!sc.note || !sc.note.ar || !sc.note.en) bad.push('scene without a bilingual note');
    for (const a of sc.ayahs || []) {
      n++; secs += (+a.d || 0);
      if (!a.ar || !a.t || !a.en) bad.push('ayah ' + a.k + ':' + a.a + ' missing text/tafsir/translation');
      {
        const key = a.k + ':' + a.a;
        const h = crypto.createHash('sha256').update(a.ar || '', 'utf8').digest('hex');
        if (!PROV[key]) { bad.push('ayah ' + key + ' has no recorded source hash'); provFail++; }
        else if (PROV[key] !== h) { bad.push('ayah ' + key + ' does not match its recorded source hash (edited by hand?)'); provFail++; }
      }
      if (!(a.d > 0)) bad.push('ayah ' + a.k + ':' + a.a + ' has no audio duration');
      if (!(a.k >= 1 && a.k <= 114 && a.a >= 1)) bad.push('ayah ' + a.k + ':' + a.a + ' is not a valid surah:ayah reference');
      if (!perSurah.has(a.k)) { perSurah.set(a.k, { min: a.a, max: a.a, c: 0, list: [] }); order.push(a.k); }
      const e = perSurah.get(a.k);
      if (a.a < e.min) e.min = a.a;
      if (a.a > e.max) e.max = a.a;
      e.list.push(a.a);
      e.c++;
    }
  }
  if (n === 0) bad.push('story has no ayahs');
  if (st.ayahCount !== n) bad.push('ayahCount ' + st.ayahCount + ' != ayahs in list ' + n);
  if (Math.abs((+st.seconds || 0) - secs) > 0.6) bad.push('seconds ' + st.seconds + ' != sum of ayah durations ' + secs.toFixed(1));
  for (const s of st.surahs || []) {
    const e = perSurah.get(s.n);
    if (!e) { bad.push('surah ' + s.n + ' listed but has no ayahs'); continue; }
    if (s.count !== e.c) bad.push('surah ' + s.n + ' count ' + s.count + ' != ayahs ' + e.c);
  }
  for (const k of order) if (!(st.surahs || []).some(s => s.n === k)) bad.push('ayahs in surah ' + k + ' not listed in surahs');
  // the displayed reference, computed by the same file the app uses, must equal the list
  const expected = order.map(k => { const e = perSurah.get(k); return { k, min: e.min, max: e.max, segs: META.runs(e.list) }; });
  const shown = META.ranges(st);
  if (shown.length !== expected.length) bad.push('shown ranges ' + shown.length + ' != surahs in list ' + expected.length);
  shown.forEach((s, i) => {
    const e = expected[i] || {};
    if (s.k !== e.k || s.min !== e.min || s.max !== e.max) bad.push('shown range ' + s.k + ':' + s.min + '-' + s.max + ' != list ' + e.k + ':' + e.min + '-' + e.max);
    if (JSON.stringify(s.segs) !== JSON.stringify(e.segs)) bad.push('shown groups ' + JSON.stringify(s.segs) + ' != list ' + JSON.stringify(e.segs));
  });
  const label = META.rangeLabel(st, 'ar');
  const want = expected.map(e => { const s = (st.surahs || []).filter(x => x.n === e.k)[0]; return s.ar + ' ' + META.segText(e, 'ar'); }).join(' · ');
  if (label !== want) bad.push('card label "' + label + '" != "' + want + '"');
  if (META.count(st) !== n) bad.push('META.count ' + META.count(st) + ' != ' + n);
  totalAyah += n;
  if (bad.length) { console.log('FAIL ' + id + ': ' + bad.join('; ')); fail++; }
  else { ok++; console.log('ok   ' + id.padEnd(18) + ' ' + String(n).padStart(3) + ' ayah  ' + label); }
}
console.log('stories ' + files.length + ' | pass ' + ok + ' | fail ' + fail + ' | ayahs ' + totalAyah);
/* the index summary the card renders from must agree with the story file */
const idxRaw = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
const idxJson = JSON.parse(idxRaw.slice(idxRaw.indexOf('{'), idxRaw.lastIndexOf('}') + 1));
let idxFail = 0;
for (const e of idxJson.stories) {
  const st = store.get(e.id);
  if (!st) { console.log('FAIL index entry ' + e.id + ' has no story file'); idxFail++; continue; }
  const want = META.ranges(st), got = META.ranges(e);
  const a = JSON.stringify(want.map(x => [x.k, x.min, x.max, x.count, x.segs]));
  const b = JSON.stringify(got.map(x => [x.k, x.min, x.max, x.count, x.segs]));
  if (a !== b) { console.log('FAIL index ranges for ' + e.id + ': card ' + b + ' != story ' + a); idxFail++; }
  if (META.rangeLabel(e, 'ar') !== META.rangeLabel(st, 'ar')) { console.log('FAIL index label for ' + e.id); idxFail++; }
  if (e.ayahCount !== META.count(st)) { console.log('FAIL index ayahCount for ' + e.id); idxFail++; }
}
if (idxJson.stories.length !== files.length) { console.log('FAIL index has ' + idxJson.stories.length + ' stories, files ' + files.length); idxFail++; }
{
  const have = new Set(idxJson.stories.map(e => e.id));
  const want = new Set(REQUIRED_STORY_IDS);
  const missing = [...want].filter(x => !have.has(x));
  const extra = [...have].filter(x => !want.has(x));
  if (missing.length) { console.log('FAIL ' + missing.length + ' story id(s) in the pinned set are missing from the index: ' + missing.join(', ')); idxFail++; }
  if (extra.length) { console.log('FAIL ' + extra.length + ' story id(s) in the index are not in the pinned set: ' + extra.join(', ')); idxFail++; }
  if (files.length !== want.size) { console.log('FAIL ' + files.length + ' story files on disk, pinned set is ' + want.size); idxFail++; }
  for (const id of want) if (!store.has(id)) { console.log('FAIL pinned story ' + id + ' has no story file'); idxFail++; }
}
if (idxFail) { console.log('INDEX GATE FAILED'); process.exit(1); }
console.log('index summary matches all ' + idxJson.stories.length + ' story files');
if (fail) { console.log('STORY GATE FAILED'); process.exit(1); }
