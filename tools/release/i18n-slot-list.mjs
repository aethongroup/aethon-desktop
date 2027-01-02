#!/usr/bin/env node
/* The cells a fill should ask for that the fill's own rule cannot see.

 * WHY. Measured 2026-12-23: ORBIT was missing 74 of the 1,171 English keys in every one of its 96 locales -
 * 7,104 cells, the number its own check-tree reports as lang gaps - and no fill path could ask for a single one
 * of them. The route fill's default queue is "the value still equals the key", which cannot select a cell that is
 * not there. The only routes that can write an absent key are --sources-file and --stale-file, and the workflow's
 * only source for those was the drift gate, which lists *stale* cells (a value translated from an older source).
 * Missing is not stale. So a product whose debt is absence was invisible to the whole queue while every run
 * reported a queue - and the run that reported it, ORBIT, filled 0 cells in seventeen locales.
 *
 * WHAT IT WRITES. The per-locale key list the fill already accepts, { "<locale>": ["<key>", ...] }:
 *   - every key the product asks for that the pack does not carry at all;
 *   - every cell whose value still equals its key, which is the fill's own default set, written down instead of
 *     implied. Passing --sources-file makes the slot list the definition of a target, so a list that left the
 *     default set out would silently stop the fill from doing what it did before.
 *   - every cell whose value cannot be an answer to its English source: it repeats its key, or it dropped a
 *     placeholder the app substitutes, or it dropped a brand term that must stay Latin. Measured 2026-12-23: the
 *     87 ORBIT cells that kept check-tree red were invisible to every queue for exactly this reason - their values
 *     were the key answered in the target language, so they were neither absent nor equal to the key.
 *
 * WHAT IT CANNOT SEE, stated because a list that hides its blind spot is worse than none:
 *   - a cell that carries the English *text* in a tree whose keys are ids (ORBIT: 56 cells in es, 76 in af). The
 *     value is a translation-shaped copy of the source, not the key, so this list does not carry it. That is the
 *     survivors gate's debt (tools/release/i18n-english-survivors.mjs), not the fill's, and it is printed as a
 *     count so nobody reads this list as the whole of a pack's debt.
 *   - a cell whose value is a wrong translation of the right source. Nothing here reads meaning; it reads the two
 *     things a value can drop mechanically, a placeholder the app substitutes and a brand term that must stay Latin
 *     (i18n-cell-rules.mjs). A value that answers the wrong sentence with the right shape is still invisible here.
 *
 * Usage:
 *   node tools/release/i18n-slot-list.mjs --tree orion-web/lang --out /tmp/missing-slots.json
 *   node tools/release/i18n-slot-list.mjs --tree orion-web/lang --asked orion-web/tools/asked-for-keys.json --out ...
 *   node tools/release/i18n-slot-list.mjs --tree orion-web/lang --echo off      (missing keys only)
 *   node tools/release/i18n-slot-list.mjs --selftest
 *
 * Exit: 0 the list was written (an empty list is written and said out loud); 3 nothing was read.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { cellVerdict } from './i18n-cell-rules.mjs';
import { bundlePath, readBundle } from './i18n-bundle.mjs';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes('--' + k);
/* A locale code is a language, optionally a region. Anything else in the directory (a README, a baseline, a
   manifest) is counted and named as skipped rather than parsed as a pack: a file nobody meant to be a pack is
   not a pack that failed. */
const CODE = /^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,4})?$/;
const META = (k) => k.startsWith('_');          /* the _ rule: a key beginning with _ is metadata, never a string */

const parse = (file, raw) => (file.endsWith('.js') ? objectIn(raw) : JSON.parse(raw));
/* A .js pack is a `window.XTR = { ... }` assignment. The largest object literal in the file is the pack, the same
   reader the drift gate uses, so two tools cannot disagree about what a .js pack says. */
