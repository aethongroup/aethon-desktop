#!/usr/bin/env node
/* Fill a LUCID pack's cells from a free machine endpoint, and say out loud what stayed English.

WHY THIS EXISTS. lucid-web/i18n/README.md used to say ten languages "stay English" and called that a
decision. It was not one he made - it was a limit on what the lane could reach, written down as if it were a
choice - and the effect on a person was a picker that said Hawaiian over a screen that answered in English.
The rule that replaced it: a pack may not carry a label it does not honour.

So this fills a pack from translate.googleapis.com, which does reach these ten (the provider the lane used
before has no code for them and returned phonetic transcription for Hawaiian). It keeps every cell that
already differs from English, refuses a cell that loses a {placeholder} or comes back unchanged, and writes
the cells that stayed English INTO THE PACK'S OWN HEADER by name. A cell that answers in English under a
Hawaiian label is the same lie as a whole pack that does, only smaller, and a native read needs to know which
cells to look at.

The endpoint rations by IP: measured 2026-12-21, about 100 cells before it answers 429. So this takes
--limit and resumes - a rerun keeps what is there and fills the next batch - and a batch that ends on 429 is
reported as a batch, not as a finished pack.

  node tools/i18n/fill-lucid-packs.mjs --locale haw-US --code haw --limit 60 [--write]
  node tools/i18n/fill-lucid-packs.mjs --selftest
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes(`--${n}`);

const braces = (s) => (String(s).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
const same = (k, v) => String(v == null ? '' : v) === String(k);

/* The decisions this file makes, as functions, so --selftest drives the code the real path runs. */
export function classify(source, translated) {
  if (!translated) return 'empty';
  if (translated === source) return 'echo';
  if (braces(translated) !== braces(source)) return 'placeholder';
  return 'ok';
}

export function packText(locale, keys, filled, stillEnglish) {
  const lines = keys.filter((k) => filled[k] !== undefined).map((k) => ' ' + JSON.stringify(k) + ': ' + JSON.stringify(filled[k]));
  const named = stillEnglish.slice(0, 40).map((k) => '     ' + JSON.stringify(k)).join('\n');
  const more = stillEnglish.length > 40 ? '\n     ...and ' + (stillEnglish.length - 40) + ' more' : '';
  return `/* ${locale} - machine-filled on 2026-12-21 by translate.googleapis.com, awaiting a native read.
   Every cell this pass wrote is a machine translation recorded as such; cells that were already translated
   are kept. Declared in tools/release/lucid-web-i18n-origin.json.

   STILL ENGLISH AFTER THIS PASS: ${stillEnglish.length} of ${keys.length} cell(s). They are named here
   rather than left silent, because a cell that answers in English under a ${locale} label is the same lie as
   a whole pack that does, only smaller, and a native read needs to know which cells to look at:
${named}${more} */
window.LUCIDTR = window.LUCIDTR || {};
window.LUCIDTR[${JSON.stringify(locale)}] = {
${lines.join(',\n')}
};
`;
}

