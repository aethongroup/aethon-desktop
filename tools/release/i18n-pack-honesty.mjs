#!/usr/bin/env node
/* How many of a pack's cells are ANSWERS and how many are TRANSLATIONS, counted apart.
 *
 * Why: on 2026-12-21 NUR's live site served seven packs. Six of them - de, es, ru, tr, ur, id - were byte-identical
 * files, 331 keys each, in which 329 values were the English key itself. A census that counts "keys a pack answers"
 * called all six covered. They are not six packs; they are the English pack six times, and the number said done.
 * The same shape turns up in every product that fills a pack from its own source, so this measures any of them.
 *
 * Three numbers per pack, and they are never added together:
 *   answers      a value is present (what "covered" used to mean)
 *   translates   the value differs from the English key (a real translation, or at least a decision)
 *   same-word    the value equals the key AND the key is a word every language on the list keeps: no letters at
 *                all, a placeholder, a number, a unit, or a name from the fleet's brand list
 * Everything left is english-only: the pack answers and does not translate, which is the state that looks done.
 *
 * It also reports packs that are byte-identical to each other, because that is how the six were found: one file
 * copied under six names is not six languages, and nothing about a single pack's numbers shows it.
 *
 * Exit: 0 every pack read; 1 at least one pack is mostly English; 3 nothing was read, which is COULD-NOT-RUN.
 *
 * Usage:
 *   node tools/release/i18n-pack-honesty.mjs --dir lucid-web/i18n
 *   node tools/release/i18n-pack-honesty.mjs --url https://nur-bpc.pages.dev --codes de,fr,es
 *   node tools/release/i18n-pack-honesty.mjs --selftest
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const has = (n) => argv.includes('--' + n);

/* The brand list is the same one the door and the packs are checked against, so a name is a name in both places. */
function brands() {
  const f = path.join(root, 'tools/release/i18n-invariant-tokens.json');
  if (!fs.existsSync(f)) return new Set();
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  return new Set((j.tokens || []).map((t) => String(t).trim().toLowerCase()));
}
/* The repo has no shared token list checked in today, so the fleet's own names stand in: a pack that keeps NUR as
 * NUR has not failed to translate it. Anything else must differ from the English key to count as translated. */
const FLEET = ['lucid', 'prism', 'cortex', 'eon', 'nur', 'sentrix', 'ident', 'redline', 'aethon', 'datum', 'ahly', 'alhayat'];
const BRANDS = new Set([...brands(), ...FLEET]);
const flatten = (o, pre = '', out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, pre + k + '.', out);
    else if (k !== 'complete' && k !== 'meta') out[pre + k] = v;
  }
  return out;
};
const letters = (s) => /\p{L}/u.test(String(s));

/* A key that every language keeps as it is. Deliberately narrow: no letters at all, a bare number or unit, a
 * placeholder-only string, or a brand name. A word that happens to be short is not in this class - that is how a
 * pack of English words gets called translated. */
function sameWordInEveryLanguage(key) {
  const k = String(key).trim();
  if (!k) return true;
  if (!letters(k)) return true;                                  /* numbers, symbols, punctuation */
  if (/^\{[^}]*\}$/.test(k)) return true;                        /* a bare placeholder */
  if (BRANDS.has(k.toLowerCase())) return true;                  /* a name stays a name */
  if (/^[\d.,\s]+\s*[A-Za-z%°]{0,4}$/.test(k)) return true;      /* 60 fps, 12 ms, 50% */
  return false;
}

function classify(pack, english) {
  const flat = flatten(pack);
  const keys = Object.keys(flat);
  let answers = 0, translates = 0, sameWord = 0;
  const englishOnly = [];
  for (const k of keys) {
    const v = flat[k];
    const answered = v !== null && v !== undefined && String(v).trim() !== '';
    if (answered) answers += 1;
    const leaf = k.includes('.') ? k.slice(k.lastIndexOf('.') + 1) : k;
    if (answered && String(v) !== leaf) translates += 1;
    else if (answered && sameWordInEveryLanguage(leaf)) sameWord += 1;
    else if (answered) englishOnly.push(k);
  }
  const total = keys.length;
  const state = total === 0 ? 'EMPTY' : null;
  const pct = (n) => (total ? Math.round((n / total) * 1000) / 10 : 0);
  return { total, answers, translates, sameWord, englishOnly: englishOnly.length, state, pctAnswers: pct(answers), pctTranslates: pct(translates), sample: englishOnly.slice(0, 4) };
}