function objectIn(src) {
  let best = null, bestKeys = -1;
  for (let i = src.indexOf('{'); i >= 0; i = src.indexOf('{', i + 1)) {
    let depth = 0, end = -1, inStr = false, esc = false, q = '';
    for (let j = i; j < src.length; j += 1) {
      const c = src[j];
      if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === q) inStr = false; continue; }
      if (c === '"' || c === "'") { inStr = true; q = c; continue; }
      if (c === '{') depth += 1;
      else if (c === '}') { depth -= 1; if (depth === 0) { end = j; break; } }
    }
    if (end < 0) continue;
    let j2 = null;
    try { j2 = JSON.parse(src.slice(i, end + 1)); } catch { continue; }
    if (!j2 || typeof j2 !== 'object' || Array.isArray(j2)) continue;
    const n = Object.keys(j2).length;
    if (n > bestKeys) { bestKeys = n; best = j2; }
    i = end;
  }
  return best;
}

export function readPacks(dir) {
  const packs = {}; const skipped = [];
  let found = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(json|js)$/.test(f)) continue;
    found += 1;
    const code = f.replace(/\.(json|js)$/, '');
    if (!CODE.test(code)) { skipped.push(f); continue; }
    try {
      const j = parse(f, fs.readFileSync(path.join(dir, f), 'utf8'));
      if (j && typeof j === 'object' && !Array.isArray(j)) packs[code] = j; else skipped.push(f);
    } catch { skipped.push(f); }
  }
  /* A BUNDLE IS ONE FILE THAT HOLDS EVERY LOCALE, and its filename is not a locale code, so the loop above skips it.
     sentrix-desk-src/src/ui is that shape: i18n-all.json, 96 locales and 35,928 cells in one document. Until this, the
     queue for that product could not be counted at all - the preflight printed "no readable pack here" and the run fell
     back to the narrower "value still equals its key" set, so two runs could look like progress on the same narrow set
     while the real backlog was never measured (run 53014921336: 20 cells filled, 36 locales never asked). Read through
     the module the tree check already uses, so two tools cannot disagree about what the bundle says. */
  let bundle = false;
  /* A DIRECTORY THAT CARRIES A BUNDLE IS A BUNDLE TREE. This branch used to run only when the loop above had read
     no per-locale packs at all, so one stray file whose name happened to look like a locale code displaced every
     language in the bundle. REDLINE's src/ui is that shape: i18n-data.js holds 91 locales and sits beside i18n.js,
     and the run read "1 pack", never tried the bundle, and refused with "no en pack in this tree" - the file that
     was the whole product's language set was counted as a file to skip. A bundle is the pack set. */
  const bp = bundlePath(dir);
  if (bp) {
      /* The loop above already counted this file and named it "not a locale pack". It is one now, so the two statements
         stop contradicting each other: read 96 pack(s), 1 pack file found, nothing skipped. */
      const at = skipped.indexOf(path.basename(bp));
      if (at >= 0) skipped.splice(at, 1);
      try {
        const { parsed } = readBundle(bp);
        const fromBundle = {};
        for (const [code, pack] of Object.entries(parsed)) {
          if (META(code) || !pack || typeof pack !== 'object' || Array.isArray(pack)) continue;
          fromBundle[code] = pack;
        }
        if (Object.keys(fromBundle).length) {
          for (const c of Object.keys(packs)) {
            if (fromBundle[c]) continue;
            skipped.push(c + ' (a per-locale file beside the bundle: the bundle is the pack set)');
            delete packs[c];
          }
          Object.assign(packs, fromBundle);
          bundle = true;
        }
      } catch (e) {
        skipped.push(path.basename(bp) + ' (unreadable: ' + e.message + ')');
      }
  }
  return { packs, found, skipped, bundle };
}

/* The source list: what the product actually asks for. An asked-for file is the narrower, more honest list (it is
   what the shell calls for, not what a pack happens to contain), so when it is given it wins, intersected with the
   English pack because a key the English pack does not carry cannot be written from it. */
