#!/usr/bin/env node
/* Every string the interface asks for must have a slot and a pack entry.

   Why this exists, and the night's lesson in its purest form: filling the object packs would have turned
   the gate green while nothing on screen changed, because t() resolves through a positional tree that never
   carried the key. A gate that measures the file instead of the surface. On 2026-12-10 the union bundle added
   22 strings and nothing failed. They were not in
   i18n-src.json's packs and not in window.LUCID_SRC either, so no language could ever have translated
   them: the release gate found the packs short a night later, and the positional tree had no slot for
   them at all. Two lists can drift from each other and from the packs in three directions, and this
   checks all three on every commit that touches either:

     1. a declared key (i18n-src.json) that a pack does not carry        -> that language shows English
     2. a slot (window.LUCID_SRC) that the declared list does not carry   -> no pack can ever hold it
     3. a slot that no pack carries                                       -> the interface asks, nothing answers

   It is deliberately this narrow: the wider pack gate is red on packs that predate it for reasons that
   belong to other lanes, and a check that ships red is a check nobody reads. This one is green the day
   the packs carry every key, and it goes red on the 23rd key in the same commit that adds it.

     node tools/release/i18n-key-parity.mjs
     node tools/release/i18n-key-parity.mjs --web lucid-web

   THE DEBT RECORD IS PER PRODUCT. --debt defaults to LUCID's record, which is right only for LUCID;
   CI passes the matching one for every product. A hand run against another tree refuses rather than
   reporting LUCID's ~90 entries as that tree's gaps. Pass --debt <record>, or --debt none on purpose.
     node tools/release/i18n-key-parity.mjs --fault     # plant a missing key and prove the check fails
*/
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const WEB = opt('web', 'lucid-web');
const dir = opt('dir', path.join(WEB, 'i18n'));   // a tree that keeps its packs elsewhere (ORION: lang/)
/* Two pack shapes ship in this fleet, and the question is the same in both: does every string the interface
   asks for have a slot and an entry in every pack? LUCID's packs are .js files wrapping a window.LUCIDTR
   object, and its key space is i18n-src.json with the positional LUCID_SRC beside it. CORTEX and PRISM serve
   plain .json packs keyed by the English sentence, and the tree's own English pack (i18n/en.json) is the key
   space; there are no positional slots there, so the two slot checks do not apply and the run says so
   instead of reporting an empty pass. The shape is detected from the tree and can be forced with
   --shape lucid|json, because a check that guesses wrong has to be easy to overrule. */
const SHAPE = opt('shape', (() => {
  const i18n = path.join(WEB, 'i18n');
  if (fs.existsSync(path.join(i18n, 'en.json')) && !fs.existsSync(path.join(WEB, 'i18n.js'))) return 'json';
  /* STASH's packs are .properties: one key=value per line, keyed by the key name rather than by an English
     sentence, and with no positional slot list. Before this shape existed the instrument could not read that
     tree at all, so STASH was the one product with no shortfall - not because it had none, but because nothing
     could count it. A number nobody can take is not a number. */
  if (fs.existsSync(path.join(dir, 'en.properties'))) return 'properties';
  return 'lucid';
})());
const EXT = SHAPE === 'json' ? '.json' : SHAPE === 'properties' ? '.properties' : '.js';

function loadProperties(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const s = line.trimEnd();
    if (!s.trim() || s.trimStart()[0] === '#' || s.trimStart()[0] === '!') continue;
    const i = s.indexOf('=');
    if (i < 0) continue;
    out[s.slice(0, i).trim()] = s.slice(i + 1).trim();
  }
  return out;
}
function loadPack(code) {
  if (SHAPE === 'properties') {
    try { return loadProperties(path.join(dir, code + '.properties')); } catch (e) { return null; }
  }
  if (SHAPE === 'json') {
    try { return JSON.parse(fs.readFileSync(path.join(dir, code + '.json'), 'utf8')); } catch (e) { return null; }
  }
  const t = fs.readFileSync(path.join(dir, code + '.js'), 'utf8');
  const m = t.indexOf('window.LUCIDTR[');
  if (m < 0) return null;
  let i = t.indexOf('=', m); i = t.indexOf('{', i);
  let d = 0, j = i;
  while (j < t.length) { if (t[j] === '{') d++; else if (t[j] === '}') { d--; if (!d) break; } j++; }
  try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; }
}
let declared, SRC = [];
if (SHAPE === 'properties') {
  declared = Object.keys(loadProperties(path.join(dir, 'en.properties')));
} else if (SHAPE === 'json') {
  declared = Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8')));
} else {
  declared = JSON.parse(fs.readFileSync(path.join(WEB, 'i18n-src.json'), 'utf8')).keys;
  const ij = fs.readFileSync(path.join(WEB, 'i18n.js'), 'utf8');
  const m = ij.match(/window\.LUCID_SRC\s*=\s*(\[[\s\S]*?\]);/);
  SRC = m ? JSON.parse(m[1]) : [];
}
const filesFound = fs.readdirSync(dir).filter((f) => f.endsWith(EXT));
const codes = filesFound.map((f) => f.slice(0, -EXT.length))
  .filter((c) => c !== 'en' && (SHAPE !== 'lucid' ? true : fs.readFileSync(path.join(dir, c + '.js'), 'utf8').includes('window.LUCIDTR['))).sort();