async function translate(text, code) {
  const body = new URLSearchParams({ q: text, sl: 'en', tl: code, dt: 't', client: 'gtx' }).toString();
  const r = await fetch('https://translate.googleapis.com/translate_a/single', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
  if (r.status === 429) return { rationed: true };
  if (!r.ok) throw new Error('translate http ' + r.status);
  const j = await r.json();
  return { text: (j[0] || []).map((x) => x[0]).join('').replace(/\n$/, '') };
}

function selftest() {
  const cases = [
    ['Settings', 'Nā hoʻonohonoho', 'ok'],
    ['Settings', 'Settings', 'echo'],
    ['I will be back at {time}.', 'E hoʻi ana au i {time}.', 'ok'],
    ['I will be back at {time}.', 'E hoʻi ana au i ka manawa.', 'placeholder'],
    ['Settings', '', 'empty'],
  ];
  let bad = 0;
  for (const [src, tr, want] of cases) {
    const got = classify(src, tr);
    if (got !== want) { console.log(`FAIL: ${JSON.stringify(src)} -> ${JSON.stringify(tr)} classified ${got}, expected ${want}`); bad += 1; }
  }
  const text = packText('xx-XX', ['A', 'B'], { A: 'Ä' }, ['B']);
  if (!text.includes('STILL ENGLISH AFTER THIS PASS: 1 of 2')) { console.log('FAIL: the header does not count what stayed English'); bad += 1; }
  if (!text.includes('"B"')) { console.log('FAIL: the header does not name the cell that stayed English'); bad += 1; }
  if (bad) { console.log(`SELFTEST FAILED: ${bad} case(s)`); process.exit(1); }
  console.log('SELFTEST PASS: echo, placeholder loss and empty are refused, and the header counts and names what stayed English');
}

async function main() {
  if (has('selftest')) return selftest();
  const locale = arg('locale'), code = arg('code');
  const limit = Number(arg('limit', '0'));
  if (!locale || !code) { console.error('usage: --locale haw-US --code haw [--limit N] [--write]'); process.exit(2); }
  const keys = JSON.parse(fs.readFileSync(path.join(root, 'lucid-web/i18n-src.json'), 'utf8')).keys;
  const file = path.join(root, 'lucid-web/i18n', locale + '.js');
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(/window\.LUCIDTR\["[^"]+"\]\s*=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (!m) { console.error('COULD-NOT-RUN: could not read the existing pack object'); process.exit(3); }
  const existing = JSON.parse(m[1]);
  const todo = keys.filter((k) => !existing[k] || same(k, existing[k]));
  const work = limit ? todo.slice(0, limit) : todo;
  console.log(`${locale}: ${keys.length} keys, ${keys.length - todo.length} already differ from English, filling ${work.length}`);
  const filled = { ...existing };
  let wrote = 0, rationed = 0;
  for (const k of work) {
    let r;
    try { r = await translate(k, code); } catch (e) { console.error('FAILED on a cell: ' + ((e && e.message) || e)); break; }
    if (r.rationed) { rationed = 1; console.log('the endpoint rationed this IP (429) after ' + wrote + ' cell(s) in this batch'); break; }
    if (classify(k, r.text) === 'ok') { filled[k] = r.text; wrote += 1; }
    await new Promise((res) => setTimeout(res, 60));
  }
  const stillEnglish = keys.filter((k) => filled[k] === undefined || same(k, filled[k]));
  // THE PACK MAY NOT CARRY A KEY THE SOURCE DOES NOT ASK FOR. `filled` starts as a copy of the pack, so a
  // key that a merge or a hand edit put there is written back unchanged on every run - and a truncated copy
  // of a source key can never resolve. Refuse to write, name the key, and say how much was looked at.
  const sourceKeys = new Set(keys);
  const extra = Object.keys(filled).filter((k) => k !== '_meta' && !sourceKeys.has(k));
  console.log(`${locale}: keys looked for ${Object.keys(filled).length - 1} | found in the source table ${Object.keys(filled).length - 1 - extra.length} | not in the source ${extra.length}`);
  if (extra.length) {
    for (const k of extra.slice(0, 10)) console.error(`   NOT IN SOURCE: ${JSON.stringify(k)}`);
    console.error(`${locale}: REFUSED to write - ${extra.length} key(s) in this pack are not in i18n-src.json. A key the source does not ask for cannot resolve.`);
    process.exit(1);
  }
  if (arg('write') !== null && has('write')) fs.writeFileSync(file, packText(locale, keys, filled, stillEnglish));
  console.log(`${locale}: wrote ${wrote} cell(s) this batch; ${stillEnglish.length} of ${keys.length} still English; file ${has('write') ? 'written' : 'NOT written (pass --write)'}${rationed ? '; batch ended on a 429, so this pack is not finished' : ''}`);
  return rationed ? 0 : 0;
}

if (process.argv[1] && process.argv[1].endsWith('fill-lucid-packs.mjs')) main();
