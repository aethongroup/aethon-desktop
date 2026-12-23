#!/usr/bin/env node
/* Which translations were written for a source that has since changed, and are therefore stale.

 * WHY. A source string that gains a clause is a language change in disguise. On 2026-12-21 commit 7b6721f renamed
 * one SENTRIX sentence in all 96 android packs - the English gained "kept under its old product name for
 * compatibility" - and carried every translated value over untouched. Every string gate passed it: the key is
 * present, the value is not the key, and nothing compares a value to the source it was translated from. The
 * reader of the German pack is told the button will be rejected without being told why.
 *
 * WHAT IT DOES. The baseline records, per tree and per key, the date that source was last known good. A key in the
 * current source that is not in the baseline arrived after that date. A pack that already carries a translated
 * value for such a key did not get that value from this source: it was inherited when the source changed. That is
 * what stale means here, and it is the only shape a rename takes in this fleet, where the key text IS the source.
 *
 * WHAT IT CANNOT SEE, stated because a checker that hides its blind spot is worse than none:
 *   - a source whose text changed while the key stayed the same. That cannot happen in a tree where the key is the
 *     source; in a tree that keeps ids as keys, the value in the en pack is the source and this tool does not read
 *     it yet, so those trees are covered only through their key set.
 *   - a value a person wrote by hand after the baseline for an added key: it is reported as stale until the
 *     baseline is advanced with --update --why, which is the decision the tool wants a person to make out loud.
 *   - a tree whose English pack is empty: the union of every pack is the source, so a fill that adds a key to one
 *     pack looks like an added source key. The two-pack threshold below keeps that from being reported, and it is
 *     printed as a limit rather than hidden.
 *
 * Usage:
 *   node tools/release/i18n-source-drift.mjs                        check every tree in the baseline
 *   node tools/release/i18n-source-drift.mjs --tree prism/desk-src/app/i18n
 *   node tools/release/i18n-source-drift.mjs --update --why "the lane accepted the reworded sentence"
 *   node tools/release/i18n-source-drift.mjs --seed --from <rev> --why "first baseline"
 *   node tools/release/i18n-source-drift.mjs --tree <dir> --sources-file <path>   write the fill's slot list
 *   node tools/release/i18n-source-drift.mjs --selftest
 *
 * Exit: 0 nothing stale; 1 at least one stale cell; 3 nothing was read, or a tree has no baseline entry - a tree
 * the baseline has never seen has unknown drift, which is not the same fact as clean drift.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = path.join(root, 'tools/release/i18n-source-baseline.json');
const argv = process.argv.slice(2);
const flag = (k) => { const i = argv.indexOf('--' + k); return i > -1 ? argv[i + 1] : undefined; };
const has = (k) => argv.includes('--' + k);
const treesArg = [];
for (let i = 0; i < argv.length; i += 1) if (argv[i] === '--tree') treesArg.push(argv[i + 1]);
const TODAY = new Date().toISOString().slice(0, 10);

const CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
/* Two shapes in this fleet: <code>.json, and <code>.js holding window.XTR["<code>"] = {...}. The .js reader takes
 * the largest object in the file, because the wrapper holds more than one and the pack is the big one. */
