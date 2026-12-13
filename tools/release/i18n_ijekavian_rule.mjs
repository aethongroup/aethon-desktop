#!/usr/bin/env node
/* hr and bs must not carry ekavian forms. sr may carry either.
 *
 * Why a rule and not a score: the ijekavian/ekavian reflex is a finite, mechanical alternation - Croatian and
 * Bosnian write "provjeriti", "vrijeme", "mlijeko", Serbian writes "proveriti", "vreme", "mleko" - so an
 * ekavian word in an hr or bs pack is a defect by construction, and the same word in sr is ordinary Serbian.
 * The pilot that found bs-BA carrying "proveriti" scored packs against signature words; this does not score
 * anything. It matches exact words against a list and prints what it matched.
 *
 * What it cannot do, and says in its own output:
 *   - it decides only the words in the list. A form it does not carry is not judged, and the count is a count
 *     of those words, not of the language.
 *   - the list holds only forms that are unambiguously ekavian. "vremena" is the same word in both variants, so
 *     it is deliberately absent: a stem rule would have flagged it.
 *   - it says nothing about whether a value is good Croatian, Bosnian or Serbian. Right language, wrong sentence
 *     is still possible, and that is what a native pass is for.
 *
 *   node tools/release/i18n_ijekavian_rule.mjs [--json] [--gate] [--max-report N] [--allow-missing <kind,...>]
 *   node tools/release/i18n_ijekavian_rule.mjs --selftest
 *
 * A surface whose directory does not exist prints COULD NOT RUN and makes --gate exit 3, because a surface that
 * never ran contributes a zero a reader mistakes for clean. --allow-missing names the ones a partial checkout
 * genuinely cannot carry, and prints each skip out loud. FORGE's packs live in aethongroup/forge now; point
 * FORGE_I18N_DIR at that checkout (or run from one where forge/public/i18n exists) instead of relying on the
 * deleted forge-site mirror.
 *
 * Exit: 0 report mode or --gate with nothing found; 1 --gate with an ekavian form in hr or bs; 3 could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

/* Unambiguously ekavian forms only. Each one is a word that Croatian and Bosnian do not write. */
const EKAVIAN = [
  'proveriti', 'proverim', 'proveriš', 'proveri', 'proverite', 'proverimo', 'proverio', 'proverila', 'proverili',
  'provereno', 'proveren', 'proverena', 'provereno', 'provera', 'provere', 'proveru', 'proverom', 'proverama',
  'vreme',
  'mleko', 'mleka', 'mleku', 'mlekom',
  'lepo', 'lep', 'lepa', 'lepi', 'lepoj', 'lepota', 'lepotu', 'lepše', 'najlepše',
  'dete', 'deteta', 'deteu', 'detetom', 'deci', 'decu',
  'reka', 'reke', 'reku', 'rekom', 'rekama',
  'sneg', 'snega', 'snegu', 'snegom',
  'vera', 'vere', 'veru', 'verom', 'veri',
  'mesto', 'mesta', 'mestu', 'mestom', 'mestima',
  'posle', 'nedelja', 'nedelje', 'nedelju', 'nedeljom', 'sreda', 'srede', 'sredu', 'sredom',
  'cena', 'cene', 'cenu', 'cenom', 'cenama',
  'belo', 'bel', 'bela', 'beli', 'belu', 'belom',
  'lek', 'leka', 'leku', 'lekom', 'lekovi', 'lekova', 'lekovima',
  'mesec', 'meseca', 'mesecu', 'mesecom', 'meseci', 'mesecima',
  'sledeći', 'sledeće', 'sledeća', 'sledeću', 'sledećim', 'sledećih',
  'poslednji', 'poslednje', 'poslednja', 'poslednju', 'poslednjim', 'poslednjih',
  'obaveštenje', 'obaveštenja', 'obaveštenju', 'obaveštenjem', 'obaveštenjima',
  'prepodne', 'prepodneva',
  'vek', 'veka', 'veku', 'vekom', 'vekovi', 'vekova',
  'mera', 'mere', 'meru', 'merom', 'merama',
  'želeo', 'želela', 'želeli', 'želelo', 'htela', 'hteli', 'hteo', 'smeo', 'smela', 'smele', 'umeo', 'umela',
  'doneo', 'donela', 'doneli', 'deo', 'dela', 'delu', 'delom', 'delovi', 'delova',
  'vrednost', 'vrednosti', 'vrednostima', 'vredan', 'vredna', 'vredno',
  'svetlost', 'svetlosti', 'cvet', 'cveta', 'cvetovi',
  /* The same alternation in verbs the interface uses constantly: promeni/promijeni, pomeri/pomjeri. */
  'promeni', 'promenite', 'promenimo', 'promenio', 'promenila', 'promenili', 'promena', 'promene', 'promenu', 'promenom',
  'pomeri', 'pomerite', 'pomerimo', 'pomerio', 'pomerila', 'pomeranje', 'pomeranja', 'pomeranjem',
  /* "levo" turned up inside one of this rule's own example strings while the list did not carry it. */
  'levo', 'leva', 'levi', 'levom', 'levim', 'nalevo', 'ulevo',
];
/* Words that are the same in both variants and must never be flagged, kept as a fixture so a later loosening of
   the matching (a stem rule, a prefix rule) fails a test rather than flagging correct Croatian. */
