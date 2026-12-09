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

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const app = (argv[0] && !argv[0].startsWith('--')) ? argv[0] : 'prism/desk-src/app';
const ALLOW = 'tools/release/i18n-identical-allowlist.json';
/* --painted FILE is the device read's own output: locale, language, direction and the visible lines.
 * --lang CODE limits the verdict to the language that run measured. */
const paintedFile = flag('--painted');
const onlyLang = flag('--lang');
const SCOPE = onlyLang ? [onlyLang] : ['es', 'fr', 'de', 'pt', 'it', 'ru', 'tr', 'hi', 'id', 'ja', 'ko', 'zh-CN'];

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

/* The painted page, as asked keys.
 *
 * The reference above is the inline dictionary, and hi's "Studio" was outside it: the checker never
 * asked the key, the device gate painted STUDIO on the phone, and both were right about what they
 * measured. A painted line that matches exactly one pack value names that key as asked; a line that
 * matches several keys names none of them, because guessing which one the page meant would put a
 * confident answer on an uncertain read. Undecided is counted, never silently dropped. */
const paintedAsked = new Set();
let paintedLines = 0, paintedMatched = 0, undecided = 0, paintedLocale = null, paintedDir = null;
if (paintedFile) {
  if (!fs.existsSync(paintedFile)) {
    console.error(`FAIL: the painted-page file ${paintedFile} does not exist, so the keys the device showed were not asked`);
    process.exit(1);
  }
  const page = JSON.parse(fs.readFileSync(paintedFile, 'utf8'));
  paintedLocale = page.locale || page.lang || null;
  paintedDir = page.dir || null;
  const code = onlyLang || String(page.lang || '').toLowerCase();
  const pack = fleet[code];
  if (!pack) { console.error(`FAIL: the painted page is ${code || '(no language)'} and no pack carries it`); process.exit(1); }
  const collapse = (s) => String(s).replace(/\s+/g, ' ').trim();
  const byValue = new Map();
  for (const [k, v] of Object.entries(pack)) {
    if (typeof v !== 'string' || !v.trim()) continue;
    const c = collapse(v);
    if (!byValue.has(c)) byValue.set(c, []);
    byValue.get(c).push(k);
  }
  for (const line of (page.lines || [])) {
    const c = collapse(line);
    if (!c) continue;
    paintedLines += 1;
    const keys = byValue.get(c);
    if (!keys) continue;
    paintedMatched += 1;
    if (keys.length === 1) paintedAsked.add(keys[0]);
    else undecided += 1;
  }
  console.log(`painted page: ${paintedLocale || code} ${paintedDir || ''}, ${paintedLines} visible line(s), ${paintedMatched} matched a pack value, ${paintedAsked.size} key(s) asked by what was painted, ${undecided} undecided (a line matching more than one key)`);
}

const holes = {}, backlog = {}, outside = {};
let skippedTotal = 0, checkedTotal = 0;
for (const [code, pack] of Object.entries(fleet)) {
  /* A key the reference does not carry is skipped before any rule can apply to it, and a skip is
   * silent: hi carried "Studio" outside the inline dictionary, the checker never looked at it, and the
   * device gate painted STUDIO on the phone. The drift is printed and counted so the next one is not
   * invisible. */
  outside[code] = Object.keys(pack).filter((k) => !asked.has(k) && !paintedAsked.has(k));
  skippedTotal += outside[code].length;
  for (const k of Object.keys(pack)) {
    const v = pack[k];
    if (typeof v !== 'string' || !v.trim()) continue;
    if (!asked.has(k) && !paintedAsked.has(k)) continue;  // dead keys cannot flatter a language, but see outside[]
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
console.log(`VERDICT PASS [i18n english-identical] (${asked.size} asked from the dictionary${paintedAsked.size ? `, ${paintedAsked.size} asked by the painted page (${paintedLocale || ''}${undecided ? `, ${undecided} undecided` : ''})` : ''}, ${skippedTotal} pack keys outside it, ${checkedTotal} checked, ${skippedTotal} skipped)`);