const fails = [];
const declaredSet = new Set(declared), srcSet = new Set(SRC);
for (const k of SRC) if (!declaredSet.has(k)) fails.push('slot with no declared key: ' + JSON.stringify(k).slice(0, 90) + ' - no pack can ever hold it, because packs are generated from i18n-src.json');
if (argv.includes('--fault')) declared.push('A key nothing carries, planted to prove the check goes red');

/* --parse-fault: prove this check goes red on a pack that does not parse.
   Measured 2026-12-15: LUCID's ar-EG.js carried a trailing comma ("Download" was added to a pack that is
   JavaScript wrapping JSON - valid JS, invalid JSON), the LUCID deploy refused it at 28191c3, and this check
   would have named it: "FAIL ar-EG: pack does not parse". Nothing ran it on that path, so the defect reached a
   deploy. The rule is only worth having if it is proved to fail, so this plants the same shape in a throwaway
   copy of the tree and requires the child run to name the pack. */
if (argv.includes('--parse-fault')) {
  const os = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'parse-fault-'));
  fs.cpSync(WEB, tmp, { recursive: true });
  const packDir = path.join(tmp, path.basename(dir));
  const victim = fs.readdirSync(packDir).filter((f) => f.endsWith(EXT)).sort()[0];
  const victimPath = path.join(packDir, victim);
  const text = fs.readFileSync(victimPath, 'utf8');
  const close = text.lastIndexOf('}');
  const head = text.slice(0, close).replace(/,\s*$/, '');
  fs.writeFileSync(victimPath, head + ',\n' + text.slice(close));
  let out = '';
  let rc = 0;
  try {
    out = execFileSync(process.execPath, [process.argv[1], '--web', tmp, '--dir', path.join(tmp, path.basename(dir))], { encoding: 'utf8' });
  } catch (e) { rc = e.status || 1; out = String(e.stdout || '') + String(e.stderr || ''); }
  const named = /FAIL [^:]+: pack does not parse/.test(out);
  console.log(rc === 0 ? 'FAIL: a pack with a trailing comma was counted as fine' : named ? `ok: the planted ${victim} was refused as "pack does not parse"` : 'FAIL: the check went red but did not name the pack that does not parse');
  process.exit(rc !== 0 && named ? 0 : 1);
}

/* --expiry-fault (and inside --self-test): prove the date on a debt is a rule and not a field.
   Three records over the same two-key tree: one entry with no date, one whose date has passed, one whose date
   has not. The first two must be refused and named; the third must pass, or the rule is just "always red" and
   would be switched off. Run as a child so it measures the same path CI runs, not a copy of it. */