function objectIn(src) {
  let best = null, bestKeys = 0;
  for (let i = 0; i < src.length; i += 1) {
    if (src[i] !== '{') continue;
    let depth = 0, inStr = false, q = '', esc = false, end = -1;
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
const parse = (file, raw) => (file.endsWith('.js') ? objectIn(raw) : JSON.parse(raw));

/* Read a tree at a revision (git) or from the working tree. Both paths return packs by code, so the source rule
 * below is the same one the census uses and the two cannot disagree about what a product asks for. */
function packsFromDir(dir) {
  if (!fs.existsSync(dir)) return null;
  const out = {};
  for (const f of fs.readdirSync(dir)) {
    const code = f.replace(/\.(json|js)$/, '');
    if (!CODE.test(code) || !/\.(json|js)$/.test(f)) continue;
    try { const j = parse(f, fs.readFileSync(path.join(dir, f), 'utf8')); if (j && typeof j === 'object') out[code] = j; } catch { /* unreadable pack, counted below */ }
  }
  return Object.keys(out).length ? out : null;
}
function packsFromGit(rev, tree, cwd = root) {
  let listing;
  try { listing = execFileSync('git', ['ls-tree', '--name-only', `${rev}:${tree}`], { cwd, encoding: 'utf8' }); } catch { return null; }
  const out = {};
  for (const f of listing.split('\n').map((s) => s.trim()).filter(Boolean)) {
    const code = f.replace(/\.(json|js)$/, '');
    if (!CODE.test(code) || !/\.(json|js)$/.test(f)) continue;
    try { const raw = execFileSync('git', ['show', `${rev}:${tree}/${f}`], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); const j = parse(f, raw); if (j && typeof j === 'object') out[code] = j; } catch { /* unreadable */ }
  }
  return Object.keys(out).length ? out : null;
}
/* The English source is the en pack when it is a real one; when it is empty or a fraction of the biggest pack
 * (LUCID keeps English as the key text, EON keeps none at all) the union of every key is the best statement
 * available, and the caller prints which one was used. */
function sourceOf(packs) {
  const codes = Object.keys(packs);
  const en = packs.en || packs['en-US'] || null;
  const biggest = Math.max(...codes.map((c) => Object.keys(packs[c]).length));
  const useEn = !!en && Object.keys(en).length > 0 && Object.keys(en).length * 2 >= biggest;
  const keys = useEn ? Object.keys(en) : [...new Set(codes.flatMap((c) => Object.keys(packs[c])))];
  return { keys, useEn };
}
const loadBase = () => { try { return JSON.parse(fs.readFileSync(BASE, 'utf8')); } catch (e) { if (fs.existsSync(BASE)) { console.error(`COULD-NOT-RUN: ${BASE} could not be read (${e.message})`); process.exit(3); } return { trees: {}, history: [] }; } };

/* ---------- selftest: the shapes this tool exists to tell apart, each planted ---------- */
if (has('selftest')) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'drift-'));
  const tree = path.join(tmp, 'tree'); fs.mkdirSync(tree, { recursive: true });
  const write = (code, obj) => fs.writeFileSync(path.join(tree, code + '.json'), JSON.stringify(obj));
  /* The added source key is in the en pack, which is what a source change looks like; the pack-only key is the
     fill-added shape the threshold exists to keep out of the report. */
  write('en', { 'Hello there': '', 'Second key': '', 'Third key': '', 'New sentence, longer now': '' });
  write('de', { 'Hello there': 'Hallo', 'Second key': 'Zweiter', 'Third key': 'Dritter', 'New sentence, longer now': 'Neuer Satz' });
  write('fr', { 'Hello there': 'Bonjour', 'Second key': 'Deuxieme', 'Third key': 'Troisieme', 'New sentence, longer now': 'Nouvelle phrase' });
  write('es', { 'Hello there': 'Hola', 'Second key': 'Segundo', 'Third key': 'Tercero', 'Only in one pack': 'Solo aqui' });
  const packs = packsFromDir(tree);
  const src = sourceOf(packs);
  const base = { keys: { 'Hello there': '2026-12-01', 'Second key': '2026-12-01', 'Third key': '2026-12-01', 'Gone from the source': '2026-12-01' } };
  const r = drift(tree, packs, base);
  const cases = [
    ['an added key carried by two packs is stale', r.stale.some((s) => s.key === 'New sentence, longer now')],
    ['an added key carried by one pack is below the threshold and not stale', !r.stale.some((s) => s.key === 'Only in one pack')],
    ['a key the baseline knows is not stale', !r.stale.some((s) => s.key === 'Hello there')],
    ['the stale report names the packs that carry it', r.stale.some((s) => s.key === 'New sentence, longer now' && s.packs.length === 2)],
    ['a key the source no longer carries is reported as removed', r.removed.includes('Gone from the source')],
    ['a tree the baseline has never seen has no entry, so its drift is unknown rather than wholly stale', baselineEntry({ trees: {} }, 'orion-web/lang') === null],
    ['an entry with no keys is no entry', baselineEntry({ trees: { 'orion-web/lang': {} } }, 'orion-web/lang') === null],
    ['an entry with keys is used', baselineEntry({ trees: { 'orion-web/lang': { keys: { a: '2026-12-01' } } } }, 'orion-web/lang') !== null],
  ];
  const broke = cases.filter(([, ok]) => !ok).map(([what]) => what);
  console.log('selftest source drift: ' + (cases.length - broke.length) + ' of ' + cases.length + ' cases hold');
  if (broke.length) { console.log('FAIL ' + broke.join('; ')); process.exit(1); }
  console.log('PASS an added source key carried by two packs is stale, one carried by a single pack is not, and a key the baseline knows is never stale');
  process.exit(0);
}

