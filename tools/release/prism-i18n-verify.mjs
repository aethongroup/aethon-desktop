#!/usr/bin/env node
/* Verify the machine-filled PRISM strings, and fall back to English where a value cannot be trusted.
 *
 * A script check is not enough. m2m100 returned "PRISM இல் பதிவிறக்கம்" (download in PRISM) for
 * "PRISM was updated" in Tamil, and "PRISM איז אַדמיניטעט" (PRISM is adminned) in Yiddish: both are in
 * the right script and both say the wrong thing. So every value is translated back to English with the
 * same model and must still be about the same thing before it may stay. The test is a content-word test
 * per source string (CHECKS below), not a similarity score, because the question is narrow.
 *
 * What cannot be verified does not ship as a translation. A value that fails, and a string the model
 * will not produce at all, is replaced by the English string and recorded in the sidecar as a declared
 * fallback with the reason. tools/release/i18n_served_gate.mjs reads that sidecar, so a fallback is
 * counted and named in the release rather than hidden inside a pack that looks complete.
 *
 *   node tools/release/prism-i18n-verify.mjs [--dir ...] [--sidecar ...] [--write] [--limit N]
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const DIR = path.resolve(opt('dir', 'prism/desk-src/app/i18n'));
const WRITE = args.includes('--write');
const LIMIT = Number(opt('limit', '0')) || 0;
const SIDECAR = path.resolve(opt('sidecar', 'tools/release/prism-i18n-provenance.json'));
const WORKER = 'https://datum-tr.aethongroup.workers.dev';
const UA = 'aethon-translate-client/1.0 (+https://aethongroup.com)';
const AT = '2026-12-09';

/* One entry per filled string: the English source, and what a back-translation has to still mention.
   Each test names the words it accepts, so a reader can argue with the test rather than with a score. */
const CHECKS = [
  { key: 'PRISM was updated',
    test: (t) => /updat|refresh|latest|new version|upgrad|actualiz|aktualis|mise a jour|aggiorn|obnov|تحديث|עדכון|更新|갱신|อัปเดต|guncell|atualiz|nauj|atnauj|yangilandi/i.test(t) },
  { key: 'Language pack unavailable, showing English',
    test: (t) => ['language', 'pack', 'unavail', 'not avail', 'english', 'show', 'display', 'missing']
      .filter((w) => t.toLowerCase().includes(w)).length >= 2 },
  { key: 'Image',
    /* A media tile's label. The value may be a short word or an abbreviation, so the test accepts any of
       the words a back-translation of "image" lands on, in the scripts the packs use. */
    test: (t) => /imag|photo|picture|bild|imagen|immagine|obraz|изображ|תמונה|صورة|תמונה|画像|이미지|รูป|gambar|afbeelding|billede|kuva/i.test(t) },
  { key: 'Sample photo',
    /* The seeded sample's label. It has to still be about a photo or a sample when it comes back. */
    test: (t) => /sample|example|demo|photo|image|picture|bild|foto|صورة|תמונה|画像|이미지|fotografia|фото/i.test(t) },
  { key: 'Follow the phone',
    /* The picker's first row: the app takes its language from the device instead of a stored choice.
       A back-translation has to still be about the phone (or the device) and about following it; a value
       that comes back as "three phones" - which is what m2m100 gives for Cebuano - is about neither. */
    test: (t) => /phone|telephon|mobile|cell|device|handset|t[ée]l[ée]|telefon/i.test(t) && /follow|track|watch|use|according|same|language|set|choos|match|pick/i.test(t) },
  { key: 'Sample failed: ',
    test: (t) => /sample|example|demo/i.test(t) && /fail|error|not work|could not|unsuccess/i.test(t) },
];

async function back(code, text) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(WORKER + '/translate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
        body: JSON.stringify({ source: code.split('-')[0], target: 'en', strings: [text] }),
      });
      if (r.ok) {
        const j = await r.json();
        const out = j && j.results && j.results[0] && j.results[0].out ? String(j.results[0].out).trim() : '';
        if (out) return out;
      }
    } catch (e) { /* retried once */ }
    await new Promise((res) => setTimeout(res, 350));
  }
  return '';
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'index.json' && f !== 'en.json').sort();
/* The sidecar is what turns a provenance claim into a record: per locale, per exact string, which route
   produced the value, which model, and when. A run that cannot read it has not checked the thing it
   reports on, so it stops and names the path it looked for instead of substituting an empty object that
   makes every locale look unchecked-but-fine. The one run allowed to start without it is --write, which
   is the run that creates it, and even that says so out loud. */