async function expirySelfTest() {
  const os = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'debt-expiry-'));
  const web = path.join(tmp, 'web');
  const packDir = path.join(web, 'lang');
  fs.mkdirSync(packDir, { recursive: true });
  fs.writeFileSync(path.join(packDir, 'en.properties'), 'greet=Hello\nbye=Bye\n');
  fs.writeFileSync(path.join(packDir, 'ar.properties'), 'greet=\u0645\u0631\u062d\u0628\u0627\n');
  const run = (entry) => {
    const debtPath = path.join(tmp, 'debt-' + Math.random().toString(36).slice(2) + '.json');
    fs.writeFileSync(debtPath, JSON.stringify({ why: 'fixture', measured: 'fixture', owner: 'fixture', entries: { bye: entry } }));
    let out = '', rc = 0;
    try {
      out = execFileSync(process.execPath, [process.argv[1], '--web', web, '--dir', packDir, '--debt', debtPath], { encoding: 'utf8' });
    } catch (e) { rc = e.status || 1; out = String(e.stdout || '') + String(e.stderr || ''); }
    return { rc, out };
  };
  const st_ok = (m) => console.log('ok: ' + m);
  const st_bad = (m) => console.log('SELF-TEST FAIL: ' + m);
  let bad = 0;
  const undated = run({ packs: 1, class: 'keyset_drift' });
  if (undated.rc !== 0 && /with no expiry date/.test(undated.out)) st_ok('an entry with no expiry date was refused and named');
  else { st_bad('an undated debt entry passed the gate (rc=' + undated.rc + ')'); bad++; }
  const past = run({ packs: 1, class: 'keyset_drift', expires: '2020-01-01' });
  if (past.rc !== 0 && /expired on 2020-01-01/.test(past.out)) st_ok('an entry whose date has passed was refused, and the date was named');
  else { st_bad('an expired debt entry passed the gate (rc=' + past.rc + ')'); bad++; }
  const future = run({ packs: 1, class: 'keyset_drift', expires: '2099-01-01' });
  if (future.rc === 0) st_ok('a dated entry that has not expired still passes, so the rule is a date and not a red');
  else { st_bad('a live dated entry was refused, so the rule would just be red always (rc=' + future.rc + ')'); bad++; }
  return bad === 0;
}

/* --properties-fault: prove the .properties shape goes red on a key nothing carries.
   STASH's packs are .properties and before 2026-12-16 this instrument could not read them at all, so "no
   figure" was written down as "none". Reading a shape and refusing a gap in it are two different rules,
   and the second needs its own case: this builds a two-key tree in a temp directory, plants a declared key
   that no pack carries with --fault, and requires the child run to name it as absent from the record. */
if (argv.includes('--properties-fault') || argv.includes('--self-test')) {
  const os = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'props-fault-'));
  const web = path.join(tmp, 'web');
  const packDir = path.join(web, 'lang');
  fs.mkdirSync(packDir, { recursive: true });
  fs.writeFileSync(path.join(packDir, 'en.properties'), 'greet=Hello\nbye=Bye\n');
  fs.writeFileSync(path.join(packDir, 'ar.properties'), 'greet=مرحبا\n');
  const debtPath = path.join(tmp, 'debt.json');
  fs.writeFileSync(debtPath, JSON.stringify({ why: 'fixture', measured: 'fixture', owner: 'fixture', entries: { bye: { packs: 1, class: 'keyset_drift' } } }));
  let out = '';
  let rc = 0;
  try {
    out = execFileSync(process.execPath, [process.argv[1], '--web', web, '--dir', packDir, '--debt', debtPath, '--fault'], { encoding: 'utf8' });
  } catch (e) { rc = e.status || 1; out = String(e.stdout || '') + String(e.stderr || ''); }
  const named = /absent from the debt record: "A key nothing carries/.test(out);
  const parsed = /properties shape/.test(out);
  const st_ok = (m) => console.log('ok: ' + m);
  const st_bad = (m) => console.log('SELF-TEST FAIL: ' + m);
  if (rc !== 0 && named && parsed) {
    st_ok('a planted key on a .properties tree was refused by name, and the tree was read as the properties shape');
    const dates = await expirySelfTest();
    process.exit(dates ? 0 : 1);
  }
  st_bad('the .properties tree did not refuse a planted key by name (rc=' + rc + ')');
  process.exit(1);
}

/* The shortfall is counted per key and compared with the declared debt, not with zero.
   Zero was the wrong target: it made the gate red for a gap the whole fleet already knows about,
   and a gate that stays red for a known reason stops being read - so it cannot report the accidental
   gap it exists to catch. The debt record is the count, so an accident still fails and a fix moves
   the number in the same commit that moves the packs. */
/* THE DEBT RECORD IS PER PRODUCT, AND THIS DEFAULT IS LUCID'S. CI passes --debt for every product, so a
   workflow run is right; a hand run against another tree inherits LUCID's entries and reports ~90 gaps
   that belong to a different product, which is a report about the wrong tree in the same words as a real
   one. That is the destination trap in another shape: a default that is right in one place and silent
   everywhere else. So when the record's own `owner` does not name the web tree being measured, this
   refuses instead of defaulting - pass --debt, or pass --debt none to measure against nothing on purpose. */