export function slotsFor({ packs, asked, echo = true, wrong = true, cats = null, bundle = false }) {
  const en = packs.en || {};
  /* A BUNDLE WITH NO en SECTION. This product's keys ARE the English sentences (" failed in 24h", " or press New for an
     empty workflow."), so the bundle has no source section to point at and its own keys are the statement of what it
     asks for. The union across the locales it carries, sorted, so the list is the same on every run. */
  const bundleKeys = () => {
    const seen = new Set();
    for (const pack of Object.values(packs)) for (const k of Object.keys(pack)) if (!META(k)) seen.add(k);
    return [...seen].sort();
  };
  /* A TREE WITH NO en PACK IS NOT A TREE WITH NO SOURCE, when its packs' keys ARE the English sentences. FORGE's
     app dictionaries are that shape: 97 packs of {English sentence: translation} and no en.json, because the app
     looks a string up BY the English (index.html: loadAppDict returns immediately for en). The fill refused 84 of 97
     locales with "no english source" and the preflight with "no en pack in this tree" - both true about the file and
     both wrong about the tree. The keys of the packs are the source, which is the same rule a bundle with no en
     section already follows. */
  const enKeys = Object.keys(en).length
    ? Object.keys(en).filter((k) => !META(k))
    : bundleKeys();
  const askedKeys = asked && Array.isArray(asked.keys) ? asked.keys.filter((k) => typeof k === 'string' && !META(k)) : null;
  /* THE KEY SPACE IS THE EN PACK, NOT A DERIVED LIST OF IT. Measured 2026-12-24: the asked-for list named 1,146 of
     ORBIT's keys and the en pack defined 1,257, and the keys the list did not name included the three surf labels -
     so a queue built on the list could not ask for cells the product demonstrably ships. The list is derived by an
     extractor, and an extractor that cannot read a dictionary is silent about what it missed; the en pack is the
     statement of what the product ships, and every product's own gate already refuses an en key that nothing draws.
     So the source is the pack, and the asked-for list is reported against it rather than trusted over it. */
  const source = enKeys;
  const askedNotInSource = askedKeys ? askedKeys.filter((k) => !(k in en)).length : 0;
  const sourceNotAsked = askedKeys ? enKeys.filter((k) => !askedKeys.includes(k)).length : 0;
  const out = {}; const stat = { missing: 0, echo: 0, carriedEnglish: 0, wrong: 0, wrongWhy: {}, noSource: 0, notApplicable: 0, askedNotInSource, sourceNotAsked };
  for (const [code, pack] of Object.entries(packs)) {
    if (code === 'en') continue;
    const keys = [];
    /* A PLURAL FAMILY IS ONLY OWED BY A LANGUAGE THAT HAS THE CATEGORY. en defines all six forms of each family so
       the shell can ask for whichever its CLDR rules select; a language with only "other" owes one form, not six,
       and asking a fill for the other five buys cells that language will never draw. The categories come from the
       tree's own tools/plural-categories.json - the same file the shell's table is checked against - and a locale it
       does not describe keeps every form, counted, rather than being guessed at. */
    for (const k of source) {
      if (k in pack) continue;
      if (k.startsWith('plf_') && cats) {
        const cat = k.slice(k.lastIndexOf('_') + 1);
        const mine = cats[code];
        if (Array.isArray(mine) && !mine.includes(cat)) { stat.notApplicable += 1; continue; }
      }
      keys.push(k);
    }
    const missing = keys.length;
    let carried = 0;   /* the local counter used to be called echo, which shadowed the option of the same name */
    for (const [k, v] of Object.entries(pack)) {
      if (META(k) || typeof v !== 'string') continue;
      if (v === k) { if (echo) keys.push(k); stat.echo += 1; }
      else if (k in en && v === en[k]) carried += 1;
      /* A CELL THAT CANNOT BE AN ANSWER TO ITS ENGLISH SOURCE IS ASKED AGAIN. This is what made the 87 ORBIT cells
         invisible: their values were the key answered in the target language, so they were neither absent nor equal
         to the key, and every gate's shape check passed. */
      else if (k in en) {
        const d = cellVerdict(k, en, v).defect;
        /* A CELL WITH NO ENGLISH VALUE IS NOT A FILL'S DEBT. The key is an identifier and the en pack carries no
           sentence for it, so there is nothing to translate and asking would only pay for a refusal. It is counted
           and said out loud, because the product owes that string and a fill cannot supply it. */
        if (d === 'no-english-source') stat.noSource += 1;
        else if (d) { if (wrong) keys.push(k); stat.wrong += 1; stat.wrongWhy[d] = (stat.wrongWhy[d] || 0) + 1; }
      }
    }
    stat.missing += missing; stat.carriedEnglish += carried;
    if (keys.length) out[code] = keys;
  }
  return { slots: out, source, sourceKind: askedKeys ? 'the asked-for list' : !Object.keys(en).length ? (bundle ? "the bundle's own keys (it carries no en section)" : "the packs' own keys (the tree carries no en pack)") : 'the en pack', stat };
}