let sidecar;
if (fs.existsSync(SIDECAR)) sidecar = JSON.parse(fs.readFileSync(SIDECAR, 'utf8'));
else if (WRITE) { sidecar = {}; console.log(`note: no sidecar at ${SIDECAR} yet; this --write run creates it`); }
else {
  console.error(`FAIL: the i18n provenance sidecar was not read: ${SIDECAR} does not exist, so this run would have reported on provenance it never read`);
  process.exit(1);
}
const save = () => { if (WRITE) fs.writeFileSync(SIDECAR, JSON.stringify(sidecar, null, 1) + '\n'); };
let requests = 0, kept = 0, rejected = 0, fallbacks = 0;
const rejectedList = [], fallbackList = [];

/* Per key, not per locale: the old skip asked whether a locale had a record for EVERY key, so adding one
   key re-ran the whole table for all 97 locales. That is how filling one string became four invocations,
   each spending the worker's answers on strings that were already settled. --redo puts a key back
   through the judgement deliberately. */
const REDO = args.includes('--redo');
for (const f of files) {
  const code = f.replace(/\.json$/, '');
  if (LIMIT && requests >= LIMIT) break;
  const file = path.join(DIR, f);
  let text = fs.readFileSync(file, 'utf8');
  const pack = JSON.parse(text);
  const entry = {};

  /* A JSON pack is written by text insertion at the last brace and by exact key/value replacement,
     never by re-serialising the object: re-serialising would rewrite every escape in the file. */
  const insert = (key) => {
    const close = text.lastIndexOf('}');
    const at = text.slice(0, close).replace(/\s*$/, '');
    text = at + (at.endsWith(',') ? '\n' : ',\n') + JSON.stringify(key) + ': ' + JSON.stringify(key) + '\n' + text.slice(close);
  };

  for (const { key, test } of CHECKS) {
    if (!REDO && sidecar[code] && sidecar[code][key]) continue;
    const value = pack[key];
    if (!(typeof value === 'string' && value.trim())) {
      entry[key] = { source: 'fallback', reason: 'the model produced no value for this locale', at: AT };
      insert(key); fallbacks++; fallbackList.push(code + ':' + key);
      continue;
    }
    if (value === key) {
      entry[key] = { source: 'fallback', reason: 'declared fallback', at: AT };
      fallbacks++; fallbackList.push(code + ':' + key);
      continue;
    }
    requests++;
    const back_en = await back(code, value);
    if (!back_en || !test(back_en)) {
      const esc = JSON.stringify(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(JSON.stringify(key) + '\\s*:\\s*' + esc);
      if (!re.test(text)) { rejected++; rejectedList.push(code + ':' + key + ' (not replaceable in place)'); continue; }
      text = text.replace(re, JSON.stringify(key) + ': ' + JSON.stringify(key));
      entry[key] = { source: 'fallback', reason: back_en ? 'back-translation lost the meaning: ' + back_en : 'back-translation unavailable', at: AT };
      rejected++; rejectedList.push(code + ':' + key + ' -> ' + (back_en || 'nothing'));
      fallbacks++; fallbackList.push(code + ':' + key);
      continue;
    }
    entry[key] = { source: 'machine', route: 'm2m', model: '@cf/meta/m2m100-1.2b', back_translation: back_en, at: AT };
    kept++;
  }
  sidecar[code] = { ...(sidecar[code] || {}), ...entry };
  if (WRITE) { fs.writeFileSync(file, text); save(); }
  console.log(code.padEnd(6) + ' kept=' + kept + ' rejected=' + rejected + ' fallback=' + fallbacks);
}

if (WRITE) save();
console.log('requests ' + requests + ' kept ' + kept + ' rejected ' + rejected + ' fallbacks ' + fallbacks);
console.log('REJECTED: ' + rejectedList.join(' | '));
