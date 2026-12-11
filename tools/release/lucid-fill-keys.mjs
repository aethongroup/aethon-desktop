#!/usr/bin/env node
/* Fill named keys into LUCID's .js packs through the datum-tr worker, one locale per request.
 *
 * Written for the 7 labels that used to be hardcoded Arabic in lucid-extras.js: they are keys in
 * LUCID_SRC now, so every pack has to carry them or the served-i18n gate fails - which is the gate
 * doing its job, not a reason to keep the literals.
 *
 * Resumable: a key a pack already has is never replaced, so running it again fills only what is
 * missing. A reply that is empty, identical to the English, or in the wrong script for the locale is
 * refused rather than written.
 *
 *   node tools/release/lucid-fill-keys.mjs --dir lucid-web/i18n --keys-file /tmp/keys.json [--limit 20]
 */
import fs from 'node:fs';
import { resolveRoute } from './i18n_route.mjs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const has = (k) => args.includes('--' + k);
const DIR = opt('dir', 'lucid-web/i18n');
const KEYS = JSON.parse(fs.readFileSync(opt('keys-file', '/tmp/keys.json'), 'utf8'));
const LIMIT = Number(opt('limit', '0')) || 0;
/* Which locales this run may touch, and what code the route is asked for when it is not the pack's own.
   A pack code and a route code are different vocabularies: m2m100 has `tl` for fil-PH and `no` for
   nb-NO, and asking it for `fil` or `nb` returns a refusal that would leave the pack English for no
   reason. The map is given explicitly rather than guessed from a table, and the reason goes in the
   commit, because a mapping is a claim that two codes name the same language. */
const ONLY = (opt('locales', '') || '').split(',').map(x => x.trim()).filter(Boolean);
const CODE_MAP = Object.fromEntries((opt('code-map', '') || '').split(',').filter(Boolean)
  .map(pair => { const [from, to] = pair.split(':'); return [from.trim(), to.trim()]; }));
const DRY = has('dry-run');
const targetFor = (code) => CODE_MAP[code] || code.split('-')[0];
/* Pack format. LUCID's packs are .js files wrapping a window.LUCIDTR object; PRISM's are plain JSON
   objects keyed by the English source string. --ext json reads and writes that shape instead, and the
   checks below (empty, identical to the English, wrong script for the locale) are the same ones: they
   are the reason this script is worth reusing rather than writing a second one. */
const EXT = String(opt('ext', 'js')).replace(/^\./, '');
/* The instruct route refuses some short labels outright (it returns nothing for them). The m2m route
   has no such gate, so it is a second attempt for exactly those keys, not a replacement: the script
   and identical-answer checks below still decide what gets written. */
/* The default route lives in i18n_route.mjs: m2m100 unless the run asks for instruct by name. */
const ROUTE = resolveRoute(opt('route')).key;
const UA = 'aethon-translate-client/1.0 (+https://aethongroup.com)';
/* The instruct route refuses some short labels outright (it returns nothing for them). The m2m route
   has no such gate, so it is the second attempt for exactly those keys, not a replacement: the same
   script and identical-answer checks below still decide what gets written. */

const SCRIPTS = {
  ar: /[\u0600-\u06FF]/, fa: /[\u0600-\u06FF]/, ur: /[\u0600-\u06FF]/, ps: /[\u0600-\u06FF]/, sd: /[\u0600-\u06FF]/,
  he: /[\u0590-\u05FF]/, ru: /[\u0400-\u04FF]/, uk: /[\u0400-\u04FF]/, bg: /[\u0400-\u04FF]/, sr: /[\u0400-\u04FF]/,
  mk: /[\u0400-\u04FF]/, be: /[\u0400-\u04FF]/, kk: /[\u0400-\u04FF]/, ky: /[\u0400-\u04FF]/, tg: /[\u0400-\u04FF]/,
  mn: /[\u0400-\u04FF]/, el: /[\u0370-\u03FF]/, hy: /[\u0530-\u058F]/, ka: /[\u10A0-\u10FF]/, am: /[\u1200-\u137F]/,
  hi: /[\u0900-\u097F]/, mr: /[\u0900-\u097F]/, ne: /[\u0900-\u097F]/, bn: /[\u0980-\u09FF]/, gu: /[\u0A80-\u0AFF]/,
  pa: /[\u0A00-\u0A7F]/, ta: /[\u0B80-\u0BFF]/, te: /[\u0C00-\u0C7F]/, kn: /[\u0C80-\u0CFF]/, ml: /[\u0D00-\u0D7F]/,
  si: /[\u0D80-\u0DFF]/, th: /[\u0E00-\u0E7F]/, lo: /[\u0E80-\u0EFF]/, my: /[\u1000-\u109F\uAA60-\uAA7F]/,
  km: /[\u1780-\u17FF]/, ja: /[\u3040-\u30FF\u4E00-\u9FFF]/, zh: /[\u4E00-\u9FFF]/, ko: /[\uAC00-\uD7AF\u1100-\u11FF]/,
};