/* ---------- the check ---------- */
/* A TREE THE BASELINE HAS NEVER SEEN IS NOT A TREE THAT CHANGED, and the difference decides what a fill spends.
   Measured 2026-12-23: ORBIT is not one of the nine trees in the baseline, so every one of its 1,171 keys counted
   as having arrived after the baseline, the gate listed 106,317 stale cells (1,097 per locale) and its verdict said
   the packs translate something else. Nothing had changed - the gate had never looked at that tree. A gate that
   answers "wholly stale" where it means "unmeasured" is the same shape as the five silent zeros this lane has
   spent the night on: the reading cannot distinguish the two causes, so it must not name one. */
function baselineEntry(base, tree) {
  const e = base && base.trees ? base.trees[tree] : null;
  return e && e.keys && Object.keys(e.keys).length ? e : null;
}
function drift(tree, packs, base) {
  const { keys, useEn } = sourceOf(packs);
  const baseKeys = base.keys || {};
  const added = keys.filter((k) => !(k in baseKeys));
  const removed = Object.keys(baseKeys).filter((k) => !keys.includes(k));
  const stale = [], carriedByOne = [];
  for (const k of added) {
    const carriers = Object.keys(packs).filter((c) => !/^en(-|$)/i.test(c) && typeof packs[c][k] === 'string' && packs[c][k] !== k && packs[c][k].trim() !== '');
    if (carriers.length >= 2) stale.push({ key: k, packs: carriers });
    else if (carriers.length === 1) carriedByOne.push({ key: k, packs: carriers });
  }
  return { keys, useEn, added, removed, stale, carriedByOne };
}

