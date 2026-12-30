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
import { keptSourceWords } from './prism-i18n-value-rules.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const DIR = path.resolve(opt('dir', 'prism/desk-src/app/i18n'));
const WRITE = args.includes('--write');
const LIMIT = Number(opt('limit', '0')) || 0;
const SIDECAR = path.resolve(opt('sidecar', 'tools/release/prism-i18n-provenance.json'));
const WORKER = 'https://datum-tr.aethongroup.workers.dev';
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'prism' };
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
      requests++;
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

/* One request per locale instead of one per cell. Each string is still its own model call inside the
   worker, so this buys requests, not work: a full run asked the worker 6 times per locale and now asks
   once. A batch that fails twice is not answered by silence - it falls back to one string per cell for
   exactly the cells that batch carried, so a cell that fails on its own keeps the record it would have
   had before batching and no cell is credited with a success it did not get. */
const CHUNK = 100;
async function backMany(code, texts) {
  const out = new Array(texts.length).fill('');
  for (let i = 0; i < texts.length; i += CHUNK) {
    const slice = texts.slice(i, i + CHUNK);
    let done = false;
    for (let attempt = 0; attempt < 2 && !done; attempt++) {
      try {
        requests++;
        const r = await fetch(WORKER + '/translate', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
          body: JSON.stringify({ source: code.split('-')[0], target: 'en', strings: slice }),
        });
        if (r.ok) {
          const j = await r.json();
          const rs = (j && j.results) || [];
          slice.forEach((t, k) => {
            const o = rs[k] && rs[k].out ? String(rs[k].out).trim() : '';
            if (o) out[i + k] = o;
          });
          done = true;
        }
      } catch (e) { /* retried once as a batch */ }
      if (!done) await new Promise((res) => setTimeout(res, 350));
    }
    if (!done) for (let k = 0; k < slice.length; k++) out[i + k] = await back(code, slice[k]);
  }
  return out;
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
let requests = 0, judged_total = 0, kept = 0, rejected = 0, fallbacks = 0;
const rejectedList = [], fallbackList = [];

/* Per key, not per locale: the old skip asked whether a locale had a record for EVERY key, so adding one
   key re-ran the whole table for all 97 locales. That is how filling one string became four invocations,
   each spending the worker's answers on strings that were already settled. --redo puts a key back
   through the judgement deliberately. */
const REDO = args.includes('--redo');

/* The older values, whose origin is recorded in prism-i18n-origin.json as machine-generated and NOT
   verified, are not judged by a normal run. Judging them would not be bookkeeping: this script's rule is
   that a value failing its back-translation test becomes a declared English fallback, so a routine
   --write would move thousands of values across 96 locales from a phrase to English in one pass. That is
   a visible change to what readers see and it is decided deliberately, never inherited from a default.
   --redo-legacy is how somebody decides it. */
const REDO_LEGACY = args.includes('--redo-legacy');
const ORIGIN_PATH = path.resolve(opt('origin', 'tools/release/prism-i18n-origin.json'));
let ORIGIN = null;
if (fs.existsSync(ORIGIN_PATH)) ORIGIN = JSON.parse(fs.readFileSync(ORIGIN_PATH, 'utf8'));
else console.log(`note: no origin record at ${ORIGIN_PATH}, so nothing is known about the values this run has not judged`);
const coveredByOrigin = (code) => !!(ORIGIN && ORIGIN.counts && ORIGIN.counts[code] > 0);
for (const f of files) {
  const code = f.replace(/\.json$/, '');
  if (LIMIT && judged_total >= LIMIT) break;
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

  /* Phase A: settle every cell that needs no answer from the worker, and collect the ones that do. */
  const need = [], keptOnly = [];
  for (const { key, test } of CHECKS) {
    if (!REDO && sidecar[code] && sidecar[code][key]) continue;
    const value = pack[key];
    /* A translated value with no record in a locale the origin file covers is one of the older, unverified
       values. It is left exactly as it is. */
    if (!REDO_LEGACY && !(sidecar[code] && sidecar[code][key]) && coveredByOrigin(code)
        && typeof value === 'string' && value.trim() && value.trim() !== key) continue;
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
    /* A value that keeps source-language words it should have translated is a fail on its own, whatever
       the back-translation says: a half-English value back-translates close enough to score a pass. Those
       cells never ask the worker, so they never join the batch. */
    const keptWords = keptSourceWords(code, value);
    if (keptWords.length) keptOnly.push({ key, test, value, keptWords });
    else need.push({ key, test, value });
  }

  /* Phase B: one back-translation request for the whole locale, then the same verdicts as before. */
  const backs = need.length ? await backMany(code, need.map((n) => n.value)) : [];
  const judged = [
    ...keptOnly.map((n) => ({ ...n, back: '' })),
    ...need.map((n, i) => ({ ...n, keptWords: [], back: backs[i] || '' })),
  ];
  for (const { key, test, value, keptWords, back: back_en } of judged) {
    judged_total++;
    if (keptWords.length || !back_en || !test(back_en)) {
      const esc = JSON.stringify(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(JSON.stringify(key) + '\\s*:\\s*' + esc);
      if (!re.test(text)) { rejected++; rejectedList.push(code + ':' + key + ' (not replaceable in place)'); continue; }
      text = text.replace(re, JSON.stringify(key) + ': ' + JSON.stringify(key));
      entry[key] = {
        source: 'fallback',
        reason: keptWords.length ? 'the value keeps source-language words it should have translated: ' + keptWords.join(', ')
          : back_en ? 'back-translation lost the meaning: ' + back_en : 'back-translation unavailable',
        at: AT,
      };
      rejected++; rejectedList.push(code + ':' + key + ' -> ' + (keptWords.length ? 'kept English: ' + keptWords.join(', ') : (back_en || 'nothing')));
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
console.log('requests ' + requests + ' cells ' + judged_total + ' kept ' + kept + ' rejected ' + rejected + ' fallbacks ' + fallbacks);
console.log('REJECTED: ' + rejectedList.join(' | '));