const DEBT_ARG = opt('debt');
const DEBT_PATH = DEBT_ARG || path.join('tools', 'release', 'i18n-key-parity-debt.json');
let debt = { entries: {} };
/* A tree this check has never been pointed at has no record yet. That is not a failure and it is not a
   pass either: a missing record starts empty, so every short key is reported as absent from it - the
   honest first-run answer - while a record that exists and does not parse is still a failure. */
if (DEBT_ARG === 'none') {
  console.log('note: --debt none, so this run measures the gap against nothing on purpose');
} else if (fs.existsSync(DEBT_PATH)) {
  try { debt = JSON.parse(fs.readFileSync(DEBT_PATH, 'utf8')); }
  catch (e) { fails.push('debt record unreadable at ' + DEBT_PATH + ': ' + e.message); }
  const owner = String(debt.owner || '');
  const web = String(opt('web') || '');
  if (!DEBT_ARG && owner && web && !owner.includes(web.split('/')[0]) && !web.includes(owner.split('/')[0])) {
    console.error('FAIL: the debt record at ' + DEBT_PATH + ' belongs to "' + owner + '" and this run measures "' + web + '".');
    console.error('      The record is per product: pass --debt <this product\'s record>, or --debt none to measure against nothing.');
    console.error('      Refusing rather than reporting another product\'s gaps as this tree\'s.');
    process.exit(2);
  }
} else {
  console.log('note: no debt record at ' + DEBT_PATH + ', so this run measures the gap with nothing recorded');
}
const recorded = debt.entries || {};

/* A DEBT WITH NO DATE IS A DECISION NOBODY HAS TO MAKE. The record may only shrink and a new entry must say
   why, and both of those were true on 2026-12-25 while one string sat in 54 packs with nothing that would
   ever bring it down: the entry said "owed to a person", which is true, and there was no date by which the
   person had to be found, so the next new string could stop at whatever number it stopped at and be absorbed
   the same way. So every entry carries an expiry date. The gate prints the count and the expiry for each
   string it is carrying, and an entry whose date has passed fails: a debt is a promise with a date, not a
   place where a gap goes to be forgotten. */
const TODAY = new Date().toISOString().slice(0, 10);
const undated = [], expired = [];
for (const [k, v] of Object.entries(recorded)) {
  if (!v || !v.expires) undated.push(k);
  else if (String(v.expires) < TODAY) expired.push({ k, expires: String(v.expires) });
}

/* THE RECORD MAY ONLY SHRINK, AND THIS IS WHERE THAT IS ENFORCED RATHER THAN PROMISED. The file's own why line
   has said "the count may only shrink" since it was written, and a sentence in a record is not a guard: anyone
   can raise a number to turn a red build green, and the commit that does it looks like housekeeping. So the
   record in this tree is compared with the one in HEAD, the version it replaces. An entry whose packs count went
   up is refused. A NEW entry is allowed only when it says why, which is the difference between declaring a
   string that needs a person and parking a problem. --write-debt skips this, since rewriting the record is
   exactly the act it guards. */