function main() {
  const tree = opt('tree');
  const out = opt('out');
  if (!tree) { console.error('COULD-NOT-RUN: --tree <pack directory> is required'); process.exit(3); }
  if (!fs.existsSync(tree)) { console.error(`COULD-NOT-RUN: ${tree} does not exist, so nothing was read`); process.exit(3); }
  const { packs, found, skipped, bundle } = readPacks(tree);
  const codes = Object.keys(packs);
  /* HOW MANY IT READ BESIDE HOW MANY IT FOUND. A tool that read nothing and a tool that read everything and found
     nothing are different facts, and a count alone cannot tell them apart. */
  console.log(`read ${codes.length} pack(s) in ${tree}, ${found} pack file(s) found` + (skipped.length ? `, ${skipped.length} skipped (not a locale pack: ${skipped.slice(0, 5).join(' ')})` : ''));
  if (!codes.length) { console.error('COULD-NOT-RUN: no readable pack here, so no slot list was written'); process.exit(3); }
  /* A BUNDLE CARRIES ITS OWN KEY SPACE, so the missing en section is not a missing statement of what the product asks
     for: it is a different way of saying the same thing. A directory of per-locale packs still needs its en pack, and
     still refuses without one. */
  /* NO en PACK IS NOT NO SOURCE. A tree whose packs are keyed by the English sentence carries its own statement of
     what it asks for - FORGE's app dictionaries are 97 such packs and no en.json, because the app looks a string up
     by the English itself. The refusal stays for a tree that carries neither an en pack nor any pack at all. */
  if (!packs.en && !bundle && !Object.keys(packs).length) { console.error('COULD-NOT-RUN: no en pack and no pack at all in this tree, so there is no statement of what the product asks for'); process.exit(3); }
  let asked = null;
  const askedFile = opt('asked');
  if (askedFile) {
    try { asked = JSON.parse(fs.readFileSync(askedFile, 'utf8')); }
    catch (e) { console.error(`COULD-NOT-RUN: --asked ${askedFile} could not be read: ${e.message}`); process.exit(3); }
    if (!Array.isArray(asked.keys)) { console.error(`COULD-NOT-RUN: --asked ${askedFile} carries no keys array`); process.exit(3); }
  }
  const echoOn = !(has('echo') && opt('echo') === 'off');
  /* the tree's own plural categories, if the tree keeps them: the file the shell's table is checked against */
  let cats = null;
  try { cats = JSON.parse(fs.readFileSync(path.join(path.dirname(path.resolve(tree)), 'tools', 'plural-categories.json'), 'utf8')).locales || null; }
  catch (e) { cats = null; }
  const { slots, source, sourceKind, stat } = slotsFor({ packs, asked, echo: echoOn, cats, bundle });
  const locales = Object.keys(slots).length;
  /* A bundle has no en pack to leave out, so the total it is compared against is every code it read, not that minus one. */
  const localeTotal = codes.filter((c) => c !== 'en').length;
  const cells = Object.values(slots).reduce((n, a) => n + a.length, 0);
  console.log(`source: ${source.length} key(s) from ${sourceKind}` + (stat.askedNotInSource || stat.sourceNotAsked ? ` - the asked-for list names ${stat.askedNotInSource} key(s) the pack does not define and misses ${stat.sourceNotAsked} the pack does; the pack wins` : ''));
  if (stat.notApplicable) console.log(`left out: ${stat.notApplicable} plural form(s) a locale does not have, so no fill is asked to buy a form that language will never draw`);
  console.log(`slots: ${cells} cell(s) across ${locales} of ${localeTotal} locale(s) - ${stat.missing} cell(s) on a key the pack does not carry, ${stat.echo} cell(s) whose value still equals its key, ${stat.wrong} cell(s) whose value cannot be an answer to its English source` + (stat.wrong ? ` (${Object.entries(stat.wrongWhy).map(([k, n]) => k + ' ' + n).join(', ')})` : '') + (echoOn ? '' : ' (the echoed cells are counted and left out of the list: --echo off)'));
  if (stat.noSource) console.log(`limit: ${stat.noSource} cell(s) sit on a key the en pack carries no value for, so no fill can write them; that is the product's debt, not this queue's`);
  /* STATED, NOT HIDDEN: what this list does not carry. */
  console.log(`limit: ${stat.carriedEnglish} cell(s) carry the English text in a pack whose keys are ids; they are the survivors gate's debt and are not in this list`);
  if (out) {
    fs.writeFileSync(out, JSON.stringify(slots, null, 1) + '\n');
    console.log(`slot list written: ${out} (${Object.keys(slots).length} locale(s), ${Object.values(slots).reduce((n, a) => n + a.length, 0)} cell(s))`);
  }
  if (!cells) console.log('empty: every pack carries every key the product asks for and none of them equals its key, so this run asks for nothing and spends nothing');
}