/* Only forms that are genuinely the same word in both variants. The first version of this list also held
   "proverom", "mesto", "mera", "cena", "lek" and "deo", which are ekavian and differ from "provjerom", "mjesto",
   "mjera", "cijena", "lijek" and "dio" - the self-test refused the file, which is what it is for. "vreme" keeps
   only its nominative in the ekavian list because every other case of it is written the same way in Croatian. */
const SHARED = ['vremena', 'vremenu', 'vremenom', 'vremenima'];
const ekSet = new Set(EKAVIAN);
const wordRe = /[\p{L}]+/gu;

/* Each surface names every path it may live at, first one that exists wins, plus an environment variable that
   overrides them. FORGE's site left this repository for aethongroup/forge, and this surface went on reading
   forge-site/i18n - the mirror that left with it - so after that it printed "not present" and contributed
   nothing, which a reader takes for clean. A surface that cannot find its packs now says COULD NOT RUN and the
   run exits 3 unless the caller names it with --allow-missing and says out loud what it skipped. */
const SURFACES = [
  { kind: 'lucid source', dirs: ['lucid-web/i18n'], ext: '.js', locales: { 'hr-HR': 'hr', 'bs-BA': 'bs', 'sr-RS': 'sr' } },
  { kind: 'lucid shipped', dirs: ['lucid-web/l'], ext: '.js', locales: { 'hr-HR': 'hr', 'bs-BA': 'bs', 'sr-RS': 'sr' } },
  { kind: 'prism', dirs: ['prism/desk-src/app/i18n'], ext: '.json', locales: { hr: 'hr', bs: 'bs', sr: 'sr' } },
  { kind: 'forge site', env: 'FORGE_I18N_DIR', dirs: ['forge/public/i18n', '../forge/public/i18n', '../forge-src/public/i18n', 'forge-site/i18n'], ext: '.json', locales: { hr: 'hr', bs: 'bs', sr: 'sr' } },
];
const surfaceDir = (s) => (s.env && process.env[s.env] ? process.env[s.env] : (s.dirs || [s.dir]).find((d) => fs.existsSync(d)) || null);
const surfaceTried = (s) => (s.env && process.env[s.env] ? [process.env[s.env] + ' (from ' + s.env + ')'] : (s.dirs || [s.dir]));
const MUST = new Set(['hr', 'bs']);

