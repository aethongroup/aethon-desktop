#!/usr/bin/env node
/* Fill the keys a pack is missing, and touch nothing else.
 *
 * tools/i18n.mjs builds a pack from scratch (--only-missing skips a language that already has a
 * file). That is the wrong tool for adding a screen to a product that already ships 97 packs: it
 * would rebuild every translation, and it would overwrite the packs a person wrote by hand.
 *
 *   node tools/i18n-fill.mjs                 fill every pack that is short of keys
 *   node tools/i18n-fill.mjs --keep ar,en    never write these (hand-written packs)
 *   node tools/i18n-fill.mjs --dry           say what would change, write nothing
 *
 * New strings only. An existing string is never retranslated, so a pack keeps whatever it already
 * says. Verify afterwards with: node tools/i18n.mjs --check-only
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const PAGE = path.join(ROOT, 'page');
const I18N = path.join(PAGE, 'i18n');
const argOf = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes('--' + n);

function englishKeys() {
  const src = fs.readFileSync(path.join(PAGE, 'ferry.js'), 'utf8');
  const start = src.indexOf('var EN = {');
  if (start < 0) throw new Error('ferry.js has no EN table');
  let i = src.indexOf('{', start), depth = 0, end = -1;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') { depth--; if (!depth) { end = j + 1; break; } }
  }
  const block = src.slice(i, end), out = {};
  const re = /^\s{4}([A-Za-z_][\w]*)\s*:\s*'((?:[^'\\]|\\.)*)'/gm;
  let m;
  while ((m = re.exec(block))) out[m[1]] = m[2].replace(/\\'/g, "'");
  return out;
}

async function translate(texts, target) {
  const body = new URLSearchParams();
  body.set('client', 'gtx'); body.set('sl', 'en'); body.set('tl', target); body.set('dt', 't');
  body.set('q', texts.join('\n'));
  const res = await fetch('https://translate.googleapis.com/translate_a/single', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: body.toString()
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  const joined = (data[0] || []).map((s) => (s && s[0]) || '').join('');
  const lines = joined.split('\n');
  if (lines.length === texts.length) return lines;
  const out = [];
  for (const t of texts) {
    const one = new URLSearchParams();
    one.set('client', 'gtx'); one.set('sl', 'en'); one.set('tl', target); one.set('dt', 't'); one.set('q', t);
    const r = await fetch('https://translate.googleapis.com/translate_a/single', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: one.toString()
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    out.push((d[0] || []).map((s) => (s && s[0]) || '').join('').replace(/\n/g, ' '));
  }
  return out;
}

const keep = new Set(('en,' + argOf('keep', '')).split(',').filter(Boolean));
const limit = parseInt(argOf('limit', '0'), 10);
const dry = has('dry');
const en = englishKeys();
const files = fs.readdirSync(I18N).filter((f) => f.endsWith('.json') && f !== 'index.json').sort();
let filled = 0, skipped = 0, failed = 0, done = 0;

for (const f of files) {
  const code = f.replace(/\.json$/, '');
  if (keep.has(code)) { skipped++; continue; }
  const file = path.join(I18N, f);
  const pack = JSON.parse(fs.readFileSync(file, 'utf8'));
  const missing = Object.keys(en).filter((k) => !pack[k]);
  if (!missing.length) continue;
  if (limit > 0 && done >= limit) { skipped++; continue; }
  done++;
  if (dry) { console.log(code + ': would fill ' + missing.length + ' (' + missing.slice(0, 3).join(',') + ')'); filled++; continue; }
  try {
    const texts = missing.map((k) => en[k]);
    const got = await translate(texts, code);
    if (!got || got.length !== texts.length) throw new Error('short answer');
    for (let i = 0; i < missing.length; i++) pack[missing[i]] = String(got[i] || '').trim();
    fs.writeFileSync(file, JSON.stringify(pack, null, 1) + '\n');
    console.log(code + ': filled ' + missing.length);
    filled++;
  } catch (e) {
    if (/429/.test(String(e.message))) { console.log(code + ': rate limited, left for the next run'); await new Promise((r) => setTimeout(r, 12000)); }
    else { console.log(code + ': FAILED ' + e.message); failed++; }
  }
  await new Promise((r) => setTimeout(r, 2200));
}
console.log('\npacks filled ' + filled + ', kept ' + skipped + ', failed ' + failed);
process.exit(failed ? 1 : 0);