/* Three planted packs, so a green run means the classifier works and not only that the loop ran. */
if (has('selftest')) {
  const real = { Stories: 'Récits', Settings: 'Paramètres', ' of ': ' de ', '60 fps': '60 fps' };
  const echoed = { Stories: 'Stories', Settings: 'Settings', ' of ': ' of ', '60 fps': '60 fps' };
  const a = classify(real, null), b = classify(echoed, null);
  const okA = a.translates === 3 && a.sameWord === 1 && a.englishOnly === 0;
  const okB = b.translates === 0 && b.sameWord === 1 && b.englishOnly === 3;
  console.log('selftest real:', JSON.stringify(a));
  console.log('selftest echoed:', JSON.stringify(b));
  if (!okA || !okB) { console.log('FAIL the classifier does not separate a real pack from an echoed one'); process.exit(1); }
  /* The declared-holes list has rules too, and a rule nothing runs is a sentence. An entry with no reason, no
     tree, no owner or no date is refused; a complete one is not. */
  const goodEntry = { code: 'sn-ZW', dir: 'lucid-web/i18n', reason: 'the fill wrote the English key back as the answer', owner: 'language lane', must_be_empty_by: '2026-12-22' };
  const entryCases = [
    ['a complete entry is usable', entryDefect(goodEntry) === null],
    ['an entry with no reason is refused', !!entryDefect({ ...goodEntry, reason: '   ' })],
    ['an entry with no tree is refused, because it would excuse that code everywhere', !!entryDefect({ ...goodEntry, dir: '' })],
    ['an entry with no owner is refused', !!entryDefect({ ...goodEntry, owner: '' })],
    ['an entry with no date is refused', !!entryDefect({ ...goodEntry, must_be_empty_by: 'soon' })],
  ];
  const badEntries = entryCases.filter(([, ok]) => !ok).map(([what]) => what);
  console.log('selftest declared holes: ' + entryCases.filter(([, ok]) => ok).length + ' of ' + entryCases.length + ' rules hold');
  if (badEntries.length) { console.log('FAIL the declared-holes rules do not hold: ' + badEntries.join('; ')); process.exit(1); }
  console.log('PASS the classifier counts a translation, a same-word key and an English echo separately, and a declared hole needs a reason, a tree, an owner and a date');
  process.exit(0);
}

const dir = flag('dir');
const url = flag('url');
const codes = (flag('codes') || '').split(',').map((s) => s.trim()).filter(Boolean);

/* A pack file comes in two shapes in this fleet: <code>.json, and <code>.js holding window.XTR["<code>"] = {...}.
 * Both are read the same way; a file whose object cannot be parsed is named as unreadable rather than skipped. */
const CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
function objectIn(src) {
  /* A .js pack begins with window.XTR=window.XTR||{}; so the FIRST balanced object is empty and the pack is the
   * biggest one in the file. Take the largest that parses to an object with keys; a first-brace read shipped a run
   * in which 97 eon packs read as empty and the verdict said PASS. */
  let best = null, bestKeys = 0;
  for (let i = 0; i < src.length; i++) {
    if (src[i] !== '{') continue;
    let depth = 0, inStr = false, q = '', esc = false, end = -1;
    for (let j = i; j < src.length; j++) {
      const c = src[j];
      if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === q) inStr = false; continue; }
      if (c === '"' || c === "'") { inStr = true; q = c; continue; }
      if (c === '{') depth += 1;
      else if (c === '}') { depth -= 1; if (depth === 0) { end = j; break; } }
    }
    if (end < 0) continue;
    let j2 = null;
    try { j2 = JSON.parse(src.slice(i, end + 1)); } catch (e) { continue; }
    if (!j2 || typeof j2 !== 'object' || Array.isArray(j2)) continue;
    const n = Object.keys(j2).length;
    if (n > bestKeys) { bestKeys = n; best = src.slice(i, end + 1); }
    if (best === null) best = src.slice(i, end + 1);   /* an empty pack is a pack: lucid's en.js is window.LUCIDTR['en'] = {} */
    i = end;
  }
  return best;
}