const WRITE_DEBT_EARLY = opt('write-debt', '');
if (!WRITE_DEBT_EARLY && DEBT_ARG !== 'none' && fs.existsSync(DEBT_PATH)) {
  let prev = null;
  try {
    prev = JSON.parse(execFileSync('git', ['show', 'HEAD:' + DEBT_PATH], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch { prev = null; }
  if (prev && prev.entries) {
    for (const [k, v] of Object.entries(debt.entries || {})) {
      const was = prev.entries[k];
      const now = Number(v && v.packs) || 0;
      if (!was) {
        if (!v || !v.why) fails.push('the debt record declares a new string with no reason: ' + JSON.stringify(k).slice(0, 90) + ' - a new entry must say why it needs a person');
        continue;
      }
      const before = Number(was.packs) || 0;
      if (now > before) fails.push('the debt record grew for ' + JSON.stringify(k).slice(0, 80) + ': ' + before + ' pack(s) in HEAD, ' + now + ' here - the count may only shrink, so a person cannot widen it to make a build green');
    }
  }
}

const measured = {};
let checked = 0;
for (const code of codes) {
  const pack = loadPack(code);
  if (!pack) { fails.push(code + ': pack does not parse'); continue; }
  checked++;
  const missing = declared.filter((k) => !(k in pack));
  for (const k of missing) measured[k] = (measured[k] || 0) + 1;
}

/* The record is written by the instrument that measures it, never re-derived by a second script. On
   2026-12-15 a hand script rebuilt PRISM's record from a different traversal and wrote 2 cells where this
   check measured 630, so the gate went red on its own baseline. --write-debt takes the numbers from the same
   loop the check just ran, and says so in the file. */
const WRITE_DEBT = opt('write-debt', '');
/* A rewritten record carries a date on every entry it writes, so the instrument cannot produce an undated debt. */
const WRITE_EXPIRES = opt('expires', '') || new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
if (WRITE_DEBT) {
  const rec = {
    why: 'Known shortfall for ' + WEB + ', measured by tools/release/i18n-key-parity.mjs (' + SHAPE + ' shape). '
      + 'One entry per string with the number of packs that do not carry it. The count may only shrink: a key short '
      + 'in more packs than recorded, or a key absent from this file, is red on the push that does it.',
    measured: new Date().toISOString() + ', i18n-key-parity.mjs --web ' + WEB + ' over ' + checked + ' pack(s) against '
      + declared.length + ' English key(s): ' + Object.values(measured).reduce((a, b) => a + b, 0) + ' cell(s) short across '
      + Object.keys(measured).length + ' string(s).',
    owner: 'the language lane',
    entries: Object.fromEntries(Object.entries(measured).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, { packs: n, class: 'keyset_drift', expires: WRITE_EXPIRES }])),
  };
  fs.writeFileSync(WRITE_DEBT, JSON.stringify(rec, null, 1) + '\n');
  console.log('debt record written to ' + WRITE_DEBT + ': ' + Object.keys(measured).length + ' string(s), ' + rec.measured.split(': ')[1]);
}
/* The counts a reader needs before any per-key list: how much is short, over how many strings, in how many
   packs read. A list of keys without this line is a shape without a size. */
const totalCells = Object.values(measured).reduce((a, b) => a + b, 0);
console.log('measured: ' + totalCells + ' cell(s) short across ' + Object.keys(measured).length + ' key(s) in ' + checked + ' pack(s) read');
const grown = [], shrunk = [], added = [];
for (const [k, n] of Object.entries(measured)) {
  const was = recorded[k] ? recorded[k].packs : 0;
  if (n > was) (was === 0 ? added : grown).push({ k, n, was });
}
for (const [k, v] of Object.entries(recorded)) {
  const now = measured[k] || 0;
  if (now < v.packs) shrunk.push({ k, n: now, was: v.packs });
}
for (const a of added) fails.push('key short in ' + a.n + ' pack(s) and absent from the debt record: ' + JSON.stringify(a.k).slice(0, 90) + ' - either the key is new and its packs must land with it, or a pack lost it');
for (const g of grown) fails.push('key short in ' + g.n + ' pack(s), the record says ' + g.was + ': ' + JSON.stringify(g.k).slice(0, 90) + ' - a pack lost a key it had');

const cls = (k) => (recorded[k] ? recorded[k].class : 'unrecorded');
const sumBy = (pred) => Object.entries(measured).filter(([k]) => pred(k)).reduce((n, [, v]) => n + v, 0);
const decisionCells = sumBy((k) => cls(k) === 'decision');
const driftCells = sumBy((k) => cls(k) === 'keyset_drift');
/* EVERY CLASS THE RECORD USES, PRINTED WITH ITS SIZE. A class that exists in the file and nowhere on the
   screen is a green whose only record of what it is not measuring is a field nobody opens. The three named
   classes keep their own sentences below; this map is what stops a fourth one from being invisible, and it is
   also what the closing total is computed from, so a class the printer does not know cannot be left out of
   the arithmetic either. */
const classCells = {}, classStrings = {};
for (const [k, n] of Object.entries(measured)) {
  const c = cls(k);
  classCells[c] = (classCells[c] || 0) + n;
  classStrings[c] = (classStrings[c] || 0) + 1;
}

/* A green has to name its coverage, or "0 problems" and "0 packs checked" read the same. */
console.log('asked ' + declared.length + ' declared key(s) and ' + SRC.length + ' slot(s) of ' + checked + ' pack(s) in ' + dir
  + ' (' + SHAPE + ' shape, ' + checked + ' of ' + codes.length + ' pack file(s) read of ' + filesFound.length + ' found)'
  + (SHAPE === 'json' || SHAPE === 'properties' ? ' - keyed packs, so the slot checks do not apply to this tree' : ''));
if (!checked) { console.log('FAIL: no pack was checked, so a green here would mean nothing'); process.exit(2); }
/* THE COUNT AND THE DATE, ON THE SCREEN EVERY RUN. A number a reader has to open the record to find is a
   number nobody reads, and the two facts that decide whether a debt is being worked are how many cells it
   still covers and when it stops being allowed to. */
const soonest = Object.values(recorded).filter((v) => v && v.expires).map((v) => String(v.expires)).sort()[0];
for (const [k, v] of Object.entries(recorded)) {
  if (!v || v.class !== 'decision') continue;
  const shown = k.length > 60 ? JSON.stringify(k.slice(0, 60)) + ' ...' : JSON.stringify(k);
  console.log('owed to a person: ' + (Number(v.packs) || 0) + ' pack(s) still short of ' + shown
    + ', expiry ' + (v.expires || 'NOT DATED'));
}
/* WHAT A DECLARED SHORTFALL IS MADE OF, PER PACK AND PER REASON. A record that says "19 packs" and stops
   cannot tell a refusal from a rule, and the two need different people: one needs the door to support a
   language, the other needs a reader. When an entry carries packs_by_class, the classes are named with their
   packs, so a passing run says out loud what it is not measuring. */
for (const [k, v] of Object.entries(recorded)) {
  if (!v || !v.packs_by_class) continue;
  const short = measured[k] || 0;
  if (!short) continue;
  const shown = k.length > 60 ? JSON.stringify(k.slice(0, 60)) + ' ...' : JSON.stringify(k);
  const parts = Object.entries(v.packs_by_class).map(([c, list]) => {
    const names = Array.isArray(list) ? list : [];
    return names.length + ' ' + c.replace(/_/g, ' ') + ' (' + names.join(', ') + ')';
  });
  console.log('declared short, by reason: ' + shown + ' - ' + short + ' pack(s): ' + parts.join('; ')
    + ' | expiry ' + (v.expires || 'NOT DATED'));
}
for (const [c, cells] of Object.entries(classCells)) {
  if (c === 'decision' || c === 'keyset_drift') continue;
  console.log('known debt, class ' + c + ': ' + cells + ' cell(s) on ' + classStrings[c] + ' string(s)');
}
if (soonest) console.log('debt expiry: the soonest of ' + Object.keys(recorded).length + ' entr(y/ies) ends ' + soonest
  + (expired.length ? ', and ' + expired.length + ' have already ended' : ''));
for (const k of undated) fails.push('the debt record carries ' + JSON.stringify(k).slice(0, 80) + ' with no expiry date - a debt with no date is a decision nobody has to make, so give it one');
for (const e of expired) fails.push('the debt for ' + JSON.stringify(e.k).slice(0, 80) + ' expired on ' + e.expires + ' and the cells are still short - fill them, or re-date it in a commit that says why the date moved');
console.log('known debt, counted: ' + decisionCells + ' cell(s) on ' + new Set(Object.keys(measured).filter((k) => cls(k) === 'decision')).size + ' untranslated string(s) that need a person, and ' + driftCells + ' cell(s) of keyset drift on ' + new Set(Object.keys(measured).filter((k) => cls(k) === 'keyset_drift')).size + ' string(s) that older packs never received (mechanical top-up)');
if (shrunk.length) {
  for (const s of shrunk.slice(0, 10)) console.log('STALE ' + JSON.stringify(s.k).slice(0, 80) + ': the record says ' + s.was + ' pack(s) short, measured ' + s.n);
  if (shrunk.length > 10) console.log('... and ' + (shrunk.length - 10) + ' more');
  fails.push('the debt record is stale in ' + shrunk.length + ' key(s): the shortfall got smaller, so rebuild tools/release/i18n-key-parity-debt.json in this same commit. A stale count that is too high would hide the next regression.');
}
if (fails.length) {
  for (const f of fails.slice(0, 40)) console.log('FAIL ' + f);
  if (fails.length > 40) console.log('... and ' + (fails.length - 40) + ' more');
  console.log('FAIL: ' + fails.length + ' problem(s) beyond the declared debt');
  process.exit(1);
}
const declaredCells = Object.values(classCells).reduce((a, b) => a + b, 0);
console.log('ok: every declared key and every slot is accounted for across all ' + checked + ' packs, and the shortfall is exactly the declared debt (' + declaredCells + ' cell(s) over ' + Object.keys(classCells).length + ' class(es))');