function entriesOf(file, ext) {
  const t = fs.readFileSync(file, 'utf8');
  if (ext === '.json') {
    const o = JSON.parse(t);
    return Object.entries(o).filter(([, v]) => typeof v === 'string');
  }
  const m = /window\.LUCIDTR\s*\[[^\]]*\]\s*=/.exec(t);
  if (m) {
    const s = t.indexOf('{', m.index + m[0].length); let d = 0, e = -1, q = false, es = false;
    for (let i = s; i < t.length; i++) { const c = t[i]; if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { e = i; break; } } }
    return Object.entries(JSON.parse(t.slice(s, e + 1))).filter(([, v]) => typeof v === 'string');
  }
  const a = /window\.LUCID_PACK\s*=\s*(\[[\s\S]*?\])\s*;?\s*$/.exec(t.trim());
  if (a) return JSON.parse(a[1]).map((v, i) => [i, v]).filter(([, v]) => typeof v === 'string');
  return null;
}

function selftest() {
  const bad = [];
  const hits = (s) => (String(s).match(wordRe) || []).filter((w) => ekSet.has(w.toLowerCase()));
  if (!hits('Ne mogu proveriti ažuriranja.').includes('proveriti')) bad.push('a known ekavian form must be matched');
  if (hits('Ne mogu provjeriti ažuriranja.').length) bad.push('the ijekavian form must not be matched');
  for (const w of SHARED) if (ekSet.has(w)) bad.push('a form shared by both variants is in the ekavian list: ' + w + ' - it would be flagged in correct Croatian');
  if (hits('Vremena su ista, u vremenu i vremenom.').length) bad.push('a shared inflected form must not be flagged');
  /* The rule's own text is a fixture too. "levo" sat inside this file's example string for an hour while the list
     did not carry it, which is a rule that was never run against its own output. The detector is data rather than
     intuition: a word that the Serbian packs use and the Croatian and Bosnian packs do not is an ekavian
     candidate, and if this file uses one the list has to know it. */
  try {
    const words = (t) => new Set((String(t).toLowerCase().match(/[\p{L}]+/gu) || []));
    const read = (file, ext) => {
      if (!fs.existsSync(file)) return new Set();
      const t = fs.readFileSync(file, 'utf8');
      if (ext === '.json') return words(Object.values(JSON.parse(t)).filter((v) => typeof v === 'string').join(' '));
      const m = /window\.LUCIDTR\s*\[[^\]]*\]\s*=/.exec(t);
      if (m) {
        const a = t.indexOf('{', m.index + m[0].length); let d = 0, e = -1, q = false, es = false;
        for (let i = a; i < t.length; i++) { const c = t[i]; if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { e = i; break; } } }
        return words(Object.values(JSON.parse(t.slice(a, e + 1))).filter((v) => typeof v === 'string').join(' '));
      }
      const arr = /window\.LUCID_PACK\s*=\s*(\[[\s\S]*?\])\s*;?\s*$/.exec(t.trim());
      return arr ? words(JSON.parse(arr[1]).filter((v) => typeof v === 'string').join(' ')) : new Set();
    };
    const sr = new Set([...read('lucid-web/i18n/sr-RS.js', '.js'), ...read('lucid-web/l/sr-RS.js', '.js'), ...read('prism/desk-src/app/i18n/sr.json', '.json'), ...read('forge-site/i18n/sr.json', '.json')]);
    const hrb = new Set([...read('lucid-web/i18n/hr-HR.js', '.js'), ...read('lucid-web/l/hr-HR.js', '.js'), ...read('lucid-web/i18n/bs-BA.js', '.js'), ...read('lucid-web/l/bs-BA.js', '.js'), ...read('prism/desk-src/app/i18n/hr.json', '.json'), ...read('prism/desk-src/app/i18n/bs.json', '.json'), ...read('forge-site/i18n/hr.json', '.json'), ...read('forge-site/i18n/bs.json', '.json')]);
    const own = words(fs.readFileSync(new URL(import.meta.url), 'utf8'));
    /* A word is a candidate only if an alternation of it exists on the other side: replacing an "e" with "ije" or
       "je", or one of those with "e", has to land on a word the Croatian and Bosnian packs actually use. That is
       the signature of the reflex. Without it the check reports ordinary English ("nothing", "try", "check")
       that happens to appear in a Serbian pack, and a check that noisy gets switched off. */
    const variants = (w) => {
      const out = new Set();
      for (let i = 0; i < w.length; i++) {
        if (w[i] === 'e') out.add(w.slice(0, i) + 'ije' + w.slice(i + 1));
        if (w[i] === 'e') out.add(w.slice(0, i) + 'je' + w.slice(i + 1));
      }
      for (const pair of [['ije', 'e'], ['je', 'e'], ['e', 'ije'], ['e', 'je']]) {
        let idx = w.indexOf(pair[0]);
        while (idx >= 0) { out.add(w.slice(0, idx) + pair[1] + w.slice(idx + pair[0].length)); idx = w.indexOf(pair[0], idx + 1); }
      }
      return [...out];
    };
    const candidates = [...own].filter((w) => w.length > 2 && sr.has(w) && !hrb.has(w) && !ekSet.has(w) && !SHARED.includes(w) && variants(w).some((v) => hrb.has(v)));
    const unlisted = candidates;
    if (unlisted.length) bad.push('this file uses ' + unlisted.length + ' word(s) that pair with a Croatian or Bosnian word by the reflex, and the ekavian list does not carry: ' + unlisted.join(', ') + ' - the rule cannot see them in a pack either');
  } catch (e) { bad.push('the self-scan could not run: ' + e.message); }
  /* A fixture for every refusal this file can raise on a run, fired through the file's own entry point so the
     exit code is the product's and not a re-implementation. A refusal nobody has watched fire is a refusal that
     may not work, and tools/ci/lint-fixture-coverage.py counts these lines: each case prints its own PASS line.
     The sentences the refusals build are dynamic (a path, a count), so each case asserts the exit code and a
     fragment of the sentence rather than the whole message - the fragments below are the fixed part of each. */
  try {
    const self = new URL(import.meta.url).pathname;
    const run = (args, cwd) => spawnSync(process.execPath, [self, ...args], { cwd, encoding: 'utf8', env: { ...process.env, FORGE_I18N_DIR: '' } });
    const said = (r) => String(r.stdout) + String(r.stderr);
    const expect = (label, r, code, fragment) => {
      if (r.status === code && said(r).includes(fragment)) console.log('PASS self-test: ' + label + ' -> exit ' + r.status + ' saying ' + JSON.stringify(fragment));
      else bad.push(label + ' - expected exit ' + code + ' saying ' + JSON.stringify(fragment) + ', got exit ' + r.status + ' saying ' + JSON.stringify(said(r).trim().slice(0, 200)));
    };
    /* One level deeper than the temp root on purpose: the surface candidates include ../forge/public/i18n, and
       a fixture in /tmp/<dir> found a real copy at /tmp/forge/public/i18n on this machine, so the "empty"
       directory was not empty and the case measured FORGE's packs instead of nothing. A fixture that can be
       satisfied by a directory it did not create is not a fixture. */
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ijekavian-fixture-'));
    const empty = path.join(root, 'empty');
    fs.mkdirSync(empty);
    expect('a run whose surfaces are all missing refuses instead of reporting a clean zero', run(['--gate'], empty), 3, 'COULD-NOT-RUN');
    expect('naming every missing surface with --allow-missing still refuses when no pack was read', run(['--gate', '--allow-missing', 'lucid source,lucid shipped,prism,forge site'], empty), 3, 'no pack was read');
    expect('--extra pointed at a path that is not a file refuses', run(['--extra', path.join(empty, 'nope.json')], empty), 3, 'is not a file');
    const tree = path.join(root, 'tree');
    const packDir = path.join(tree, 'prism/desk-src/app/i18n');
    fs.mkdirSync(packDir, { recursive: true });
    fs.writeFileSync(path.join(packDir, 'hr.json'), JSON.stringify({ 'a': 'Ne mogu provjeriti ažuriranja.' }));
    fs.writeFileSync(path.join(packDir, 'bs.json'), JSON.stringify({ 'a': 'Ne mogu proveriti ažuriranja.' }));
    const skipped = ['--gate', '--allow-missing', 'lucid source,lucid shipped,forge site'];
    expect('a pack carrying an ekavian form fails the gate', run(skipped, tree), 1, 'ekavian form in an hr or bs value: 1');
    expect('a surface left unaccounted for refuses even when another surface found a hit', run(['--gate'], tree), 3, 'cannot say the packs are clean');
    fs.writeFileSync(path.join(packDir, 'bs.json'), JSON.stringify({ 'a': 'Ne mogu provjeriti ažuriranja.' }));
    expect('the same tree with the ijekavian form passes, so the hit above was the form and not the harness', run(skipped, tree), 0, 'ekavian form in an hr or bs value: 0');
  } catch (e) { bad.push('a fixture could not run: ' + e.message); }
  if (bad.length) { bad.forEach((b) => console.error('self-test FAILED: ' + b)); return 1; }
  console.log('self-test passed: "proveriti" is matched and "provjeriti" is not, none of the forms that are the same word in both variants is in the list, and this file uses no word that only the Serbian packs have without the list carrying it');
  return 0;
}

