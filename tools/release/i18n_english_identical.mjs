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

/* A missing file is COULD-NOT-RUN, not a finding. Read without this guard, an app dir with no
 * index.html threw ENOENT and the process left with 1 - the same exit as English found where nobody
 * ruled, which is the confusion this file exists to avoid. */
if (!fs.existsSync(path.join(app, 'index.html'))) {
  console.error(`COULD-NOT-RUN: ${app}/index.html does not exist, so no key was asked`);
  process.exit(3);
}
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const start = html.indexOf('const I18N=');
if (start < 0) { console.error('COULD-NOT-RUN: no inline I18N dictionary in index.html, so no key was asked'); process.exit(3); }
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = html.indexOf('{', start); i < html.length; i++) {
  const c = html[i];
  if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) { console.error('COULD-NOT-RUN: could not delimit the inline dictionary, so no key was asked'); process.exit(3); }
const inline = new Function('return ' + html.slice(html.indexOf('{', start), end))();

const asked = new Set();
for (const k of Object.keys(inline.en)) {
  const v = inline.en[k];
  if (typeof v === 'string') asked.add(v);
  else if (v && typeof v === 'object') for (const kk in v) asked.add(v[kk]);
}

const dir = path.join(app, 'i18n');
if (!fs.existsSync(dir)) {
  console.error(`COULD-NOT-RUN: ${dir} does not exist, so no pack was read`);
  process.exit(3);
}
const fleet = {};
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.json')) continue;
  const code = f.slice(0, -5);
  if (code === 'en') continue;              // the English source pack is not a translation
  try { fleet[code] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
  catch (e) { console.error(`COULD-NOT-RUN: ${f} does not parse, so that pack was not read`); process.exit(3); }
}
if (!fs.existsSync(ALLOW)) {
  console.error(`COULD-NOT-RUN: the identical-string allowlist was not read: ${ALLOW} does not exist, so this pass would have compared against nothing`);
  process.exit(3);
}
const allow = JSON.parse(fs.readFileSync(ALLOW, 'utf8'));

/* ---- Where a ruling came from, and what it is a ruling about -----------------------------------
 * A ruling is a claim this gate cannot test: the cell repeats English and somebody decided that is
 * right. The gate can test the claim's shape, never its truth, so the shape has to carry who ruled
 * and what class of word it is, in fields rather than in prose. Until 2026-12-20 the user's own
 * rulings were told apart from the fleet's by asking whether the reason began with the words
 * "Fleet ruling" - a comment doing the work of a field, so a fleet entry worded any other way was
 * counted as the user's and inflated the number that is supposed to be trustworthy. The prefix is
 * now just prose; `ruled:` decides, and `class:` says whether the cell is a loanword, a name or a
 * token. An entry carrying no `ruled:` is refused: an unattributed ruling is not a ruling.
 * COULD-NOT-RUN (3) when the file cannot be honoured, because a file the gate cannot read is not a
 * clean read.
 */
const RULED_BY = /(?:^|;\s*)ruled:\s*(user|fleet)\b/;
const CLASS_OF = /(?:^|;\s*)class:\s*([a-z][a-z-]*)\b/;
const RULED_DATE = /\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/;
const CLASSES = new Set(['loanword', 'proper-noun', 'token', 'unit', 'identifier', 'acronym']);

