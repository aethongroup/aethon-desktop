#!/usr/bin/env node
/* A language not written in Latin letters, carrying a value that is only Latin letters, is not translated.
 *
 * This is the other half of the identical-cell backlog. The identical gate asks whether a value equals its
 * English key; this one asks a weaker question that catches more: could this value be the English word even
 * if it is not the same word? A pack that answers "Subtitle" with "QShortcut" - a Qt class name - is not
 * English-identical, is not on any known-wrong list, and passes every check we have. Three packs shipped
 * exactly that until 2026-12-21.
 *
 * Narrow on purpose: the language is one whose script is not Latin, and the value contains no letter of
 * that script at all. That is the one case where "this is not translated" can be decided without reading
 * the language. Anything subtler needs a reader, and pretending otherwise is how a checker earns distrust.
 *
 * What passes:
 *   - a value in the language's own script;
 *   - a brand or product name (PRISM, YouTube, MP4, OK) - the same list the identical gate uses;
 *   - a cell declared in i18n-source-fallback.json. English on purpose, dated, with a reason that names
 *     the reader or says there is none. That is how a wrong word is replaced: with the English word and a
 *     declaration, never with a guess. A leaked identifier is worse than English, because English is a
 *     state we count and a class name is a lie no gate can see.
 *
 *   node tools/release/i18n-script-mismatch.mjs --packs <dir> [--en <en.json>] [--declared <file>] [--report]
 * Exit: 0 when nothing leaks (or --report), 1 when a cell leaks, 3 when it read nothing.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const packsDir = flag('--packs');
const enFile = flag('--en');
const declaredFile = flag('--declared') || 'tools/release/i18n-source-fallback.json';
const worklistOut = flag('--worklist-out');
const report = argv.includes('--report');

/* The languages PRISM ships whose script is not Latin. Uzbek, Azerbaijani and Kurdish are absent on
 * purpose: they are written in Latin letters, and a Latin-only value there is the language, not a leak.
 * Getting this list wrong is how a checker starts reporting a whole pack as broken. */
const NON_LATIN = new Set(['ja','ko','zh-CN','zh-TW','ru','uk','bg','sr','mk','be','el','hi','bn','gu','pa','ta','te','kn','ml','si','th','lo','my','km','ar','fa','ur','he','yi','am','ka','hy','dv','ne','mr','as','or','sd','ps','tg','kk','ky','mn','ba','ce','cv','tt','ug']);
const BRAND = /^(prism|datum|aethon|lucid|orion|sentrix|eon|cortex|forge|alhayat|almahdy|majlis|stash|omniverse|youtube|youtube shorts|tiktok|reels|instagram|google|drive|dropbox|whatsapp|facebook|twitter|opus|mp4|webm|gif|png|jpe?g|webp|svg|pdf|json|api|url|id|aac|wav|m4a|ffmpeg|webgl|webgpu|hdr|fps|4k|8k|ui|ux|ok|pro|beta|srt|vtt|ai|fx|obs|rtmp)$/i;

if (!packsDir) { console.error('usage: i18n-script-mismatch.mjs --packs <dir> [--en <en.json>] [--declared <file>] [--report]'); process.exit(3); }
if (!fs.existsSync(packsDir)) { console.error(`COULD-NOT-RUN: ${packsDir} does not exist, so no pack was read`); process.exit(3); }
if (!fs.existsSync(declaredFile)) { console.error(`COULD-NOT-RUN: the declaration file ${declaredFile} was not read, so every declared fallback would look like a leak`); process.exit(3); }
let declared;
try { declared = JSON.parse(fs.readFileSync(declaredFile, 'utf8')); }
catch (e) { console.error(`COULD-NOT-RUN: ${declaredFile} does not parse`); process.exit(3); }
const cells = declared.cells || {};
let en = null;
if (enFile) {
  if (!fs.existsSync(enFile)) { console.error(`COULD-NOT-RUN: the English source ${enFile} does not exist`); process.exit(3); }
  try { en = JSON.parse(fs.readFileSync(enFile, 'utf8')); } catch (e) { console.error(`COULD-NOT-RUN: ${enFile} does not parse`); process.exit(3); }
}

const packs = fs.readdirSync(packsDir).filter((f) => f.endsWith('.json') && f !== 'en.json');
let read = 0, compared = 0;
const leaks = [], backlog = [], declaredOk = [];
for (const f of packs) {
  const code = f.slice(0, -5);
  if (!NON_LATIN.has(code)) continue;
  let pack;
  try { pack = JSON.parse(fs.readFileSync(path.join(packsDir, f), 'utf8')); }
  catch (e) { console.error(`COULD-NOT-RUN: ${f} does not parse, so that pack was not read`); process.exit(3); }
  read += 1;
  for (const [key, value] of Object.entries(pack)) {
    if (typeof value !== 'string' || !value.trim()) continue;
    compared += 1;
    const v = value.trim();
    if (!/[A-Za-z]{2}/.test(v)) continue;                                  /* no Latin letters: the language's own script, or nothing */
    if (!/^[\x00-\x7F\s\p{P}\p{S}\p{N}]*$/u.test(v)) continue;             /* mixes scripts: a name inside a sentence */
    if (/^[\d\s\p{P}\p{S}]+$/u.test(v)) continue;                          /* numbers and punctuation only */
    if (BRAND.test(v)) continue;
    const words = v.split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z'’-]+$/.test(w));
    if (words.length && words.every((w) => BRAND.test(w))) continue;
    const id = `${code}::${key}`;
    if (cells[id]) { declaredOk.push(id); continue; }
    if (en && typeof en[key] === 'string' && en[key].trim().toLowerCase() === v.toLowerCase()) { backlog.push([code, key, v]); continue; }
    leaks.push([code, key, v]);
  }
}
if (!read) { console.error(`COULD-NOT-RUN: ${packsDir} holds no pack in a non-Latin script, so nothing was checked`); process.exit(3); }

console.log(`read ${read} pack(s) in a non-Latin script, ${compared} cell(s), ${leaks.length} Latin-only value(s) that are not declared, ${declaredOk.length} declared as English on purpose${en ? `, ${backlog.length} identical to the English key (the identical gate's backlog, counted here not failed)` : ''}`);
for (const [code, key, v] of leaks) console.log(`  LEAK  ${code}  ${JSON.stringify(key)}  is ${JSON.stringify(v)} - no letter of this language's script`);
if (worklistOut) {
  const rows = [['locale','key','kind','current_value','what_it_means','what_is_needed','english_lives_in','status']];
  for (const [code, key, v] of leaks) rows.push([code, key, 'script-leak', v, 'a Latin-only value in a language not written in Latin letters',
    'the word in this language, or the English word declared as source-language fallback', 'the pack itself', 'question']);
  fs.writeFileSync(worklistOut, rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n') + '\n');
  console.log(`wrote ${rows.length - 1} worklist row(s) to ${worklistOut}`);
}
if (report) { console.log('VERDICT REPORT [i18n script mismatch]'); process.exit(0); }
if (leaks.length) { console.error(`FAIL: ${leaks.length} cell(s) carry a Latin-only value in a language that is not written in Latin letters`); process.exit(1); }
console.log('VERDICT PASS [i18n script mismatch]');
