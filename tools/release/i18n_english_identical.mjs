#!/usr/bin/env node
/* A value that is still its English key is a hole unless someone can say why it is not.
 *
 * Pack-versus-pack comparison does not catch this: every pack can carry the same English word and
 * agree with every other pack. So the reference here is the app's own asked-key list, taken from the
 * inline I18N.en identifiers: a key nothing asks for cannot flatter a language, and a key the app
 * asks for cannot hide.
 *
 * THE REFERENCE IS THE APP'S OWN ASKED-KEY LIST AND THE TARGET LANGUAGE ITSELF. Never the source
 * pack: en.json keeps every value identical by definition, so counting it as an agreeing locale makes
 * every pack look agreed. Never the neighbouring packs: ninety-seven of them can carry the same hole
 * and agree with each other (EON, 2026-12-07). This has been the same mistake three times; it is
 * written here so it cannot come back quietly.
 *
 * The rule: an English-identical value is accepted when another shipped locale keeps the identical
 * word too (casing ignored, since "ding" and "Ding" are one word), or when a person has ruled on it
 * and the ruling is recorded in i18n-identical-allowlist.json with its reason. Everything else fails.
 *
 * Scope: the twelve languages this gate was written for are enforced. The rest of the fleet is
 * reported as a backlog rather than failed, because those packs have not been through this rule yet.
 *
 * Run: node tools/release/i18n_english_identical.mjs [app dir]
 */
import fs from 'node:fs';
import path from 'node:path';

const app = process.argv[2] || 'prism/desk-src/app';
const ALLOW = 'tools/release/i18n-identical-allowlist.json';
const SCOPE = ['es', 'fr', 'de', 'pt', 'it', 'ru', 'tr', 'hi', 'id', 'ja', 'ko', 'zh-CN'];

const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const start = html.indexOf('const I18N=');
if (start < 0) { console.error('FAIL: no inline I18N dictionary'); process.exit(1); }
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = html.indexOf('{', start); i < html.length; i++) {
  const c = html[i];
  if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) { console.error('FAIL: could not delimit the inline dictionary'); process.exit(1); }
const inline = new Function('return ' + html.slice(html.indexOf('{', start), end))();

const asked = new Set();
for (const k of Object.keys(inline.en)) {
  const v = inline.en[k];
  if (typeof v === 'string') asked.add(v);
  else if (v && typeof v === 'object') for (const kk in v) asked.add(v[kk]);
}

const dir = path.join(app, 'i18n');
const fleet = {};
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.json')) continue;
  const code = f.slice(0, -5);
  if (code === 'en') continue;              // the English source pack is not a translation
  try { fleet[code] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
  catch (e) { console.error(`FAIL: ${f} does not parse`); process.exit(1); }
}
if (!fs.existsSync(ALLOW)) {
  console.error(`FAIL: the identical-string allowlist was not read: ${ALLOW} does not exist, so this pass would have compared against nothing`);
  process.exit(1);
}
const allow = JSON.parse(fs.readFileSync(ALLOW, 'utf8'));
const EFFECTS = JSON.parse(fs.readFileSync('tools/release/i18n-effect-names.json', 'utf8'));
const KEEP = new Set(Object.keys(EFFECTS.keep));

const letters = (s) => [...s].some((c) => /\p{L}/u.test(c));
/* Single tokens are exempt only when they are brands or format names, the same list the untranslated
 * gate uses. A single English word such as "Photo" is not exempt: it is exactly the case the rule is
 * for, and fr keeps it because it is also the French word, which is a ruling and not an exemption. */
const BRAND = /^(prism|datum|aethon|lucid|orion|sentrix|eon|cortex|forge|mp4|webm|gif|png|jpe?g|webp|svg|pdf|json|api|url|id|h\.?264|h\.?265|aac|wav|m4a|opus|ffmpeg|webgl|webgpu|hdr|fps|4k|8k|ui|ux|ok|pro|beta|b&w|wifi|wi-fi)$/i;
const exempt = (k) => {
  const t = k.replace(/<[^>]+>/g, '').trim();
  if (!letters(t)) return true;                                  // numbers, punctuation, times
  if (/datum|prism|aethon/i.test(t)) return true;                 // brand voice stays Latin everywhere
  if (t.split(/\s+/).length === 1 && BRAND.test(t)) return true;   // brand, protocol, format name
  return false;
};

const holes = {}, backlog = {}, outside = {};
let skippedTotal = 0, checkedTotal = 0;
for (const [code, pack] of Object.entries(fleet)) {
  /* A key the reference does not carry is skipped before any rule can apply to it, and a skip is
   * silent: hi carried "Studio" outside the inline dictionary, the checker never looked at it, and the
   * device gate painted STUDIO on the phone. The drift is printed and counted so the next one is not
   * invisible. */
  outside[code] = Object.keys(pack).filter((k) => !asked.has(k));
  skippedTotal += outside[code].length;
  for (const k of Object.keys(pack)) {
    const v = pack[k];
    if (typeof v !== 'string' || !v.trim()) continue;
    if (!asked.has(k)) continue;                 // dead keys cannot flatter a language, but see outside[]
    if (v.trim().toLowerCase() !== k.trim().toLowerCase()) continue;
    if (exempt(k)) continue;
    if (allow[`${code}::${k}`]) continue;
    if (KEEP.has(k)) continue;
    /* No agreement exemption. It used to pass a key when another pack kept the same word, which meant
     * a word left in English by ninety packs read as consensus and became invisible - the same shape as
     * a guard that writes its own expected value. Now only an explicit entry in the exception file
     * passes a key, and the entry has to carry a reason. */
    (SCOPE.includes(code) ? holes : backlog)[code] ||= [];
    (SCOPE.includes(code) ? holes : backlog)[code].push(k);
  }
}

for (const code of SCOPE) {
  const h = holes[code] || [];
  const pack = fleet[code];
  const out = outside[code] || [];
  checkedTotal += pack ? Object.keys(pack).length - out.length : 0;
  console.log(`${code}: ${pack ? Object.keys(pack).length : 0} keys, ${h.length} english-identical with no ruling, ${out.length} pack keys outside the asked reference${out.length ? ' (for example ' + out.slice(0, 5).map((k) => JSON.stringify(k)).join(', ') + ')' : ''}${h.length ? ' -> ' + h.map((k) => JSON.stringify(k)).join(', ') : ''}`);
}
const back = Object.entries(backlog).map(([c, ks]) => `${c} ${ks.length}`).join(', ');
const backTotal = Object.values(backlog).reduce((n, ks) => n + ks.length, 0);
const allowKeys = Object.keys(allow).filter((k) => k.includes('::'));
const fleetRuled = allowKeys.filter((k) => /^Fleet ruling/i.test(String(allow[k])));
console.log(`rulings on record: ${allowKeys.length - fleetRuled.length} from the user, ${fleetRuled.length} from the fleet`);
console.log(`outside the twelve (backlog, not failed): ${backTotal}${backTotal ? ' -> ' + back : ''}`);
const failed = SCOPE.filter((c) => (holes[c] || []).length);
if (failed.length) { console.error(`FAIL: ${failed.join(', ')} carry English where nobody has ruled`); process.exit(1); }
console.log(`VERDICT PASS [i18n english-identical] (${asked.size} asked from the dictionary, ${skippedTotal} pack keys outside it, ${checkedTotal} checked, ${skippedTotal} skipped)`);