async function readPacks() {
  if (dir) {
    const p = path.join(root, dir);
    if (!fs.existsSync(p)) { console.error(`COULD-NOT-RUN: ${dir} is not here`); process.exit(3); }
    const all = fs.readdirSync(p).filter((f) => /\.(json|js)$/.test(f));
    const skipped = [], unreadable = [], out = [], seen = {};
    for (const f of all) {
      const code = f.replace(/\.(json|js)$/, '');
      if (!CODE.test(code)) { skipped.push(f); continue; }
      const raw = fs.readFileSync(path.join(p, f), 'utf8');
      const body = f.endsWith('.js') ? objectIn(raw) : raw;
      let j = null;
      try { j = JSON.parse(body); } catch (e) { unreadable.push(f); continue; }
      if (!j || typeof j !== 'object' || Array.isArray(j)) { unreadable.push(f); continue; }
      const label = seen[code] ? code + '(' + path.extname(f).slice(1) + ')' : code;
      seen[code] = true;
      out.push({ code: label, pack: j, sha: crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12) });
    }
    if (skipped.length) console.log(`not a locale pack, not read: ${skipped.length} file(s) - ${skipped.join(', ')}`);
    if (unreadable.length) console.log(`UNREADABLE: ${unreadable.length} pack(s) could not be parsed and are not counted - ${unreadable.join(', ')}`);
    return out;
  }
  if (url) {
    if (!codes.length) { console.error('COULD-NOT-RUN: --url needs --codes, or nothing is read'); process.exit(3); }
    const out = [];
    for (const c of codes) {
      const r = await fetch(url.replace(/\/$/, '') + '/i18n/' + c + '.json');
      if (!r.ok) { out.push({ code: c, pack: null, sha: null, status: r.status }); continue; }
      const raw = await r.text();
      let j = null;
      try { j = JSON.parse(raw); } catch (e) { j = null; }
      out.push({ code: c, pack: j, sha: crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12), status: r.status });
    }
    return out;
  }
  console.error('COULD-NOT-RUN: pass --dir <packs dir> or --url <base> --codes a,b,c');
  process.exit(3);
}

const packs = (await readPacks()).filter((p) => p.pack);
if (!packs.length) { console.error('COULD-NOT-RUN: no pack was readable, so nothing was measured'); process.exit(3); }

const rows = packs.map((p) => ({ code: p.code, sha: p.sha, ...classify(p.pack, null) }));

console.log(`read ${packs.length} pack(s)${dir ? ' in ' + dir : ' from ' + url}`);
console.log('locale\tkeys\tanswers\ttranslates\tsame-word\tenglish-only\t%translated');
for (const r of rows.sort((a, b) => a.pctTranslates - b.pctTranslates)) {
  console.log(`${r.code}\t${r.total}\t${r.answers}\t${r.translates}\t${r.sameWord}\t${r.englishOnly}\t${r.pctTranslates}%${r.state ? '  ' + r.state : ''}`);
}

/* Byte-identical packs: one file under several names. Nothing in a single pack's numbers shows it. */
const bySha = {};
for (const p of packs) (bySha[p.sha] = bySha[p.sha] || []).push(p.code);
const dupes = Object.values(bySha).filter((c) => c.length > 1);
if (dupes.length) for (const c of dupes) console.log(`DUPLICATE: ${c.join(', ')} are the same bytes - one pack under ${c.length} names`);

/* A pack that answers but does not translate is the state that looks done. */
const empty = rows.filter((r) => r.total === 0 && !/^en(-|$)/i.test(r.code));
if (empty.length) {
  console.log(`EMPTY (read, and there is nothing in it): ${empty.length} - ${empty.map((r) => r.code).join(', ')}`);
}
/* The English pack is the source, not a translation of itself: it is always 0% translated and saying so every run
 * teaches the reader to ignore the list. It is named once and kept out of the debt. */
const source = rows.filter((r) => /^en(-|$)/i.test(r.code));
const debt = rows.filter((r) => !/^en(-|$)/i.test(r.code));
if (source.length) console.log(`source pack (not a translation of itself): ${source.map((r) => r.code + ' ' + r.total + ' keys').join(', ')}`);
/* THE DECLARED HOLES. A locale that the fill left in English blocks every push in the repository, and a gate
   that blocks everything for six hours is the gate people learn to route around - which is the failure mode
   this whole day was spent removing. So a locale may be named here, with the reason, the lane that owns it,
   and the date it must be empty. Three rules keep the hole honest:
     - the list is printed on every run, pass or fail, so nobody reads a green without seeing what it excused;
     - an entry whose date has passed is not an exception: it counts as a failure again, in those words;
     - an excused locale that has come right is reported as recovered, so the entry gets removed rather than
       left to rot. */
const EXC_FILE = path.join(root, 'tools/release/i18n-pack-honesty-exceptions.json');
let exceptions = [];
try {
  const j = JSON.parse(fs.readFileSync(EXC_FILE, 'utf8'));
  exceptions = Array.isArray(j.entries) ? j.entries : [];
} catch (e) {
  if (fs.existsSync(EXC_FILE)) { console.error(`COULD-NOT-RUN: ${EXC_FILE} could not be read (${e.message}), so the declared holes are unknown`); process.exit(3); }
}
const todayArg = process.argv.indexOf('--today');
const TODAY = todayArg > -1 ? String(process.argv[todayArg + 1] || '') : new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(TODAY)) { console.error(`COULD-NOT-RUN: --today needs a date as YYYY-MM-DD, got ${JSON.stringify(TODAY)}`); process.exit(3); }