const argv = process.argv.slice(2);
if (argv.includes('--selftest')) process.exit(selftest());
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const maxReport = Number(opt('max-report', 40));
const asJson = argv.includes('--json');

/* A pack outside the four surfaces - another repository's shipped file - can be judged with --extra, and a run
   that reads nothing refuses rather than reporting zero. The rule printed "0 findings" against aethongroup/forge
   on 2026-12-13 because none of its hard-coded surfaces exist in that repo, which is the same "clean because it
   measured nothing" failure this lane keeps finding. */
const EXTRA = [];
for (let i = 0; i < argv.length; i++) if (argv[i] === '--extra' && argv[i + 1]) EXTRA.push(argv[i + 1]);
const findings = [];
const perSurface = {};
let judged = 0, valuesRead = 0, srEkavian = 0;
const missing = [];
for (const s of SURFACES) {
  const dir = surfaceDir(s);
  if (!dir) { missing.push({ kind: s.kind, tried: surfaceTried(s) }); perSurface[s.kind] = 'COULD NOT RUN'; continue; }
  perSurface[s.kind] = { dir, locales: 0, values: 0, flagged: 0 };
  for (const [name, lang] of Object.entries(s.locales)) {
    const file = path.join(dir, name + s.ext);
    if (!fs.existsSync(file)) continue;
    const entries = entriesOf(file, s.ext);
    if (!entries) { console.error('FAIL [ijekavian rule]: ' + file + ' does not parse'); process.exit(3); }
    perSurface[s.kind].locales++; judged++;
    for (const [key, value] of entries) {
      valuesRead++; perSurface[s.kind].values++;
      const hit = (value.match(wordRe) || []).filter((w) => ekSet.has(w.toLowerCase()));
      if (!hit.length) continue;
      if (MUST.has(lang)) { findings.push({ surface: s.kind, locale: name, key, value, words: hit }); perSurface[s.kind].flagged++; }
      else srEkavian++;   /* Serbian may carry either form; counted, never flagged. */
    }
  }
}
for (const file of EXTRA) {
  if (!fs.existsSync(file)) { console.error('COULD-NOT-RUN: ' + file + ' is not a file, so a zero here would mean nothing'); process.exit(3); }
  const ext = file.endsWith('.json') ? '.json' : '.js';
  const entries = entriesOf(file, ext);
  if (!entries) { console.error('FAIL [ijekavian rule]: ' + file + ' does not parse'); process.exit(3); }
  const lang = /(?:^|[\/.-])(hr|bs)(?:[.-]|$)/.exec(file) ? /(?:^|[\/.-])(hr|bs)(?:[.-]|$)/.exec(file)[1] : null;
  perSurface['extra ' + file] = { locales: 1, values: 0, flagged: 0 };
  for (const [key, value] of entries) {
    valuesRead++; perSurface['extra ' + file].values++;
    const hit = (value.match(wordRe) || []).filter((w) => ekSet.has(w.toLowerCase()));
    if (!hit.length) continue;
    if (!lang || MUST.has(lang)) { findings.push({ surface: 'extra', locale: file, key, value, words: hit }); perSurface['extra ' + file].flagged++; }
    else srEkavian++;
  }
}
/* A surface that could not find its packs measured nothing. Saying so out loud is the whole point: a zero
   from a surface that never ran is the "clean because it measured nothing" failure this rule exists to catch,
   and it has already happened here once. The caller may skip one deliberately with --allow-missing <kind>. */