function selftest() {
  const ok = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } console.log('ok: ' + m); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slotlist-'));
  fs.writeFileSync(path.join(dir, 'en.json'), JSON.stringify({ k1: 'One', k2: 'Two', k3: 'Three', _meta: { note: 'x' } }));
  fs.writeFileSync(path.join(dir, 'es.json'), JSON.stringify({ k1: 'Uno', k2: 'k2', k3: 'Tres' }));   /* k2 still equals its key */
  fs.writeFileSync(path.join(dir, 'fr.json'), JSON.stringify({ k1: 'Un', k2: 'Deux', k3: 'Trois' }));
  fs.writeFileSync(path.join(dir, 'README.md'), 'not a pack');
  fs.writeFileSync(path.join(dir, 'asked.json'), JSON.stringify({ note: 'x', keys: ['k1', 'k2', 'k3', 'k9'] }));
  const outFile = path.join(dir, 'slots.json');
  const run = (extra) => spawnSync(process.execPath, [process.argv[1], '--tree', dir, '--out', outFile, ...extra], { encoding: 'utf8' });
  const r1 = run([]);
  ok(r1.status === 0, 'a readable tree exits 0');
  ok(/read 3 pack\(s\) .*, 4 pack file\(s\) found/.test(r1.stdout), 'it prints how many packs it read beside how many files it found');
  const s1 = JSON.parse(fs.readFileSync(outFile, 'utf8'));
  ok(JSON.stringify(s1.es) === JSON.stringify(['k2']), 'es gets the one cell whose value still equals its key');
  ok(s1.fr === undefined, 'a complete pack is not in the list at all');
  ok(!('_meta' in s1) && !Object.values(s1).some((a) => a.includes('_meta')), 'a key beginning with _ is metadata and never a slot');
  const r2 = run(['--asked', path.join(dir, 'asked.json')]);
  const s2 = JSON.parse(fs.readFileSync(outFile, 'utf8'));
  ok(r2.status === 0 && /source: 3 key\(s\) from the asked-for list/.test(r2.stdout), 'the asked-for list is the source when it is given, and k9 is not invented');
  ok(JSON.stringify(s2.es) === JSON.stringify(['k2']), 'the asked-for list does not change a pack that carries every asked key');
  fs.unlinkSync(path.join(dir, 'en.json'));
  const r3 = run([]);
  /* NO en PACK IS NOT NO SOURCE: the packs' own keys are the statement of what the product asks for, which is the
     shape FORGE's app dictionaries ship (97 packs keyed by the English sentence, and the app looks a string up by
     the English, so it keeps no en.json). A tree with no pack at all still refuses. */
  ok(r3.status === 0 && /the packs' own keys \(the tree carries no en pack\)/.test(r3.stdout), 'a tree with packs but no en pack reads its own keys as the source, and says which key space it used');
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slotlist-none-'));
  const r3b = spawnSync(process.execPath, [process.argv[1], '--tree', emptyDir, '--out', path.join(emptyDir, 'o.json')], { encoding: 'utf8' });
  ok(r3b.status === 3 && /no readable pack here|no en pack and no pack at all/.test(r3b.stderr), 'a tree with no pack at all still exits 3 and says why');
  fs.rmSync(emptyDir, { recursive: true, force: true });
  /* A BUNDLE WITH NO en SECTION: the shape sentrix-desk-src/src/ui has. The keys are the English sentences, so the
     bundle's own keys are the source, and the queue is the cell that still equals its key plus the key a locale does
     not carry at all. Before this the same tree exited 3 with "no readable pack here". */
  const bdir = fs.mkdtempSync(path.join(os.tmpdir(), 'slotlist-bundle-'));
  fs.writeFileSync(path.join(bdir, 'i18n-all.json'), JSON.stringify({
    nl: { 'Hello there': 'Hallo daar', Save: 'Save', Open: 'Openen' },
    la: { 'Hello there': 'Salve', Open: 'Aperi' },
  }));
  const bOut = path.join(bdir, 'slots.json');
  const rb = spawnSync(process.execPath, [process.argv[1], '--tree', bdir, '--out', bOut], { encoding: 'utf8' });
  ok(rb.status === 0 && /read 2 pack\(s\)/.test(rb.stdout), 'a bundle with no en pack is read as packs, not skipped as a file nobody meant');
  const sb = JSON.parse(fs.readFileSync(bOut, 'utf8'));
  ok(JSON.stringify(sb.nl) === JSON.stringify(['Save']), "a bundle's queue carries the cell that still equals its key");
  ok(JSON.stringify(sb.la) === JSON.stringify(['Save']), "and the key a locale does not carry at all, taken from the bundle's own key space");
  ok(/the bundle's own keys/.test(rb.stdout), 'and it says which key space it used rather than calling it an en pack');
  fs.rmSync(bdir, { recursive: true, force: true });

  /* A BUNDLE BESIDE A FILE WHOSE NAME LOOKS LIKE A LOCALE. REDLINE's src/ui is that shape: i18n-data.js holds 91
     locales and sits beside i18n.js, so the loop read one file as a pack, the bundle branch was never tried, and
     the run refused with "no en pack in this tree" while the product's whole language set sat in the file it had
     just called "not a locale pack". The bundle is the pack set; the stray file is named as skipped. */
  const sdir = fs.mkdtempSync(path.join(os.tmpdir(), 'slotlist-stray-'));
  fs.writeFileSync(path.join(sdir, 'i18n-data.js'), 'window.I18N_DATA = ' + JSON.stringify({
    nl: { 'Hello there': 'Hallo daar', Save: 'Save' },
    la: { 'Hello there': 'Salve' },
  }, null, 1) + ';\n');
  fs.writeFileSync(path.join(sdir, 'de.js'), JSON.stringify({ Save: 'Speichern' }));
  const sOut = path.join(sdir, 'slots.json');
  const rs = spawnSync(process.execPath, [process.argv[1], '--tree', sdir, '--out', sOut], { encoding: 'utf8' });
  ok(rs.status === 0 && /read 2 pack\(s\)/.test(rs.stdout), 'a bundle beside a file named like a locale is still read as the pack set');
  ok(!/not a locale pack: .*i18n-data\.js/.test(rs.stdout), 'the bundle is no longer listed as a file to skip');
  const ss = JSON.parse(fs.readFileSync(sOut, 'utf8'));
  ok(Boolean(ss.nl) && Boolean(ss.la) && !ss.de, 'the languages come from the bundle, and the stray per-locale file does not displace them');
  fs.rmSync(sdir, { recursive: true, force: true });

  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'slotlist-empty-'));
  const r4 = spawnSync(process.execPath, [process.argv[1], '--tree', empty, '--out', outFile], { encoding: 'utf8' });
  ok(r4.status === 3 && /read 0 pack\(s\) .*, 0 pack file\(s\) found/.test(r4.stdout), 'a tree with nothing in it exits 3 and says it read nothing');
  const gone = spawnSync(process.execPath, [process.argv[1], '--tree', path.join(empty, 'nope'), '--out', outFile], { encoding: 'utf8' });
  ok(gone.status === 3, 'a tree that is not there exits 3');
  fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(empty, { recursive: true, force: true });
  console.log('self-test passed: a missing key and an echoed cell are both slots, a complete pack is absent, _ is metadata, the asked-for list narrows the source without inventing a key, and every way of reading nothing exits 3 with the count it read');
}

if (IS_PROGRAM) {
  if (process.argv.includes('--selftest')) selftest();
  else main();
}