function parsePack(file) {
  const src = fs.readFileSync(file, 'utf8');
  const start = src.indexOf('{', src.indexOf('window.LUCIDTR['));
  const end = src.lastIndexOf('}');
  const body = src.slice(start + 1, end);
  const map = new Map();
  const re = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(body))) map.set(JSON.parse('"' + m[1] + '"'), JSON.parse('"' + m[2] + '"'));
  return { src, start, end, map, file };
}

/* A JSON pack is read with JSON.parse so a malformed file is refused before anything is written, but it
   is written by text insertion at the last '}', the same way the .js packs are: re-serialising the object
   would rewrite every escape in the file and turn a three-string fill into a 580-line diff. */
function parseJsonPack(file) {
  const src = fs.readFileSync(file, 'utf8');
  const end = src.lastIndexOf('}');
  if (end < 0) throw new Error('no closing brace');
  const obj = JSON.parse(src);
  return { src, start: 0, end, map: new Map(Object.entries(obj)), file };
}

const files = fs.readdirSync(DIR).filter(f => f.endsWith('.' + EXT)).sort();
let done = 0, calls = 0;
for (const f of files) {
  if (LIMIT && calls >= LIMIT) break;
  const code = f.slice(0, -(EXT.length + 1));
  if (EXT === 'json' && code === 'en') continue;   // the reference pack, not a locale
  if (ONLY.length && !ONLY.includes(code)) continue;
  const p = EXT === 'json' ? parseJsonPack(path.join(DIR, f)) : parsePack(path.join(DIR, f));
  const missing = KEYS.filter(k => !p.map.has(k));
  if (!missing.length) continue;
  const target = targetFor(code);
  if (DRY) { console.log('would  ' + code.padEnd(6) + 'target ' + target.padEnd(4) + ROUTE + '  ' + missing.length + ' key(s)  ' + missing.join(' | ').slice(0, 60)); continue; }
  const body = ROUTE === 'm2m'
    ? { source: 'en', target, strings: missing }
    : { source: 'en', target, strings: missing, model: 'llama', max_tokens: 512, label_prompt: true, repair: true };
  calls++;
  let j;
  try {
    const r = await fetch('https://datum-tr.aethongroup.workers.dev/' + (ROUTE === 'm2m' ? 'translate' : 'translate-instruct'), {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body)
    });
    if (!r.ok) { console.log('skip ' + code + ': http ' + r.status); continue; }
    j = await r.json();
  } catch (e) { console.log('skip ' + code + ': ' + String(e.message).slice(0, 60)); continue; }
  const got = new Map();
  for (const res of (j.results || [])) {
    const out = res && res.out ? String(res.out).trim() : '';
    if (!out) continue;
    if (out === res.in) continue;
    const pat = SCRIPTS[code.split('-')[0]];
    if (pat && !pat.test(out)) continue;
    got.set(res.in, out);
  }
  if (!got.size) { console.log('none ' + code + ' (worker returned ' + (j.translated || 0) + ' of ' + missing.length + ')'); continue; }
  const at = p.src.slice(0, p.end).replace(/\s*$/, '');
  /* These packs end their last entry with a trailing comma, so a fixed ',\n' produced '",,"' and the
     whole file stopped parsing. Append only the comma that is missing. */
  let insert = at.endsWith(',') ? '\n' : ',\n';
  let first = true;
  for (const [k, v] of got) { if (!first) insert += ',\n'; first = false; insert += ' ' + JSON.stringify(k) + ': ' + JSON.stringify(v); }
  const out = at + insert + '\n' + p.src.slice(p.end);
  fs.writeFileSync(p.file, out);
  done += got.size;
  console.log('ok   ' + code.padEnd(6) + got.size + '/' + missing.length + '  ' + [...got.keys()].join(' | ').slice(0, 70));
}
console.log('filled ' + done + ' values across ' + calls + ' locale request(s)');