function validateAllow(a) {
  const hard = [], soft = [];
  for (const [key, raw] of Object.entries(a || {})) {
    if (String(key).startsWith('_')) continue;
    const reason = typeof raw === 'string' ? raw.trim() : '';
    const at = String(key).indexOf('::');
    if (at < 0) { hard.push([key, 'is not locale::key, so no cell can ever be matched by it']); continue; }
    if (!reason) { hard.push([key, 'carries no reason, so it declares nothing']); continue; }
    const ruled = reason.match(RULED_BY);
    if (!ruled) { hard.push([key, 'does not say who ruled it: no "ruled: user" and no "ruled: fleet"']); continue; }
    const cls = reason.match(CLASS_OF);
    if (!cls) { hard.push([key, 'names no class: no "class: loanword|proper-noun|token|unit|identifier|acronym"']); continue; }
    if (!CLASSES.has(cls[1])) { hard.push([key, `names the class "${cls[1]}", which is not one of the six`]); continue; }
    const prose = reason.replace(RULED_BY, '').replace(CLASS_OF, '').replace(/^[;\s]+/, '').trim();
    /* "Fleet ruling:" on its own is a prefix, not a ruling. The sentence after the fields has to say
     * something: why this cell is right as it is. */
    if (prose.length < 20) { hard.push([key, 'is only a tag: no sentence saying why the cell is right']); continue; }
    if (!RULED_DATE.test(reason)) soft.push(key);
  }
  if (hard.length) {
    for (const [k, why] of hard) console.error(`COULD-NOT-RUN: allowlist entry ${k} ${why}`);
    console.error(`COULD-NOT-RUN: ${hard.length} allowlist entr${hard.length === 1 ? 'y' : 'ies'} cannot be honoured, so no cell can be judged ruled`);
    process.exit(3);
  }
  return soft;
}
const undatedRulings = validateAllow(allow);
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
    console.error(`COULD-NOT-RUN: the painted-page file ${paintedFile} does not exist, so the keys the device showed were not asked`);
    process.exit(3);
  }
  const page = JSON.parse(fs.readFileSync(paintedFile, 'utf8'));
  paintedLocale = page.locale || page.lang || null;
  paintedDir = page.dir || null;
  const code = onlyLang || String(page.lang || '').toLowerCase();
  /* ar (and en) are not packs: they are inline tables in index.html. A painted ar page used to fail here
   * with "no pack carries it" although the page had just painted it from the inline table, so the one
   * RTL language the owner reads was the one the check could not look at. An inline language other than
   * en is taken from the inline table and checked like a pack; en is the source the keys come from, so
   * a painted en page has nothing to be compared against and still stops here. A language that is
   * neither a pack nor an inline table still fails. */
  if (code && !fleet[code] && code !== 'en' && inline[code] && typeof inline[code] === 'object') {
    /* Packs are keyed by the English sentence; the inline tables are keyed by an id. Re-key the inline
     * language by its English value, so "is this value still the English" asks the same question for it
     * that it asks for a pack, and not a comparison against an id that could never be equal. */
    const rekeyed = {};
    for (const id of Object.keys(inline.en)) {
      const e = inline.en[id], t = inline[code][id];
      if (typeof e === 'string' && typeof t === 'string') rekeyed[e] = t;
      else if (e && typeof e === 'object' && t && typeof t === 'object') for (const kk in e) if (typeof e[kk] === 'string' && typeof t[kk] === 'string') rekeyed[e[kk]] = t[kk];
    }
    fleet[code] = rekeyed;
  }
  const pack = fleet[code];
  if (!pack) { console.error(`FAIL: the painted page is ${code || '(no language)'} and no ${code === 'en' ? 'translation of the source language exists to check' : 'pack or inline table carries it'}`); process.exit(1); }
  const collapse = (s) => String(s).replace(/\s+/g, ' ').trim();
  /* Two matchers, and both numbers are printed on every run.
   *
   * An exact match (a painted line that is a pack value and nothing else) is certain, and on a real
   * screen it covered three lines out of eighty-nine: the phone paints a label beside its value, so
   * most lines are not a pack string on their own. A contains match widens that without becoming a
   * guess. A line qualifies only when exactly one pack value appears in it and what is left over
   * carries no letters at all - digits, punctuation and spaces are fine, any word is not, because that
   * word is prose the pack does not own and the line may be about something else. Two pack values, or
   * a value plus a word, is undecided: counted, printed, never asked. */
  const values = Object.entries(pack)
    .filter(([, v]) => typeof v === 'string' && v.trim())
    .map(([k, v]) => ({ k, c: collapse(v) }))
    .filter((x) => x.c.length >= 3)
    .sort((a, b) => b.c.length - a.c.length);
  let exact = 0, contains = 0;
  for (const line of (page.lines || [])) {
    const c = collapse(line);
    if (!c) continue;
    paintedLines += 1;
    const same = values.filter((x) => x.c === c);
    if (same.length === 1) { paintedAsked.add(same[0].k); exact += 1; continue; }
    if (same.length > 1) { undecided += 1; continue; }
    const hits = new Set();
    let rest = c;
    for (const x of values) {
      if (rest.includes(x.c)) { hits.add(x.k); rest = rest.split(x.c).join(' '); }
    }
    if (hits.size === 1 && !/\p{L}/u.test(rest)) {
      paintedAsked.add([...hits][0]);
      contains += 1;
    } else if (hits.size > 1) {
      undecided += 1;
    }
  }
  console.log(`painted page: ${paintedLocale || code} ${paintedDir || ''}, ${paintedLines} visible line(s), ${exact} exact match(es), ${contains} contains-match(es), ${paintedAsked.size} key(s) asked by what was painted, ${undecided} undecided (a line carrying more than one pack value, or a value plus a word)`);
}

if (!Object.keys(fleet).length) {
  console.error(`COULD-NOT-RUN: ${dir} holds no pack to check, so every language passed by not being there`);
  process.exit(3);
}
if (!asked.size) {
  console.error('COULD-NOT-RUN: the inline dictionary asked for 0 keys, so nothing could be compared');
  process.exit(3);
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
const whoRuled = (k) => (String(allow[k]).match(RULED_BY) || [, ''])[1];
const userRuled = allowKeys.filter((k) => whoRuled(k) === 'user').length;
const fleetRuled = allowKeys.filter((k) => whoRuled(k) === 'fleet').length;
console.log(`rulings on record: ${userRuled} from the user, ${fleetRuled} from the fleet${undatedRulings.length ? `, ${undatedRulings.length} carrying no date` : ''}`);
console.log(`outside the twelve (backlog, not failed): ${backTotal}${backTotal ? ' -> ' + back : ''}`);
const failed = SCOPE.filter((c) => (holes[c] || []).length);
if (failed.length) { console.error(`FAIL: ${failed.join(', ')} carry English where nobody has ruled`); process.exit(1); }
console.log(`VERDICT PASS [i18n english-identical] (${asked.size} asked from the dictionary${paintedAsked.size ? `, ${paintedAsked.size} asked by the painted page (${paintedLocale || ''}${undecided ? `, ${undecided} undecided` : ''})` : ''}, ${skippedTotal} pack keys outside it, ${checkedTotal} checked, ${skippedTotal} skipped)`);