const allowMissing = [];
for (let i = 0; i < argv.length; i++) if (argv[i] === '--allow-missing' && argv[i + 1]) allowMissing.push(...argv[i + 1].split(','));
for (const m of missing) {
  const skipped = allowMissing.includes(m.kind);
  console.log((skipped ? 'SKIPPED OUT LOUD ' : 'COULD NOT RUN ') + m.kind + ': none of ' + m.tried.join(', ') + ' exists' + (skipped ? ' - named in --allow-missing, so this surface measured nothing and is not counted' : ' - this surface measured nothing'));
}
const unallowed = missing.filter((m) => !allowMissing.includes(m.kind));
if (unallowed.length && argv.includes('--gate')) {
  console.error('COULD-NOT-RUN: ' + unallowed.length + ' surface(s) could not find their packs, so this run cannot say the packs are clean: ' + unallowed.map((m) => m.kind).join(', '));
  process.exit(3);
}
if (!valuesRead) { console.error('COULD-NOT-RUN: no pack was read, so a zero here would mean nothing'); process.exit(3); }
const byLocale = {};
for (const f of findings) byLocale[f.surface + ' ' + f.locale] = (byLocale[f.surface + ' ' + f.locale] || 0) + 1;
if (asJson) console.log(JSON.stringify({ judged, valuesRead, findings: findings.length, byLocale, srEkavianFormsCounted: srEkavian, perSurface, list: findings }, null, 2));
else {
  console.log(`surfaces read: ${Object.entries(perSurface).map(([k, v]) => k + (typeof v === 'string' ? ' (' + v + ')' : ' ' + v.locales + ' locale(s), ' + v.values + ' value(s)')).join(' | ')}`);
  console.log(`ekavian form in an hr or bs value: ${findings.length}`);
  for (const [k, n] of Object.entries(byLocale).sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${n}`);
  for (const f of findings.slice(0, maxReport)) console.log(`  ${f.surface} ${f.locale} ${JSON.stringify(String(f.key).slice(0, 40))} [${f.words.join(',')}] ${JSON.stringify(f.value.slice(0, 70))}`);
  if (findings.length > maxReport) console.log(`  ... and ${findings.length - maxReport} more`);
  console.log(`sr: ${srEkavian} ekavian form(s) counted and not flagged - Serbian writes them, and the rule is silent there by design`);
  console.log('NOT JUDGED: any form not in the list, and anything about whether a value is good Croatian or Bosnian. This counts words, not language.');
  console.log('A count of zero means this list did not match the text, not that the text is clean: the list holds only the alternations somebody wrote down, and a form nobody wrote down is not judged at all.');
}
if (argv.includes('--gate')) process.exit(findings.length ? 1 : 0);
process.exit(0);