/* AN ENTRY THAT CANNOT SAY WHY IS NOT AN EXCEPTION, AND A TREE IS NOT DECORATION. Two holes were open in the
   first version of this list: an entry with an empty reason still excused its locale, though the rule this list
   was created under is that every entry carries the reason it is declared; and matching on the code alone let
   one entry excuse the same locale in every product tree, because the dir was printed but never compared. An
   unusable entry now excuses nothing and the run fails until it is fixed, and an entry applies only to the tree
   it names. */
function entryDefect(e) {
  const miss = [];
  if (!String(e.code || '').trim()) miss.push('no code');
  if (!String(e.dir || '').trim()) miss.push('no dir: without a tree an entry would excuse that code in every product');
  if (!String(e.reason || '').trim()) miss.push('no reason');
  if (!String(e.owner || '').trim()) miss.push('no owner');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.must_be_empty_by || ''))) miss.push('no date: must_be_empty_by as YYYY-MM-DD');
  return miss.length ? miss : null;
}
const defective = exceptions.map((e) => ({ e, miss: entryDefect(e) })).filter((x) => x.miss);
const usable = exceptions.filter((e) => !entryDefect(e));
/* Without --dir (the --url mode) no tree is known, so an entry cannot be applied and the run says that rather
   than excusing whatever it happens to find. */
const sameTree = (e) => !!dir && String(e.dir) === String(dir);
const matches = (e, r) => sameTree(e) && String(e.code) === String(r.code);

const mostlyEnglish = debt.filter((r) => r.answers > 0 && r.pctTranslates < 50);
const excused = [], expired = [], failing = [];
for (const r of mostlyEnglish) {
  const e = usable.find((x) => matches(x, r));
  if (!e) { failing.push(r); continue; }
  if (String(e.must_be_empty_by) >= TODAY) excused.push({ r, e });
  else expired.push({ r, e });
}
if (mostlyEnglish.length) {
  console.log(`mostly English (fewer than half their answers translated): ${mostlyEnglish.length} of ${rows.length}`);
  for (const r of mostlyEnglish) {
    const e = usable.find((x) => matches(x, r));
    const mark = !e ? '' : (String(e.must_be_empty_by) >= TODAY ? ' [declared hole]' : ' [declared hole, EXPIRED]');
    console.log(`  ${r.code}: ${r.englishOnly} of ${r.total} cells are the English key, first: ${JSON.stringify(r.sample)}${mark}`);
  }
}
if (exceptions.length) {
  console.log(`DECLARED HOLES (${exceptions.length}) - each one is a locale this gate would fail on, kept for a stated reason until a stated date:`);
  for (const e of exceptions) {
    const miss = entryDefect(e);
    const live = excused.some((x) => x.e === e);
    const dead = expired.some((x) => x.e === e);
    const recovered = !miss && sameTree(e) && !mostlyEnglish.some((r) => matches(e, r));
    const where = !dir ? ' - no --dir in this run, so no tree to apply it to' : !sameTree(e) ? ` - another tree: this run reads ${dir}` : '';
    const state = miss ? '' : live ? '' : dead ? ' - EXPIRED, counted as a failure below' : recovered ? ' - RECOVERED: remove this entry' : '';
    console.log(`  ${e.code || '(no code)'} (${e.dir || 'no dir'}): ${e.reason || '(no reason)'} - owner ${e.owner || '(none)'}, must be empty by ${e.must_be_empty_by || '(none)'}${where}${state}`);
  }
  for (const { e, miss } of defective) console.log(`EXCEPTION REFUSED ${e.code || '(no code)'} (${e.dir || 'no dir'}): ${miss.join('; ')} - it excuses nothing, and the run fails until it is fixed`);
}
const real = debt.filter((r) => r.pctTranslates >= 50);
console.log(`translating (at least half their answers differ from the English key): ${real.length} of ${rows.length}${real.length ? ' - ' + real.map((r) => r.code + ' ' + r.pctTranslates + '%').join(', ') : ''}`);

for (const { r, e } of expired) {
  console.log(`EXCEPTION EXPIRED ${r.code}: it was to be empty by ${e.must_be_empty_by} and ${r.englishOnly} of ${r.total} cells are still the English key, so the hole is closed and this is a failure again`);
}
if (failing.length || expired.length || dupes.length || empty.length || defective.length) {
  console.log('VERDICT FAIL [i18n pack honesty] - a pack that answers in English is not a translated pack, and the answer count says it is; an empty pack is not a locale either');
  process.exit(1);
}
console.log(excused.length
  ? `VERDICT PASS [i18n pack honesty] WITH ${excused.length} DECLARED HOLE(S) - every pack read translates at least half of what it answers except the ${excused.length} named above, each with its owner and the date it must be empty, and no two packs are the same bytes`
  : 'VERDICT PASS [i18n pack honesty] - every pack read translates at least half of what it answers, and no two are the same bytes');