if (has('seed') || has('update')) {
  const why = String(flag('why') || '').trim();
  if (!why) { console.error('COULD-NOT-RUN: --seed and --update move the baseline, so each needs --why "..." saying what a person decided. A baseline nobody explained is a gate switched off.'); process.exit(3); }
  const base = loadBase();
  const rev = has('seed') ? String(flag('from') || '') : null;
  if (has('seed') && !rev) { console.error('COULD-NOT-RUN: --seed needs --from <rev>'); process.exit(3); }
  /* A TREE THAT LIVES IN ANOTHER REPOSITORY HAS A COMMIT TOO, AND IT IS NOT THIS ONE. A product whose packs are
     checked out at site-repo/ on a runner cannot be seeded from this repository's history: git here has never seen
     those objects, so the only honest choices were to record a commit that does not contain the tree or to write
     the entry by hand. --from-repo names a checkout of the owning repository, the packs are read from its history,
     and the entry records which repository its from_commit belongs to. */
  const fromRepo = String(flag('from-repo') || '').trim();
  /* The path inside that repository, which is not the path the baseline keys the entry by: a runner checks the
     owning repository out at site-repo/, so the key is site-repo/lang while the tree in that repository is lang.
     Conflating the two read nothing and seeded nothing (measured 2026-12-23), which is why they are separate. */
  const fromPath = String(flag('from-path') || '').trim();
  /* THE COMMIT A TREE'S DRIFT IS MEASURED FROM BELONGS TO THE REPOSITORY THAT HOLDS THE TREE, and a tree in another
     repository has no commit in this one. Measured 2026-12-23: ORBIT's packs live in aethongroup/orion-web, so
     --from <rev> resolved nothing here, the seed read zero trees and wrote a history row anyway. The fix is not a
     fallback to the working tree - an entry that says "working tree" has no origin at all - it is to resolve the
     revision where the tree actually lives and record which repository the commit belongs to, because a bare SHA
     from the wrong history is the ambiguity that produced the stale pins this lane has been unpicking all night.
     --from-repo takes either owner/name (fetched into a temporary bare clone) or a path to a checkout. */
  const resolveRepo = (spec) => {
    if (!spec) return { dir: root, name: '' };
    if (/^[\w.-]+\/[\w.-]+$/.test(spec) && !fs.existsSync(spec)) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drift-repo-'));
      const clone = spawnSync('git', ['clone', '--bare', '--quiet', 'https://github.com/' + spec + '.git', dir], { encoding: 'utf8' });
      if (clone.status !== 0) { console.error(`COULD-NOT-RUN: --from-repo ${spec} could not be fetched (${(clone.stderr || '').trim().split('\n').pop() || 'git clone failed'}), so nothing was read and no entry was written`); process.exit(3); }
      return { dir, name: spec };
    }
    if (!fs.existsSync(spec)) { console.error(`COULD-NOT-RUN: --from-repo ${spec} is neither owner/name nor a path that exists, so nothing was read and no entry was written`); process.exit(3); }
    const probe = spawnSync('git', ['-C', spec, 'rev-parse', '--git-dir'], { encoding: 'utf8' });
    if (probe.status !== 0) { console.error(`COULD-NOT-RUN: --from-repo ${spec} is not a git checkout, so nothing was read and no entry was written`); process.exit(3); }
    const remote = spawnSync('git', ['-C', spec, 'config', '--get', 'remote.origin.url'], { encoding: 'utf8' });
    return { dir: spec, name: (remote.status === 0 && String(remote.stdout).trim()) || spec };
  };
  const repo = resolveRepo(fromRepo);
  const fromRepoName = repo.name;
  if (fromRepo) {
    if (!rev) { console.error('COULD-NOT-RUN: --from-repo names another repository, so the commit to record must be named with --from <rev> in that repository'); process.exit(3); }
    /* A REVISION THAT DOES NOT RESOLVE THERE IS EXIT 3 AND NO ENTRY, never a fallback to the working tree. */
    const probe = spawnSync('git', ['-C', repo.dir, 'rev-parse', '--verify', '--quiet', String(rev) + '^{commit}'], { encoding: 'utf8' });
    if (probe.status !== 0) { console.error(`COULD-NOT-RUN: ${fromRepoName} has no commit ${rev}, so nothing was read and no entry was written`); process.exit(3); }
  }
  const trees = treesArg.length ? treesArg : Object.keys(base.trees || {});
  if (!trees.length) { console.error('COULD-NOT-RUN: no trees: pass --tree, or seed a baseline that names them'); process.exit(3); }
  let written = 0;
  for (const tree of trees) {
    const packs = rev ? packsFromGit(rev, fromRepo ? (fromPath || tree) : tree, repo.dir) : packsFromDir(path.join(root, tree));
    if (!packs) { console.error(`could not read ${tree}${rev ? ' at ' + rev : ''}; it keeps its baseline entry unchanged`); continue; }
    const { keys } = sourceOf(packs);
    const prev = (base.trees[tree] && base.trees[tree].keys) || {};
    const keysOut = {};
    for (const k of keys) keysOut[k] = prev[k] || TODAY;
    const gained = keys.filter((k) => !(k in prev)).length;
    const lost = Object.keys(prev).filter((k) => !keys.includes(k)).length;
    base.trees[tree] = { since: TODAY, from_commit: rev || 'working tree', ...(fromRepo ? { from_repo: fromRepoName } : {}), keys: keysOut };
    console.log(`${tree}: ${keys.length} keys (+${gained} -${lost})${rev ? ' at ' + rev : ''}${fromRepo ? ' in ' + fromRepoName : ''}`);
    written += 1;
  }
  /* A SEED THAT READ NOTHING MUST NOT RECORD A DECISION. This wrote the baseline and appended the history entry
     whether or not a single tree was read: measured 2026-12-23, a seed whose path was wrong printed "baseline
     written (0 tree(s))" and left a history row saying a person had decided something. A decision row with no
     measurement behind it is the same defect as a green gate over an empty queue. */
  if (!written) { console.error('COULD-NOT-RUN: no tree was read, so the baseline was not written and no history entry was made'); process.exit(3); }
  base.history = [...(base.history || []), { at: TODAY, why, from: rev || 'working tree' }];
  fs.writeFileSync(BASE, JSON.stringify(base, null, 1) + '\n');
  console.log(`baseline written: ${BASE} (${written} tree(s)); why: ${why}`);
  process.exit(0);
}

const base = loadBase();
const trees = treesArg.length ? treesArg : Object.keys(base.trees || {});
if (!trees.length) { console.error('COULD-NOT-RUN: the baseline names no trees and --tree was not given'); process.exit(3); }
let read = 0, totalKeys = 0, totalAdded = 0, totalRemoved = 0, staleCells = 0, packsRead = 0;
const perTree = [];
const unmeasured = [];
/* A TREE THE BASELINE NAMES BUT THIS CHECKOUT DOES NOT CARRY IS NOT A HOLE. EON's android packs exist only after a
   build, so a pre-push run on a clean checkout has no packs there; the baseline still names the tree, and the gate
   has measured it before. That is a limit of this run and it is printed, but it does not turn a green tree red.
   A tree the baseline has never seen is the different case below, and it is fatal. */
const notHere = [];
for (const tree of trees) {
  const packs = packsFromDir(path.join(root, tree));
  if (!packs) { console.error(`${tree}: COULD-NOT-RUN - no readable pack here`); notHere.push(tree); continue; }
  const entry = baselineEntry(base, tree);
  if (!entry) {
    console.error(`${tree}: COULD-NOT-RUN - the baseline has no entry for this tree, so "arrived after the baseline" cannot be measured here; every key would count as added and the whole tree would be reported as translating something else. Seed it: node tools/release/i18n-source-drift.mjs --seed --from <rev> --tree ${tree} --why "..."`);
    unmeasured.push(tree);
    continue;
  }
  read += 1; packsRead += Object.keys(packs).length;
  const r = drift(tree, packs, entry);
  totalKeys += r.keys.length; totalAdded += r.added.length; totalRemoved += r.removed.length;
  const cells = r.stale.reduce((n, s) => n + s.packs.length, 0);
  staleCells += cells;
  perTree.push({ tree, r, cells });
}
if (!read) { console.error('COULD-NOT-RUN: no tree was readable, so nothing was measured'); process.exit(3); }
console.log(`read ${packsRead} pack(s) in ${read} tree(s); ${totalKeys} source key(s); ${totalAdded} key(s) arrived after the baseline; ${totalRemoved} left it`);
for (const { tree, r, cells } of perTree) {
  const src = r.useEn ? 'en pack' : 'union of every pack (no usable en pack)';
  if (!r.added.length && !r.removed.length) { console.log(`  ${tree}: clean (source: ${src})`); continue; }
  console.log(`  ${tree}: ${r.added.length} added, ${r.removed.length} removed, ${cells} stale cell(s) (source: ${src})`);
  for (const s of r.stale.slice(0, 6)) console.log(`    STALE "${s.key.slice(0, 90)}${s.key.length > 90 ? '...' : ''}" carried by ${s.packs.length} pack(s): ${s.packs.slice(0, 8).join(' ')}${s.packs.length > 8 ? ' ...' : ''}`);
  for (const k of r.removed.slice(0, 6)) console.log(`    gone from the source: "${k.slice(0, 90)}${k.length > 90 ? '...' : ''}" - its translations are now unused`);
  for (const s of r.carriedByOne.slice(0, 3)) console.log(`    one pack only, below the threshold: "${s.key.slice(0, 70)}" in ${s.packs[0]}`);
}
/* THE FILL'S SLOT LIST. A stale cell cannot be filled by the fill's own rule, because that rule selects cells whose
 * value still equals the English key, and a stale cell's value is a translation of an older sentence. So this writes
 * the per-locale key list the fill already accepts: the cells the gate found, and only those. One tree per file,
 * because a fill runs one tree and two products can share a locale code. */
const sourcesOut = flag('sources-file');
if (sourcesOut) {
  if (trees.length !== 1) { console.error(`COULD-NOT-RUN: --sources-file writes one tree's slots, but ${trees.length} tree(s) were checked; pass a single --tree`); process.exit(3); }
  if (unmeasured.length) { console.error(`COULD-NOT-RUN: ${sourcesOut} was not written - ${unmeasured.join(', ')} could not be measured, and a slot list from a tree with no baseline entry is a list of every cell in it`); process.exit(3); }
  if (notHere.length) { console.error(`note: ${sourcesOut} was written from the trees this checkout carries; ${notHere.join(', ')} was not here to measure`); }
  const slots = {};
  for (const { r } of perTree) for (const s of r.stale) for (const c of s.packs) (slots[c] = slots[c] || []).push(s.key);
  fs.writeFileSync(sourcesOut, JSON.stringify(slots, null, 1) + '\n');
  console.log(`slot list written: ${sourcesOut} (${Object.keys(slots).length} locale(s), ${Object.values(slots).reduce((n, a) => n + a.length, 0)} cell(s))`);
}
if (unmeasured.length) {
  console.error(`COULD-NOT-RUN [i18n source drift] - ${unmeasured.length} tree(s) have no baseline entry (${unmeasured.join(', ')}), so their drift is unknown rather than clean; this verdict does not cover them`);
  process.exit(3);
}
if (notHere.length) console.error(`limit: ${notHere.length} tree(s) the baseline names had no readable pack in this checkout (${notHere.join(', ')}) and were not measured; that is this run's limit, not a clean result for them`);
if (staleCells) {
  console.log(`VERDICT FAIL [i18n source drift] - ${staleCells} cell(s) carry a value for a source that arrived after the baseline, so they translate something else. Redo them, or advance the baseline with --update --why if a person decided the carried value is right.`);
  process.exit(1);
}
console.log('VERDICT PASS [i18n source drift] - every key in the source was already there when the baseline was taken, so no cell is translating a source that has since changed');
