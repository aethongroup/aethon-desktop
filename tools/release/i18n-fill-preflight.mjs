#!/usr/bin/env node
/* NOTHING THAT WOULD REFUSE A FILL IS LEFT UNTIL AFTER THE MONEY.
 *
 * WHY. Measured 2026-12-23 from the account's own inference groups: the route fill ran 34 times inside one
 * five-hour window, 22 of them concluded failure, and the last four landed inside eight minutes -
 * dispatch, fail, dispatch, fail, dispatch, success. A fill pays for the cells it translates before it fails,
 * so in the bill those 22 runs look exactly like 22 runs that worked. The cause was never checked before the
 * first model call because the checks that could refuse lived at the END of the job: the build-id guard, the
 * product's own gate, the write-back. Each of them can only go red after the strings are bought.
 *
 * WHAT THIS DOES. Every check that can refuse a fill, run before the first model call, for no money:
 *   1. the tree the fill writes into is there, and how many pack files were read of how many were found;
 *   2. the route can carry at least one of the locales asked for (m2m100's own vocabulary, not a guess);
 *   3. the fill's tree carries the build id its own bytes derive (the guard's --check, which restamps nothing),
 *      because a tree that is already stale fails the guard after the fill and takes the cells with it;
 *   4. the product's own gate is green on the tree as it stands, because a gate that is already red cannot
 *      turn green by filling;
 *   5. the filled packs have somewhere to land (a checkout to push from, and the token a pull request needs) -
 *      or a patch file named with --land as-patch --patch-out FILE, which is a destination this guard checks
 *      like any other: a patch is somewhere for the bytes to go, so it is named, not a way around the check;
 *   6. the record does not already carry, for today, a refusal whose code does not clear today;
 *   7. the last run for this product did not fail with nothing succeeding since - a second dispatch with the
 *      same cause is a repetition, not a retry, and it is refused unless the dispatch carries a reason.
 *
 * EVERY REFUSAL IS ONE LINE, and it names the check that refused. A run that fails without saying what
 * refused is why this workflow was dispatched 22 times: the next person had nothing to act on.
 *
 * THE QUEUE IS COUNTED HERE, ONCE. The slot list this writes is the same file the fill is then handed as
 * --sources-file, so the number printed before the money is the number the fill asks for. Computing it twice
 * would let the two disagree, and the disagreement would be invisible until the bill.
 *
 * RUN THE FILL IN THE FOREGROUND, WITH A BUDGET THAT FITS INSIDE THE CALL. Measured 2026-12-24: a fill started
 * detached paid for a batch and was killed when the shell returned, before its write-back - so the money went
 * out and no pack changed, and the next run paid for the same cells again. A budget longer than the call is a
 * promise the shell cannot keep; give it minutes that fit, run it in the foreground, and let it end by naming
 * the cells it wrote.
 *
 * Exit: 0 the fill may spend; 3 refused, or read nothing. A check that could not look says so on its own line
 * and does not turn into a pass.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
import { bundlePath, readBundle } from './i18n-bundle.mjs';
import { defaultRecordPath } from './i18n-fill-report.mjs';
import { classifyRefusal, PRODUCT_CAP_REOPEN_MINUTES, PRODUCT_CAP_MAX_ATTEMPTS } from './door-refusal.mjs';
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes('--' + k);
const TODAY = opt('today', new Date().toISOString().slice(0, 10));
const NOW = opt('now', new Date().toISOString());

/* Codes whose refusal does not clear until the day turns. The same list the fill's own record reads, so the
   preflight cannot refuse a run the fill would have attempted, or pass one it would have stopped on. */
const DOES_NOT_CLEAR_TODAY = ['account_quota', '4006'];
/* product_cap_reached WAS on this list until 2026-12-31, and it held a lane against a door that had opened: a fill
   was refused at 08:09Z, a probe with the same body shape answered http 200 at 09:43:43Z, and the next dispatch was
   refused at 09:47Z by THIS list - "1 cell group(s) were refused with a code that does not clear today - km on
   2026-12-31 with product_cap_reached". Nothing was spent, and nothing could be until the UTC day turned. A code
   belongs on this list only when something observed says it survives the day; for the account codes it does, and
   for this one it is known not to. */

/* A code is a language, optionally a region. The same shape the slot list and the drift gate use: a file nobody
   meant to be a pack is counted and named, not parsed as one that failed. */
const CODE = /^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,4})?$/;

const run = (args, cwd) => {
  const r = spawnSync(args[0], args.slice(1), { cwd, encoding: 'utf8' });
  return { status: r.status == null ? 1 : r.status, out: (r.stdout || '') + (r.stderr || '') };
};

/* ---- the checks. Each takes what it needs and returns { ok, code, line }. ok:false refuses, ok:null is a
   check that could not look - it prints its own line and is never counted as a pass. ---- */

/* 1. The tree, and how much of it was read. A fill against a directory nobody checked out spends the budget
   and fills nothing, and the run says it worked. */
export function checkTree(ctx) {
  if (!ctx.dir || !fs.existsSync(ctx.dir) || !fs.statSync(ctx.dir).isDirectory()) {
    return { ok: false, code: 'no-tree', line: `the fill directory ${ctx.dir || '(none)'} is not in this checkout, so the fill would spend its budget on nothing` };
  }
  const all = fs.readdirSync(ctx.dir);
  /* A BUNDLE IS A PACK THIS FILL CAN READ, AND IT IS THE SHAPE THE APP SHIPS. ident moved its strings into
     sentrix-desk-src/src/ui/i18n-all.json - one file holding every locale - and the fill's reader only knew
     per-locale files, so run 52643414976 refused with "holds 3 file(s) and none of them is a pack this fill
     can read". It is read now (tools/release/i18n-bundle.mjs), so this recognises it and says what it found:
     the locale count and how many cells, not just the file name. */
  /* THE BUNDLE IS WHATEVER tools/release/i18n-bundle.mjs CAN READ, not one hard-coded name. This line named
     i18n-all.json and only for kind json, so REDLINE's src/ui - kind js, i18n-data.js, 91 locales in one file -
     was counted as "1 pack file(s) read of 22" while the queue built from the same directory held 7,487 cells
     across 91 locales. A count that makes a run look smaller than it is, in the line a person quotes. */
  const bundleFile = bundlePath(ctx.dir);
  if (bundleFile && fs.existsSync(bundleFile)) {
    let bundle = null;
    try { bundle = readBundle(bundleFile).parsed; } catch (e) { bundle = null; }
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
      return { ok: false, code: 'read-nothing', line: `${bundleFile} is in ${ctx.dir} but it is not the object of locales a bundle pack is, so there is nothing to fill` };
    }
    const locales = Object.keys(bundle).filter((k) => !k.startsWith('_') && bundle[k] && typeof bundle[k] === 'object');
    const cells = locales.reduce((n, k) => n + Object.keys(bundle[k]).length, 0);
    if (!locales.length) {
      return { ok: false, code: 'read-nothing', line: `${bundleFile} carries no locale, so there is nothing to fill` };
    }
    return { ok: true, code: 'tree', line: `${ctx.dir} holds a bundle pack, ${bundleFile.split('/').pop()}: ${locales.length} locale(s) and ${cells} cell(s), read through tools/release/i18n-bundle.mjs` };
  }
  const packs = all.filter((f) => (ctx.kind === 'js' ? f.endsWith('.js') : f.endsWith('.json')) && CODE.test(f.replace(/\.(json|js)$/, '')));
  if (!packs.length) {
    return { ok: false, code: 'read-nothing', line: `${ctx.dir} holds ${all.length} file(s) and none of them is a pack this fill can read (kind ${ctx.kind}), so there is nothing to fill` };
  }
  /* A LOCALE CLAIMED BY TWO PACK FILES IS A FILL THAT CANNOT SAY WHICH ONE IT WROTE. LUCID holds ar.js and
     ar.json for the same language: the service worker loads the .js, nothing references the .json, the fill
     would count the locale twice, and the second file silently overwrites the first one's provenance record -
     so the ledger describes bytes that are not the bytes on screen. Refused before anything is spent, with
     both files named, because the repair is a person deleting one of them and not a fill choosing. */
  const claim = new Map();
  for (const f of all) {
    if (!/\.(json|js)$/.test(f)) continue;
    const code = f.replace(/\.(json|js)$/, '');
    if (!CODE.test(code)) continue;
    if (!claim.has(code)) claim.set(code, []);
    claim.get(code).push(f);
  }
  const twice = [...claim].filter(([, files]) => files.length > 1);
  if (twice.length) {
    return { ok: false, code: 'duplicate-pack',
      line: `${ctx.dir} has two pack files for ${twice.length} locale(s) - ${twice.slice(0, 5).map(([c, files]) => c + ': ' + files.join(' + ')).join('; ')}${twice.length > 5 ? ` (+${twice.length - 5} more)` : ''} - so a fill would write one of them and count both` };
  }
  return { ok: true, code: 'tree', line: `${packs.length} pack file(s) read of ${all.length} in ${ctx.dir}, holding ${packs.length} locale(s)` };
}

/* 2. The route against m2m100's declared vocabulary. The eighteen route-only codes are absent from it, and a
   dispatch that leaves the route alone asks m2m100 for languages it has never had: on 2026-12-21 that spent
   149.7 neurons on sixteen calls, every one answered unsupported_language. */
/* THE LOCALES A TREE CARRIES, read the same way checkTree reads it: a bundle pack is one file of locales, and
   anything else is one file per locale. The route check needs this because the scope is no longer a list in the
   fill - it is what the pack holds - so "which locales is this run about to ask for" has to be read off the
   tree rather than assumed from a literal. */
export function localesInTree(ctx) {
  /* THE SAME BUNDLE THE TREE CHECK READS, by the same names and the same wrapper. This counted locales only when
     the file was called i18n-all.json and the fill said kind json, so REDLINE's src/ui answered "1 locale" to the
     route line while holding 91 - the third place the same blindness showed up, and the one that decides which
     route the run is priced on. */
  const bundleFile = bundlePath(ctx.dir);
  if (bundleFile) {
    try {
      const b = readBundle(bundleFile).parsed;
      if (!b || typeof b !== 'object' || Array.isArray(b)) return [];
      return Object.keys(b).filter((k) => !k.startsWith('_') && b[k] && typeof b[k] === 'object').sort();
    } catch { return []; }
  }
  try {
    return fs.readdirSync(ctx.dir).filter((f) => /\.(json|js)$/.test(f)).map((f) => f.replace(/\.(json|js)$/, ''))
      .filter((c) => CODE.test(c)).sort();
  } catch { return []; }
}

export function checkRoute(ctx) {
  /* THE FILL READS THIS FILE UNCONDITIONALLY TOO, so a checkout without it fails there as well - but it fails
     with a stack trace, after the step has started, and nothing names the route. A checker that dies on a
     missing file has not answered, so this says which file and refuses before anything is sent. */
  const vocab = path.join(ctx.root, 'tools/release/m2m100-languages.json');
  if (!fs.existsSync(vocab)) {
    return { ok: false, code: 'route', line: `${vocab} is not in this checkout, so the route cannot be checked against m2m100's own vocabulary; the fill reads the same file and would die on it after starting` };
  }
  const doc = JSON.parse(fs.readFileSync(vocab, 'utf8'));
  const langs = doc.languages || [];
  const alias = doc.aliases || {};
  const bare = (c) => (/^zh-TW$/i.test(c) ? c : (c.includes('-') ? c.split('-')[0] : c));
  const door = (c) => alias[bare(c)] || bare(c);
  const asked = ctx.locales && ctx.locales.length ? ctx.locales : [];
  if (!asked.length) {
    /* NO --locales: THE SCOPE IS THE PACK, SO IT IS READ OFF THE TREE. It used to be the eighteen route-only
       codes, and that made a pack carrying 96 locales look fully scoped: the 83 the literal did not name were
       never queued and no line said so. Measured 2026-12-30 on ident: 96 locales in the bundle, 1,330 cells
       still identical to their English key in the locales the eighteen did not name. The line now names how
       many locales the tree carries and how the route splits them, which is a number a reader can check
       against the pack. */
    const treeLocales = localesInTree(ctx);
    if (!treeLocales.length) {
      return { ok: false, code: 'route', line: `no --locales and ${ctx.dir} names no locale, so the scope cannot be read from the tree` };
    }
    const can = treeLocales.filter((c) => langs.includes(door(c)));
    if (ctx.route === 'auto') {
      return { ok: true, code: 'route', line: `no --locales, route auto: ${treeLocales.length} locale(s) read from the tree - ${can.length} on m2m (cheap), ${treeLocales.length - can.length} on instruct (about fifteen times the price per string)` };
    }
    if (ctx.route === 'translate') {
      const cannot = treeLocales.filter((c) => !langs.includes(door(c)));
      if (cannot.length) {
        return { ok: false, code: 'route', line: `no --locales means every locale in the tree, and the m2m route cannot carry ${cannot.length} of them (${cannot.join(' ')}), so they would be dropped without being asked; pass --route auto or --route instruct` };
      }
      return { ok: true, code: 'route', line: `no --locales, route m2m: all ${treeLocales.length} locale(s) in the tree are in m2m100's vocabulary` };
    }
    return { ok: true, code: 'route', line: `no --locales, route ${ctx.route}: ${treeLocales.length} locale(s) read from the tree` };
  }
  const can = asked.filter((c) => langs.includes(door(c)));
  if (ctx.route === 'auto') {
    return { ok: true, code: 'route', line: `route auto: ${can.length} of ${asked.length} locale(s) on m2m (cheap), ${asked.length - can.length} on instruct (about fifteen times the price per string)` };
  }
  if (ctx.route === 'translate' && !can.length) {
    return { ok: false, code: 'route', line: `route m2m100 has no vocabulary for any of the ${asked.length} locale(s) asked for (${asked.join(' ')}), so every call would be refused after it was paid for; pass --route auto or --route instruct` };
  }
  return { ok: true, code: 'route', line: `route ${ctx.route}: ${can.length} of ${asked.length} locale(s) are in m2m100's vocabulary` };
}

/* 0. A SCHEDULED RUN ASKS FOR THE WHOLE QUEUE, AND SAYS SO WHEN IT CANNOT.
   The nightly slot exists to drain the queue. A scheduled run that carries a narrowed scope fills twelve locales
   and reports a night's work that left the rest behind, which is the shape that kept PRISM's 3,377 cells at 3,377
   for five nights - each one refused here, correctly, and none of them a night's progress. The rule is not "the
   scope is wrong": it is that a scheduled run has no business naming one. A narrowed run is a dispatch, and a
   dispatch says why it is narrowed in its own inputs. */
export function checkScheduledScope(ctx) {
  if (!ctx.scheduled) return { ok: true, code: 'scheduled', line: 'a dispatch: the scope it names is the scope it asked for' };
  const named = (ctx.locales || []).filter(Boolean);
  if (!named.length) return { ok: true, code: 'scheduled', line: 'a scheduled run with no --locales: it asks for the whole queue' };
  return { ok: false, code: 'scheduled', line: `this is a SCHEDULED run and it was handed a narrowed scope (${named.join(', ')}); the nightly slot exists to drain the queue, so it either asks for all of it or it is a dispatch with a reason - nothing was sent` };
}

/* 3. The build-id invariant, read from the guard's own --check output. A stale tree restamps after the fill and
   a tree that cannot be restamped fails the guard then - which is after the money. */
export function staleLines(text) {
  return String(text || '').split('\n').filter((l) => /^\w+: FAIL - /.test(l));
}
export function namesTree(line, dir) {
  /* THE PATH COMES FROM A DIFFERENT PLACE IN EACH OF THE GUARD'S TWO SENTENCES. A measured line reads
     "lucid: va0c9f06, carried by lucid-web/sw.js - agrees" and a stale one reads
     "lucid: FAIL - lucid-web/sw.js carries va0c9f06, but ...". A matcher that took the token after "carried by"
     for both read the stale line's ID as its path and found no tree at all, so every stale tree looked clean. */
  const by = /carried by (\S+)/.exec(line);
  const carries = /FAIL - (\S+) carries /.exec(line);
  const carried = by ? by[1] : (carries ? carries[1] : '');
  if (!carried) return false;
  return carried.startsWith(dir) || dir.startsWith(path.dirname(carried)) || carried.startsWith(path.dirname(dir));
}
export function checkTreeId(ctx, report) {
  if (!report || report.status === 3 || /COULD-NOT-RUN/.test(report.out || '')) {
    return { ok: null, code: 'tree-id', line: 'the build-id invariant could not measure this checkout, so it cannot say this tree is stale - and the post-fill guard will not say so either' };
  }
  const mine = staleLines(report.out).filter((l) => namesTree(l, ctx.dir));
  if (mine.length) {
    return { ok: false, code: 'tree-id', line: `${ctx.dir} describes bytes it no longer has (${mine[0].trim()}), so the guard would refuse this fill after it was paid for; restamp it first: node tools/release/i18n_write_guard.mjs --only ${ctx.dir}` };
  }
  return { ok: true, code: 'tree-id', line: `${ctx.dir} carries the build id its own bytes derive` };
}

/* 4. The product's own gate, on the tree as it stands. The fleet's bar for a fill is the product's gate, and a
   gate that is already red cannot be made green by filling: the run would spend and then go red in the step
   that runs it. */
export const GATES = ['tools/i18n-chrome.mjs', 'tools/check-tree.mjs', 'tools/check-packs.mjs'];
/* THE PRODUCT'S OWN GATE IS THE ONE ITS OWN CI RUNS. GATES below is aethon-desktop's set, and requiring those
   three names refused REDLINE for carrying no gate while its tree carries tools/i18n/gate.py, english-words.py,
   latin-runs.py and release-gate.py - gate.py being the very tool that printed its 4,168 failures in the same
   session. A product declares its gate in its own i18n workflow; that declaration is the fact, and it is read
   here rather than kept as a list of product names. A command that measures a deployed site (it names an http
   URL) is named and not run: this preflight runs offline and before any money is spent. */
export function declaredGates(root) {
  const wf = path.join(root, '.github', 'workflows');
  if (!fs.existsSync(wf)) return [];
  const out = [];
  for (const f of fs.readdirSync(wf).sort()) {
    if (!/\.ya?ml$/.test(f) || !/i18n|lang/i.test(f)) continue;
    let text = '';
    try { text = fs.readFileSync(path.join(wf, f), 'utf8'); } catch (e) { continue; }
    for (const line of text.split('\n')) {
      const m = /^\s*(?:-\s*)?run:\s*(.+)$/.exec(line);
      if (!m) continue;
      const cmd = m[1].trim().replace(/^['"]|['"]$/g, '');
      if (/https?:\/\//.test(cmd)) { out.push({ script: null, cmd, why: 'measures a deployed site, not this tree' }); continue; }
      const parts = cmd.split(/\s+/);
      const script = parts.find((t) => /^tools\/.*\.(py|mjs)$/.test(t));
      if (!script) continue;
      if (!fs.existsSync(path.join(root, script))) continue;
      out.push({ script, args: parts.slice(parts.indexOf(script) + 1), cmd });
    }
  }
  return out;
}

/* A RED GATE IS NOT ALWAYS A STOP. Where a product's own gate can say WHICH cells it failed, and every one of
   them is in the queue this run would fill, the fill is the repair and refusing it would refuse the only thing
   that can turn the gate green. Where even one failing cell is outside the queue - a picker mismatch, a stale
   exception, a key no pack asks for - the run would leave the gate red and pay for the attempt, so it refuses
   and names the cell. The gate's own data is the only source for this: nothing here re-derives a failure. */
export function gateCells(ctx, rel, interp) {
  const r = run([interp, rel, '--json'], ctx.root);
  const text = String(r.out || '');
  const at = text.indexOf('{');
  if (at < 0) return null;
  try {
    const j = JSON.parse(text.slice(at));
    if (!j || !Array.isArray(j.cells)) return null;
    return { cells: j.cells.filter((c) => c && c.lang && c.key), other: Number(j.other_failures || 0), sample: Array.isArray(j.other_sample) ? j.other_sample : [] };
  } catch { return null; }
}

export function queuedCells(file) {
  const set = new Set();
  let doc = null;
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return set; }
  const loc = doc && doc.locales ? doc.locales : doc;
  if (!loc || typeof loc !== 'object') return set;
  for (const [lang, keys] of Object.entries(loc)) {
    if (!Array.isArray(keys)) continue;
    for (const k of keys) set.add(lang + '\u0000' + k);
  }
  return set;
}

/* A CELLS FILE IS A REQUEST FOR EXACTLY THESE CELLS. A run that says 500 and spends on 7,487 is the failure this
   whole lane is about, so a committed cells file is handed to the fill as the queue - but only after every cell in
   it has been checked against the slot list built from the tree as it stands:
     - a cell that is still a slot            -> handed to the fill;
     - a cell the pack already translates     -> counted and dropped, because it needs no money;
     - a cell the tree no longer asks for     -> refused by name, because a stale list is a spend on cells that do
                                                 not exist and no ledger line would ever show it.
   The file's own count is printed against what the fill is handed, so a short run is visible rather than inferred. */
export function packValue(ctx, lang) {
  const bp = bundlePath(ctx.dir);
  if (bp) {
    try { const b = readBundle(bp).parsed; return (b && b[lang] && typeof b[lang] === 'object') ? b[lang] : null; } catch { return null; }
  }
  const f = path.join(ctx.dir, `${lang}.${ctx.kind}`);
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; }
}

export function checkCellsFile(ctx) {
  if (!ctx.cellsFile) return { ok: null, line: 'no cells file was named, so the fill is handed the whole queue' };
  if (!fs.existsSync(ctx.cellsFile)) return { ok: false, code: 'cells', line: `the cells file ${ctx.cellsFile} is not in this checkout, so the run cannot say which cells it was asked for` };
  let doc = null;
  try { doc = JSON.parse(fs.readFileSync(ctx.cellsFile, 'utf8')); } catch (e) { return { ok: false, code: 'cells', line: `the cells file ${ctx.cellsFile} is not JSON (${e.message}), so nothing can be read from it` }; }
  const loc = doc && doc.locales ? doc.locales : doc;
  if (!loc || typeof loc !== 'object' || Array.isArray(loc)) return { ok: false, code: 'cells', line: `the cells file ${ctx.cellsFile} is not an object of locale -> keys` };
  const named = Object.values(loc).reduce((n, ks) => n + (Array.isArray(ks) ? ks.length : 0), 0);
  if (!named) return { ok: false, code: 'cells', line: `the cells file ${ctx.cellsFile} names no cell, so the run would fill nothing` };
  const queue = queuedCells(ctx.sourcesOut);
  const handed = {}; let done = 0; const stale = [];
  for (const [lang, keys] of Object.entries(loc)) {
    if (!Array.isArray(keys)) continue;
    for (const k of keys) {
      if (queue.has(lang + '\u0000' + k)) { (handed[lang] = handed[lang] || []).push(k); continue; }
      const pack = packValue(ctx, lang);
      if (pack && typeof pack[k] === 'string' && pack[k] !== k) { done += 1; continue; }
      stale.push(`${lang}:${String(k).slice(0, 48)}`);
    }
  }
  if (stale.length) {
    return { ok: false, code: 'cells', line: `the cells file names ${stale.length} cell(s) that are neither a slot nor a translated cell - ${stale.slice(0, 3).join('; ')}${stale.length > 3 ? ` (+${stale.length - 3} more)` : ''} - so it is a stale list and the run would pay for cells the tree does not have` };
  }
  const kept = Object.values(handed).reduce((n, ks) => n + ks.length, 0);
  const batchPath = ctx.cellsOut || ctx.sourcesOut.replace(/\.json$/i, '') + '.batch.json';
  fs.writeFileSync(batchPath, JSON.stringify(handed, null, 1));
  return { ok: true, code: 'cells', batchPath, line: `cells file ${ctx.cellsFile} names ${named} cell(s) across ${Object.keys(loc).length} locale(s): ${kept} are still slots and are handed to the fill, ${done} are already translated and cost nothing, 0 are stale - the batch is ${batchPath}` };
}

export function checkGate(ctx) {
  const ran = [];
  /* A PRODUCT THAT DECLARES ITS OWN GATE IS NOT A PRODUCT WITHOUT ONE. When none of GATES is in the product's
     tree, the gates its own workflow declares are asked to run instead - and a red one still refuses, with its
     own line, because the reason the refusal exists has not changed. */
  /* A repo root may be named relative to the checkout (the workflow's site-repo) or as an absolute path (a
     person running this by hand); both are the same tree and neither may resolve to a path that is not there. */
  const at = (p) => (path.isAbsolute(String(p || '')) ? p : path.join(ctx.root, p));
  const productRoot = ctx.repoRoot ? at(ctx.repoRoot) : ctx.root;
  const declared = GATES.some((g) => fs.existsSync(ctx.repoRoot ? at(path.join(ctx.repoRoot, g)) : path.join(ctx.root, g)))
    ? [] : declaredGates(productRoot);
  const gates = declared.filter((d) => d.script).map((d) => d.script);
  for (const g of [...GATES, ...gates]) {
    /* THE PATH IS THE ONE THE POST-FILL STEP USES, from the same working directory: `node site-repo/<gate>`
       run from the checkout root, not `node <gate>` run from inside the product repository. A gate that
       resolves its packs against the working directory would answer about a different tree, and the two
       readings would disagree exactly where it matters - before and after the money. */
    const rel = ctx.repoRoot ? path.join(ctx.repoRoot, g) : g;
    const p = ctx.repoRoot ? at(rel) : path.join(ctx.root, rel);
    if (!fs.existsSync(p)) continue;
    const d = declared.find((x) => x.script === g);
    const r = d
      ? run([g.endsWith('.py') ? 'python3' : 'node', rel, ...(d.args || [])], ctx.root)
      : run(['node', rel, ...(g.endsWith('i18n-chrome.mjs') ? ['check'] : [])], ctx.root);
    ran.push(g);
    if (r.status !== 0) {
      const first = String(r.out || '').split('\n').find((l) => /FAIL|COULD-NOT-RUN|refus/i.test(l)) || String(r.out || '').split('\n').filter(Boolean).slice(-1)[0] || 'no line of output';
      /* THE FILL IS THE REPAIR WHEN THE RED IS THE QUEUE. Asked only of a product's own declared gate, because
         only that gate is ours to ask for data; a gate that cannot answer keeps the old refusal. */
      if (d && ctx.sourcesOut && fs.existsSync(ctx.sourcesOut)) {
        const data = gateCells(ctx, rel, g.endsWith('.py') ? 'python3' : 'node');
        if (data) {
          const q = queuedCells(ctx.sourcesOut);
          /* ONE FILL WRITES ONE SURFACE. REDLINE's gate measures web, desktop and android, and a fill pointed at
             src/ui writes only the desktop packs: comparing all three surfaces with one queue refused a correct
             fill for 160 web and android cells it could never have written. So the comparison is scoped to the
             surface this fill writes, named by --surface; when it is not named and the gate spans more than one,
             the refusal says which ones, because guessing here would silently grade a fill on another surface's
             work. */
          const surfaces = [...new Set(data.cells.map((c) => c.surface))].sort();
          /* THE QUEUE SAYS WHICH SURFACE THIS FILL WRITES, and that is the default. A single-surface fill used to be
             refused for not naming one, which blocked every such fill in the fleet on a question the queue could
             answer by itself: a surface whose failing cells are in this queue is a surface this fill writes. Two
             surfaces covered and no name is still a refusal - there the run really does not know. --surface names
             one explicitly, and --surface all compares every one, for a fill that writes them all. */
          /* A SURFACE IS COVERED WHEN THE QUEUE SPEAKS ITS KEY SPACE, not when one of its cells happens to share a
             (locale, key) pair with the queue: the same English string lives on more than one surface, so the pair
             test called all three surfaces covered on a desktop-only queue and refused a fill that was correct. The
             key set is the surface's own vocabulary, and a fill of one surface's packs carries that vocabulary and
             not another's. */
          const queueKeys = new Set();
          for (const k of q) queueKeys.add(String(k).split('\u0000')[1]);
          const covered = surfaces.filter((sv) => {
            const keys = [...new Set(data.cells.filter((c) => c.surface === sv).map((c) => c.key))];
            if (!keys.length) return false;
            const hit = keys.filter((k) => queueKeys.has(k)).length;
            return hit / keys.length >= 0.5;
          });
          let scope = ctx.surface || '';
          if (scope && scope !== 'all' && !covered.includes(scope)) {
            return { ok: false, code: 'gate', line: `--surface ${scope} was named but this queue carries none of ${scope}'s failing cells (it covers ${covered.length ? covered.join(', ') : 'none of the gate\'s surfaces'}), so the comparison would be against a surface this fill does not write - nothing was compared and nothing was spent` };
          }
          if (!scope) {
            if (covered.length === 1) scope = covered[0];
            else if (covered.length === 0) {
              return { ok: false, code: 'gate', line: `${g} is red on ${data.cells.length} cell(s) and none of them is in this queue, so this fill cannot turn it green - nothing was compared and nothing was spent` };
            } else {
              return { ok: false, code: 'gate', line: `${g} measures ${surfaces.length} surfaces (${surfaces.join(', ')}) and this queue covers ${covered.length} of them (${covered.join(', ')}) - name the one this fill writes with --surface, or --surface all if it writes every one; nothing was compared and nothing was spent` };
            }
          }
          const mine = scope === 'all' ? data.cells.slice() : data.cells.filter((c) => c.surface === scope);
          const outside = mine.filter((c) => !q.has(c.lang + '\u0000' + c.key));
          if (data.other && !ctx.surface) {
            const one = data.sample.length ? String(data.sample[0]).trim().slice(0, 220) : first.trim().slice(0, 200);
            return { ok: false, code: 'gate', line: `${g} is red on ${data.other} failure(s) that are not cells a fill can write, so the fill would leave it red - the first is: ${one}` };
          }
          if (mine.length && !outside.length) {
            return { ok: true, code: 'gate', line: `${g} is red only on ${scope === 'all' ? 'the' : scope + ' '}cells this fill will fill: ${mine.length} failing cell(s), every one of them in the queue (${q.size} queued), so the fill is the repair and not a hope` };
          }
          if (outside.length) {
            return { ok: false, code: 'gate', line: `${g} is red on ${outside.length} cell(s) this fill will not fill - ${outside.slice(0, 3).map((c) => `${c.surface}:${c.lang}:${String(c.key).slice(0, 40)}`).join('; ')}${outside.length > 3 ? ` (+${outside.length - 3} more)` : ''} - so the run would leave the gate red and pay for the attempt` };
          }
        }
      }
      return { ok: false, code: 'gate', line: `${g} is already red on this tree before the fill (exit ${r.status}): ${first.trim().slice(0, 240)} - a fill cannot turn it green, and this run would pay for the attempt` };
    }
  }
  if (!ran.length) {
    /* A GATE THAT SHOULD BE HERE AND IS NOT IS A REFUSAL. A PRODUCT THAT SHIPS NO GATE HERE IS A FACT.
       Measured 2026-12-26: every self-fill printed "none of ... is in this checkout, so the product's own gate
       cannot be read here; not a pass" and then filled anyway - prism's packs live in this repository and none of
       the three gate names exists anywhere in it, so the line was true every night and read as a warning. Main's
       ruling: stop when the gate should be readable and is not, and say NOT-APPLICABLE with its reason when the
       product ships none here. The difference is the repository, not the run. */
    if (ctx.repoRoot) {
      return { ok: false, code: 'gate', line: `${ctx.repoRoot} was checked out as the product's own tree and carries none of ${GATES.join(', ')}, so the product's own gate should be here and is not - this fill would pay for packs its own check cannot read` };
    }
    /* NOT APPLICABLE IS A FACT ABOUT THE REPOSITORY AND IT IS ALSO A REASON NOT TO SPEND. Measured 2026-12-28,
       run 52227412841: the preflight printed this line, went green, and then filled 37 cells (eo 13, eu 14, haw 9,
       ky 1) and spent before the door refused the next locale on product_cap_reached. Nothing could grade those 37
       cells, and the run said so itself before authorising them. A line that says "nothing was measured by it" is
       the preflight telling you it cannot answer the question the fill exists to satisfy; honesty about the hole
       is not a substitute for not walking into it. The repair is to make the gate runnable - ship the gates into
       the product, or name a checkout that carries them with --repo-root - not to spend and hope. */
    return { ok: false, code: 'gate', line: `NOT APPLICABLE and therefore not fillable: this product's packs live in this repository and it ships none of ${GATES.join(', ')}, so the product's own gate cannot be run on the packs a fill would write - nothing would measure them, and a fill whose result nothing can grade is a spend nobody can check. Make the gate runnable for this product first: ship ${GATES.join(', ')} into it, or run this preflight with --repo-root naming a checkout that carries them, then re-run (nothing was sent; nothing was spent)` };
  }
  return { ok: true, code: 'gate', line: `${ran.join(' and ')} green on the tree as it stands` };
}

/* 4b. THE QUEUE MUST BE THE QUEUE THAT WAS ASKED FOR.

   The landing check asks whether the bytes have somewhere to go. It never asked whether they are the bytes
   anyone asked for: on 2026-12-24 a request for one language produced a slot list of 6,988 cells across 97
   locales, and every check in this file would have passed it. A fill pays for what it is handed, so a queue
   wider than the request is the same failure as a fill with nowhere to land - money spent on work nobody
   asked for - and it is worse to notice, because the bill looks like a big night rather than a mistake.

   So the queue is compared with the scope the run names. If the list holds a locale the request did not name,
   the run refuses and prints both numbers, and writes the narrowed list so the next run has something honest
   to hand the fill. A run with no --locales says so instead of passing: "no scope was named" is not a match.
   */
export function checkScope(ctx, listPath) {
  const want = (ctx.locales || []).slice();
  if (!want.length) return { ok: null, code: 'scope', line: 'no --locales was named, so there is no scope to compare the queue against; the fill would be handed whatever the tree holds' };
  let doc;
  try { doc = JSON.parse(fs.readFileSync(listPath, 'utf8')); } catch (e) {
    return { ok: false, code: 'scope', line: `the slot list at ${listPath} could not be read (${e.message}), so the queue cannot be compared with the ${want.length} locale(s) this run names` };
  }
  const have = Object.keys(doc).filter((k) => !k.startsWith('_'));
  const cells = have.reduce((n, k) => n + (Array.isArray(doc[k]) ? doc[k].length : 0), 0);
  const wantCells = want.reduce((n, k) => n + (Array.isArray(doc[k]) ? doc[k].length : 0), 0);
  const extra = have.filter((c) => !want.includes(c));
  if (extra.length) return { ok: false, code: 'scope', cells, wantCells, extra, line: `the queue holds ${cells} cell(s) across ${have.length} locale(s) but this run was asked for ${wantCells} cell(s) across ${want.length} (${want.join(', ')}); the ${extra.length} other locale(s) hold ${cells - wantCells} cell(s) the request did not name` };
  const absent = want.filter((c) => !have.includes(c));
  if (absent.length) return { ok: false, code: 'scope', cells, wantCells, line: `this run was asked for ${want.join(', ')} but the queue holds nothing for ${absent.join(', ')}, so the scope and the list disagree` };
  /* A QUEUE NARROWER THAN THE REQUEST IS THE QUIET FAILURE. Wider spends too much and shows up in the bill; narrower
     looks like success and leaves cells behind while the report says the language is done. So when the request names
     how many cells it expects, the list has to hold that many: 73 against 88 was the ORBIT queue that would have
     left the surf labels and every plural form unfilled under a green light. */
  if (ctx.expectCells && cells !== ctx.expectCells) {
    return { ok: false, code: 'scope', cells, wantCells, line: `the queue holds ${cells} cell(s) for ${have.length} locale(s) but this run expects ${ctx.expectCells}, so ${cells < ctx.expectCells ? 'it would leave ' + (ctx.expectCells - cells) + ' cell(s) behind and report the language done' : 'it would buy ' + (cells - ctx.expectCells) + ' cell(s) the request did not name'}` };
  }
  return { ok: true, code: 'scope', cells, wantCells, line: `${cells} cell(s) across ${have.length} locale(s), which is the scope this run named` + (ctx.expectCells ? ` and the ${ctx.expectCells} it expects` : '') };
}

/* 5. Where the filled packs land. A fill whose bytes have nowhere to go has spent the account for nothing:
   run 50335207744 filled NUR's packs into a runner checkout and threw them away. */
export function checkLanding(ctx) {
  /* A PATCH IS A DESTINATION, NOT A WAY AROUND THIS CHECK. The check exists because a fill whose bytes have
     nowhere to go spends the account for nothing. A patch file is somewhere for the bytes to go, so the run names
     it and the guard checks that the name is a real destination: a directory that exists, and a path no other run
     has already written, because two runs' cells in one file cannot be traced to the spend that paid for them.
     Naming the mode without naming the file refuses rather than passing: a forgotten flag must not become a
     silent spend, and a guard that treats "no destination named" as "destination fine" is a rubber stamp. */
  const mode = ctx.land === 'as-patch' ? 'patch' : ctx.land;
  if (mode === 'patch') {
    if (!ctx.patchOut) return { ok: false, code: 'landing', line: 'patch mode was named but no patch file was named, so there is no destination to check and a forgotten --patch-out would be a silent spend' };
    const outDir = path.dirname(path.resolve(ctx.root, ctx.patchOut));
    if (!fs.existsSync(outDir)) return { ok: false, code: 'landing', line: `patch mode names ${ctx.patchOut} but ${outDir} is not there, so the patch this run pays for would have nowhere to be written` };
    if (fs.existsSync(path.resolve(ctx.root, ctx.patchOut))) return { ok: false, code: 'landing', line: `patch mode names ${ctx.patchOut} and a file is already there, so this run's cells would be mixed into another run's patch and the spend could not be traced to the file` };
    return { ok: true, code: 'landing', line: `packs land as a patch at ${ctx.patchOut}, which the build lane applies; this run must end by naming that file and the cells it carries` };
  }
  if (mode) return { ok: false, code: 'landing', line: `landing mode "${ctx.land}" is not one this guard knows; the modes are as-patch with --patch-out, a self fill with --self-fill, or a site checkout with --repo-in` };
  if (ctx.selfFill) {
    const rem = run(['git', 'remote', 'get-url', 'origin'], ctx.root);
    if (rem.status !== 0) return { ok: false, code: 'landing', line: `this is a self fill but the checkout has no origin remote, so the branch the packs go back on cannot be pushed and the money buys bytes nobody keeps` };
    if (!ctx.releaseToken) return { ok: null, code: 'landing', line: 'no RELEASE_TOKEN: the branch will still be pushed with the run token, but the pull request for it will not open' };
    return { ok: true, code: 'landing', line: `packs land on i18n-fill/<run id> in ${ctx.repo}, for a pull request` };
  }
  const site = path.join(ctx.root, 'site-repo');
  if (!fs.existsSync(site)) return { ok: false, code: 'landing', line: `${ctx.repoIn} was named for the packs but the checkout produced no site-repo directory, so the fill would spend and have nowhere to write the result` };
  const git = run(['git', '-C', site, 'rev-parse', '--is-inside-work-tree'], ctx.root);
  if (git.status !== 0) return { ok: false, code: 'landing', line: `site-repo is there but is not a git work tree, so the commit the packs land in cannot be made` };
  return { ok: true, code: 'landing', line: `packs land in site-repo (${ctx.repoIn}) on a branch named for the run` };
}

/* 6. The record the fill writes as it goes. A code that does not clear until the day turns was already refused
   today: asking again buys nothing, because the door will refuse it again. */

/* THE STATE BRANCH KNOWS WHAT THE RUNNER'S /tmp FORGETS. The per-cell record lived only in the checkout the
   fill was about to throw away, so every run printed "no record at ...", spent a run learning nothing, and
   the cause list on the i18n-fill-state branch was the only memory that survived. The fill now writes its
   cells into that same state JSON, so this reads them and says what it knows instead of saying it cannot
   look. Measured 2026-12-30: ident's 29 Dec attempt refused 12 cells in ku with product_cap_reached and the
   next preflight could not see it. */
export function cellsFromState(ctx) {
  if (!ctx.stateFile || !fs.existsSync(ctx.stateFile)) return null;
  let st = null;
  try { st = JSON.parse(fs.readFileSync(ctx.stateFile, 'utf8')); } catch { return null; }
  const mine = (st && st.cells && ctx.product) ? st.cells[String(ctx.product).toLowerCase()] : null;
  if (!mine) return null;
  const refused = [];
  for (const [loc, e] of Object.entries(mine)) {
    if (!e || typeof e !== 'object') continue;
    for (const code of (e.codes || (e.code ? [e.code] : []))) {
      if (DOES_NOT_CLEAR_TODAY.some((c) => String(code).includes(c))) refused.push({ loc, code, at: String(e.at || '').slice(0, 10) });
    }
  }
  if (!refused.length) {
    const n = Object.keys(mine).length;
    return { ok: null, line: `the state branch carries ${n} locale(s) of this product's cells and none was refused with a code that does not clear until the day turns` };
  }
  const today = refused.filter((r) => r.at === TODAY);
  const first = refused[0];
  const line = `${refused.length} cell group(s) were refused with a code that does not clear today - ${first.loc} on ${first.at} with ${first.code}` +
    (today.length ? `, and ${today.length} of them today` : ', none of them today');
  return today.length ? { ok: false, line } : { ok: null, line };
}

export function checkRecord(ctx) {
  /* THE SAME PATH THE FILL WRITES. Measured 2026-12-24: the first nightly run passed this check with "no record at
     (none named)" while the fill it guards wrote ident-web/i18n-fill-record.json. A guard reading a different file
     from the one the run writes cannot answer the question it asks. */
  const file = ctx.recordFile || (ctx.dir ? defaultRecordPath(ctx.dir) : '');
  /* A missing record is what this preflight exists to notice, so it is named before anything is judged. */
  let rec = null;
  if (file && !fs.existsSync(file)) {
    const fromState = cellsFromState(ctx);
    if (fromState) return { ok: fromState.ok, code: 'record', line: fromState.line };
    return { ok: null, code: 'record', line: `no record at ${file}, so this run has no memory of what was already refused today` };
  } else if (file) {
    rec = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  if (!rec) return { ok: null, code: 'record', line: `no record at ${file || '(none named)'}, so this run has no memory of what was already refused today` };
  const hits = [];
  for (const [loc, keys] of Object.entries(rec)) {
    if (loc.startsWith('_') || !keys || typeof keys !== 'object') continue;
    for (const [k, e] of Object.entries(keys)) {
      if (!e || e.source !== 'refused') continue;
      const code = String(e.code || '');
      if (String(e.at || '') === TODAY && DOES_NOT_CLEAR_TODAY.some((c) => code.includes(c))) hits.push(`${code} on ${loc}/${k}`);
    }
  }
  if (hits.length) return { ok: false, code: 'record', line: `this record already refused ${hits.length} cell(s) today with a code that does not clear until the day turns (${hits[0]}), so a fill now would be refused the same way` };
  return { ok: true, code: 'record', line: 'no cell in the record was refused today with a code that does not clear until the day turns' };
}

/* Door refusals that name a window they clear on: these re-permit one attempt after that window, and the rest
   keep refusing until something changes. */
export const RE_PERMITTING = new Set(['rate_limited', 'product_cap_reached']);

/* 7. The repetition guard. A dispatch that fails twice for the same reason is not a retry, it is a repetition,
   and it costs what the first one cost. */
export function checkRepeat(ctx) {
  if (!ctx.stateFile || !fs.existsSync(ctx.stateFile)) {
    return { ok: null, code: 'repeat', line: 'no fill-state record in this checkout, so no earlier cause is known; this run cannot tell a first attempt from a fifth' };
  }
  const st = JSON.parse(fs.readFileSync(ctx.stateFile, 'utf8'));
  const mine = (st.entries || []).filter((e) => e.product === ctx.product).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  if (!mine.length) return { ok: true, code: 'repeat', line: `no earlier run of ${ctx.product} left a cause` };
  const last = mine[mine.length - 1];
  if (last.ok) return { ok: true, code: 'repeat', line: `the last run of ${ctx.product} succeeded (run ${last.run || '?'} at ${last.at})` };
  const ageH = (Date.parse(NOW) - Date.parse(last.at)) / 36e5;
  if (!(ageH <= 12)) return { ok: true, code: 'repeat', line: `the last failure of ${ctx.product} was ${ageH.toFixed(1)}h ago, past the 12h window, so this is a new attempt` };
  if (ctx.overrideReason) return { ok: true, code: 'repeat', line: `the last run of ${ctx.product} failed with "${last.code}" ${ageH.toFixed(1)}h ago, and this dispatch carries a reason: ${ctx.overrideReason}` };

  /* A REFUSAL THAT NAMES ITS OWN RESET WINDOW IS NOT A REPEAT, IT IS A WAIT. Measured 2026-12-28: run 52227412841
     stopped on "http 429 product_cap_reached" and the next scheduled tranche refused itself with "failed 0.4h ago
     and nothing has succeeded since, so this dispatch would repeat it at the same price" - and would have said
     that every 0.4h forever, because the cause was a cap with a reset time, not a defect to fix. The rule carries
     the KIND of the last failure: a door refusal that names a window (rate_limited, product_cap_reached) re-permits
     ONE attempt once that window has passed, and then the same rule holds the next one; a code failure - a gate
     that was red, a fill that wrote the wrong thing - keeps refusing until something changes, because its cause
     does not clear by itself. Where the window is not recorded, the sentence says when to come back instead of
     telling someone to fix a cause that does not exist. */
  const cause = classifyRefusal(String(last.code || ''));
  if (RE_PERMITTING.has(cause.code)) {
    const named = last.retry_at || last.reset_at || last.reset || '';
    /* A WINDOW THE DOOR DID NOT NAME, TAKEN FROM ONE WE MEASURED. product_cap_reached arrives with no reset at all,
       so before this every such refusal waited out the day. The floor is ABOVE the observation (120 minutes against
       a single 90-minute observation), it doubles on each further refusal, and the sentence says it is assumed and
       where the number came from - so a reader can disagree with it instead of inheriting it. */
    let assumed = NaN, run = 0;
    if (!named && cause.code === 'product_cap_reached') {
      for (let i = mine.length - 1; i >= 0 && !mine[i].ok && classifyRefusal(String(mine[i].code || '')).code === 'product_cap_reached'; i--) run++;
      if (run >= PRODUCT_CAP_MAX_ATTEMPTS) {
        return { ok: false, code: 'repeat', line: `${ctx.product} has been refused with ${cause.code} ${run} time(s) in a row, so this is not a window to wait for but a cap that has not moved: the wait doubles each time and this rule stops permitting attempts until something else changes - dispatch with override_reason saying what did` };
      }
      assumed = Date.parse(last.at) + PRODUCT_CAP_REOPEN_MINUTES * Math.pow(2, Math.max(0, run - 1)) * 60e3;
    }
    const windowEnd = named
      ? Date.parse(named)
      : (Number.isFinite(Number(last.retry_after)) ? Date.parse(last.at) + Number(last.retry_after) * 1000 : assumed);
    const endedAt = Number.isFinite(windowEnd) ? new Date(windowEnd).toISOString() : '';
    if (endedAt && Date.parse(NOW) >= windowEnd) {
      return { ok: true, code: 'repeat', line: `the last run of ${ctx.product} was refused with ${cause.code} ${ageH.toFixed(1)}h ago, which clears on ${cause.clears}; that window ended at ${endedAt}${Number.isFinite(assumed) && !named ? ' (assumed, from the one measurement on 2026-12-31)' : ''}, so this is one permitted attempt, not a repetition - and if it is refused the same way, the wait doubles and this rule holds the next one again` };
    }
    const comeBack = endedAt || new Date(Date.parse(last.at) + 12 * 36e5).toISOString();
    const assumedNote = Number.isFinite(assumed) ? ` (this run assumed ${PRODUCT_CAP_REOPEN_MINUTES}-minute window, doubling, from the one measurement on 2026-12-31: refused 08:09Z, answered 200 at 09:43:43Z)` : '';
    return { ok: false, code: 'repeat', line: `${ctx.product} was refused with ${cause.code} ${ageH.toFixed(1)}h ago in run ${last.run || '?'}, which clears on ${cause.clears}${endedAt ? ` and whose window ends at ${endedAt}` : ' and whose reset time this run did not record'}${assumedNote}; this is a wait, not a fix - retry after ${comeBack}, not before` };
  }
  return { ok: false, code: 'repeat', line: `${ctx.product} failed ${ageH.toFixed(1)}h ago in run ${last.run || '?'} with "${last.code}" and nothing has succeeded since, so this dispatch would repeat it at the same price; fix the cause, or dispatch again with override_reason saying what changed` };
}

/* A CHECK THAT THROWS HAS NOT ANSWERED, and a run is not cleared by a check nobody could run: the refusal names
   the check and the throw, so the next person fixes the check instead of reading a green run that measured
   nothing. */
export function guard(name, fn) {
  try { return fn(); }
  catch (e) { return { ok: false, code: `${name}-unreadable`, line: `the ${name} check itself threw: ${String((e && e.message) || e).slice(0, 200)}` }; }
}

/* ---- the queue, counted once, in the file the fill is then handed ---- */
export function countSlots(file) {
  if (!file || !fs.existsSync(file)) return null;
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  let cells = 0;
  for (const [loc, keys] of Object.entries(j)) { if (!loc.startsWith('_') && Array.isArray(keys)) cells += keys.length; }
  return { cells, locales: Object.keys(j).filter((k) => !k.startsWith('_')).length };
}

function main() {
  const [,, product, dir, kind] = process.argv;
  const ctx = {
    product: product || '',
    dir: dir || '',
    kind: kind || 'json',
    route: opt('route', 'auto'),
    locales: (opt('locales', '') || '').split(',').filter(Boolean),
    selfFill: has('self-fill'),
    scheduled: has('scheduled'),
    repo: opt('repo', ''),
    repoIn: opt('repo-in', ''),
    releaseToken: opt('release-token', ''),
    recordFile: opt('record', ''),
    stateFile: opt('state', ''),
    overrideReason: opt('override-reason', ''),
    sourcesOut: opt('sources-out', ''),
    staleOut: opt('stale-out', ''),
    repoRoot: opt('repo-root', ''),
    surface: opt('surface', ''),
    cellsFile: opt('cells-file', ''),
    cellsOut: opt('cells-out', ''),
    land: opt('land', ''),
    patchOut: opt('patch-out', ''),
    expectCells: Number(opt('expect-cells', '')) || 0,
    root: process.cwd(),
  };
  if (!ctx.product || !ctx.dir) {
    console.error('COULD-NOT-RUN: usage is <product> <dir> <json|js> --route <auto|translate|instruct>; nothing was checked');
    process.exit(3);
  }
  const sched = checkScheduledScope(ctx);
  if (!sched.ok) { console.error(`REFUSED-BEFORE-SPEND ${sched.code}: ${sched.line}`); process.exit(3); }
  if (ctx.scheduled) console.log(`preflight: ${sched.line}`);

  const tree = checkTree(ctx);
  console.log(`preflight: ${tree.line}`);
  if (!tree.ok) { console.error(`REFUSED-BEFORE-SPEND ${tree.code}: ${tree.line}`); process.exit(3); }

  /* The queue, before anything else is checked, because a fill with nothing to do costs nothing and a refusal
     about a run that was never going to spend anything is noise. */
  let queue = null;
  /* A SCOPED LIST IS NOT REGENERATED. The first run writes one when the tree's queue is wider than the request,
     and the second run hands it back; regenerating it from the tree would put the wider list back and the run
     would refuse forever, which is a guard that cannot be satisfied rather than one that cannot be fooled. */
  const alreadyScoped = ctx.sourcesOut && /\.scoped\.json$/i.test(ctx.sourcesOut) && fs.existsSync(ctx.sourcesOut);
  if (alreadyScoped) {
    queue = countSlots(ctx.sourcesOut);
    console.log(`preflight: queue ${queue.cells} cell(s) across ${queue.locales} locale(s), read from the scoped list ${ctx.sourcesOut} as it stands`);
  } else if (ctx.sourcesOut) {
    /* THE SAME TWO PLACES THE FILL STEP LOOKED IN, so moving the queue out of that step does not quietly stop
       a product's own asked-for-keys.json from being read. */
    const asked = [path.join(ctx.dir, '..', 'tools', 'asked-for-keys.json'), path.join(ctx.dir, 'tools', 'asked-for-keys.json')]
      .find((c) => fs.existsSync(c)) || '';
    const r = run(['node', 'tools/release/i18n-slot-list.mjs', '--tree', ctx.dir, ...(asked ? ['--asked', asked] : []), '--out', ctx.sourcesOut], ctx.root);
    /* A TREE WITH NO en PACK HAS NO STATEMENT OF WHAT IT ASKS FOR, and that is not a reason to refuse a fill:
       SENTRIX and EON are two of the five nightly products and neither carries one. The fill's default set is
       "the value still equals its key", which needs no en pack at all, so the list is missing and the run is
       not. It says which of the two it is instead of counting a list nobody wrote as a queue of zero. */
    if (r.status !== 0) {
      /* A CRASHED TOOL'S LAST LINE IS ITS NODE VERSION, not its reason: the first line that names one is the
         reason, and the last line is only the fallback when nothing names one. */
      const lines = String(r.out).split('\n').map((l) => l.trim()).filter(Boolean);
      const why = lines.find((l) => /^(COULD-NOT-RUN|Error:|FAIL)/.test(l)) || lines[lines.length - 1] || 'no output';
      console.log(`preflight: queue could not look - the slot list could not be written for ${ctx.dir} (${why}), so this run asks only for the cells that still equal their key and whatever the drift gate listed`);
      queue = null;
    } else queue = countSlots(ctx.sourcesOut);
  }
  if (ctx.staleOut) run(['node', 'tools/release/i18n-source-drift.mjs', '--tree', ctx.dir, '--sources-file', ctx.staleOut], ctx.root);

  /* The scope check runs before the rest, because it is the one that decides whether the money buys the right
     work: a run whose queue is wider than its request is refused here, and the narrowed list is written beside
     the wide one so the next run can hand it to the fill. */
  if (queue && ctx.sourcesOut) {
    const sc = guard('scope', () => checkScope(ctx, ctx.sourcesOut));
    console.log(`preflight: scope ${sc.ok === true ? 'ok' : sc.ok === null ? 'could not look' : 'REFUSED'} - ${sc.line}`);
    if (sc.ok === false) {
      const scopedPath = ctx.sourcesOut.replace(/\.json$/i, '') + '.scoped.json';
      try {
        const doc = JSON.parse(fs.readFileSync(ctx.sourcesOut, 'utf8'));
        const only = {};
        for (const k of Object.keys(doc)) if (k.startsWith('_') || ctx.locales.includes(k)) only[k] = doc[k];
        fs.writeFileSync(scopedPath, JSON.stringify(only, null, 1) + '\n');
        console.error(`REFUSED-BEFORE-SPEND scope: ${sc.line}; the list narrowed to this run's scope is ${scopedPath} (nothing was sent; nothing was spent)`);
        console.error(`re-run with --sources-out ${scopedPath} to hand the fill the queue this request named`);
      } catch (e) {
        console.error(`REFUSED-BEFORE-SPEND scope: ${sc.line}, and the narrowed list could not be written (${e.message}) (nothing was sent; nothing was spent)`);
      }
      process.exit(3);
    }
  }

  const checks = [
    ['route', () => checkRoute(ctx)],
    ['tree-id', () => checkTreeId(ctx, run(['node', 'tools/release/i18n_write_guard.mjs', '--check'], ctx.root))],
    ['cells', () => checkCellsFile(ctx)],
    ['gate', () => checkGate(ctx)],
    ['landing', () => checkLanding(ctx)],
    ['record', () => checkRecord(ctx)],
    ['repeat', () => checkRepeat(ctx)],
  ];
  /* A CHECK THAT COULD NOT LOOK IS NOT A CHECK THAT PASSED, and the summary must not say it was. Measured
     2026-12-24: a preflight printed "gate could not look ... not a pass" and then "every check that can refuse this
     fill passed" on the next line, so the run read as green with its product gate unread. The names of the blind
     checks travel into the OK line, where the person about to spend money reads them. */
  const blind = [];
  const na = [];
  for (const [name, fn] of checks) {
    const r = guard(name, fn);
    console.log(`preflight: ${name} ${r.ok === true ? 'ok' : r.ok === null ? 'could not look' : r.ok === 'na' ? 'NOT APPLICABLE' : 'REFUSED'} - ${r.line}`);
    /* THE LINE MAY ALREADY SAY IT. The gate's NOT-APPLICABLE sentence ends with "(nothing was sent; nothing was
       spent)" itself, and appending it again printed it twice in the annotation of run 52460689457 - a log that
       stutters is a log people stop reading. Say it once, from whichever side says it first. */
    if (r.ok === false) {
      const said = /\(nothing was sent; nothing was spent\)\s*$/.test(String(r.line || ''));
      console.error(`REFUSED-BEFORE-SPEND ${r.code}: ${r.line}${said ? '' : ' (nothing was sent; nothing was spent)'}`);
      process.exit(3);
    }
    if (r.ok === null) blind.push(name);
    if (r.ok === 'na') na.push(`${name}: ${r.line}`);
  }
  /* NOT-APPLICABLE IS NOT SWALLOWED INTO THE GREEN. Main's condition on 2026-12-26: "A run that skipped the
     product's own check must say so where someone will notice it, or in three weeks nobody will know which
     products are being filled unchecked." So it gets its own line above the OK, every time. */
  if (na.length) console.log(`PREFLIGHT NOT-APPLICABLE: ${na.join(' | ')}`);
  /* THE LINE NAMES THE LIST THE FILL IS ACTUALLY HANDED. With a cells file that is the batch, not the queue: a
     summary that says 7,487 while the request said 500 is the sentence a person reads instead of the ledger. */
  if (queue && ctx.cellsFile && fs.existsSync(ctx.cellsOut || ctx.sourcesOut.replace(/\.json$/i, '') + '.batch.json')) {
    const b = countSlots(ctx.cellsOut || ctx.sourcesOut.replace(/\.json$/i, '') + '.batch.json');
    console.log(`preflight: queue ${b.cells} cell(s) across ${b.locales} locale(s) from the cells file, which is the list the fill is handed - ${queue.cells} cell(s) are in the whole queue and are not this run's business`);
  } else if (queue) console.log(`preflight: queue ${queue.cells} cell(s) across ${queue.locales} locale(s), which is the list the fill is handed`);
  if (ctx.land === 'patch') console.log(`preflight: landing mode patch - this run must write ${ctx.patchOut} and end by printing that path with the ${queue ? queue.cells : 0} cell(s) it bought, so the spend is traceable to the file it produced`);
  console.log(`PREFLIGHT OK: ${ctx.product} at ${ctx.dir}, route ${ctx.route}, every check that can refuse this fill passed before the first model call`
    + (blind.length ? `, with ${blind.length} check(s) that could not look: ${blind.join(', ')} - each said why on its own line above, and none of them is a pass` : ''));
  process.exit(0);
}

/* ---- the self-test. Fixtures on disk, no door, no ledger, no spend. ---- */
function selfTest() {
  let bad = 0;
  /* THE SUMMARY COUNTS ITSELF. It said "22 cases" while 26 assertions ran, because the number was written when
     there were 22 and four were added afterwards - a check reporting a count nobody re-derived. */
  let ran = 0;
  const t = (name, ok, why) => { ran += 1; if (ok) console.log(`PASS self-test case: ${name}`); else { bad += 1; console.log(`SELF-TEST FAIL ${name}: ${why}`); } };
  const tmp = fs.mkdtempSync('/tmp/preflight-selftest-');
  const mk = (rel, body) => { const p = path.join(tmp, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };

  /* 1. a tree that is not there refuses, and says which directory */
  const r1 = checkTree({ dir: path.join(tmp, 'nope'), kind: 'json' });
  t('a missing tree refuses', r1.ok === false && r1.code === 'no-tree' && r1.line.includes('nope'), JSON.stringify(r1));

  /* 2. a directory with files but no packs is read-nothing, not a pass */
  mk('empty/README.md', 'x');
  const r2 = checkTree({ dir: path.join(tmp, 'empty'), kind: 'json' });
  t('a directory with no packs is read-nothing', r2.ok === false && r2.code === 'read-nothing', JSON.stringify(r2));

  /* 3. packs are counted against what is there, so the line can be checked */
  mk('packs/de.json', '{"a":"A"}'); mk('packs/fr.json', '{"a":"A"}'); mk('packs/notes.txt', 'x');
  const r3 = checkTree({ dir: path.join(tmp, 'packs'), kind: 'json' });
  t('packs are counted, other files are counted but not read as packs', r3.ok === true && r3.line.includes('2 pack file(s) read of 3'), r3.line);

  /* 3b. a locale claimed by two pack files is refused, and both files are named: a fill that wrote one of
     them would count the locale twice and overwrite the other's provenance record */
  mk('dup/ar.js', 'window.TR["ar"]={"a":"A"};'); mk('dup/ar.json', '{"a":"A"}'); mk('dup/de.json', '{"a":"A"}');
  const r3b = checkTree({ dir: path.join(tmp, 'dup'), kind: 'js' });
  t('a locale claimed by two pack files is refused with both named',
    r3b.ok === false && r3b.code === 'duplicate-pack' && r3b.line.includes('ar.js + ar.json') && !r3b.line.includes('de:'),
    JSON.stringify(r3b));

  /* 4. the route: m2m100 cannot do the eighteen, and auto splits them */
  /* THE VOCABULARY COMES FROM BESIDE THIS FILE, never from a path that happens to exist on the machine that
     wrote the test. '/tmp/all' made this case pass only at home: the check then measures a directory instead of
     the thing it claims to measure, which is the class of defect this lane spent the day on. A copy of the
     script and this one JSON file is enough to run the suite anywhere. */
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.join(tmp, 'vocab');
  fs.mkdirSync(path.join(root, 'tools', 'release'), { recursive: true });
  fs.copyFileSync(path.join(here, 'm2m100-languages.json'), path.join(root, 'tools', 'release', 'm2m100-languages.json'));
  const c4 = checkRoute({ root, route: 'translate', locales: ['dv', 'haw'] });
  t('route m2m refuses a locale set it cannot carry', c4.ok === false && c4.code === 'route', JSON.stringify(c4));
  const c5 = checkRoute({ root, route: 'auto', locales: ['dv', 'de'] });
  t('route auto splits m2m from instruct instead of refusing', c5.ok === true && /1 of 2/.test(c5.line), c5.line);
  /* THE SCOPE IS THE PACK. A tree carrying three locales, one of them haw (no m2m100 vocabulary): with no
     --locales the check must read the three off the tree, not assume a literal, and with a named m2m route it
     must refuse by name rather than let the fill drop haw without asking. */
  mk('scopetree/ui/i18n-all.json', JSON.stringify({ de: { a: 'A' }, fr: { a: 'A' }, haw: { a: 'A' } }));
  const c5b = checkRoute({ root, kind: 'json', dir: path.join(tmp, 'scopetree/ui'), route: 'auto' });
  t('no --locales reads the scope off the tree and splits it by route', c5b.ok === true && /3 locale\(s\) read from the tree/.test(c5b.line) && /2 on m2m/.test(c5b.line) && /1 on instruct/.test(c5b.line), c5b.line);
  const c5c = checkRoute({ root, kind: 'json', dir: path.join(tmp, 'scopetree/ui'), route: 'translate' });
  t('no --locales with a named m2m route refuses and names the locale it would drop', c5c.ok === false && c5c.code === 'route' && c5c.line.includes('haw'), c5c.line);

  /* 5. the build-id check reads the guard's own words, and only its own tree */
  const staleLine = "cortex: FAIL - cortex/site-src/public/sw.js carries va0c9f06, but the tree's own bytes derive vc2fbf0f.";
  t('a stale line names the tree it is about', namesTree(staleLine, 'cortex/site-src/public/i18n') === true, 'did not match');
  t('a stale line about another tree is not this run\'s', namesTree(staleLine, 'prism/desk-src/app/i18n') === false, 'matched the wrong tree');
  const c6 = checkTreeId({ dir: 'prism/desk-src/app/i18n' }, { status: 1, out: staleLine });
  t('a stale tree elsewhere does not refuse this fill', c6.ok === true, JSON.stringify(c6));
  const c7 = checkTreeId({ dir: 'cortex/site-src/public/i18n' }, { status: 1, out: staleLine });
  t('a stale tree of this fill refuses it, before the money', c7.ok === false && c7.code === 'tree-id' && c7.line.includes('restamp'), JSON.stringify(c7));
  const c8 = checkTreeId({ dir: 'prism/desk-src/app/i18n' }, { status: 3, out: 'prism: COULD-NOT-MEASURE - not in this checkout' });
  t('an invariant that could not measure is could-not-look, not a pass', c8.ok === null, JSON.stringify(c8));

  /* 6. the product's gate: red before the fill refuses it */
  mk('gate/tools/check-tree.mjs', 'console.log("check-tree: lang gaps 12 entries across 2 packs, above the ceiling");console.log("FAIL: lang gaps above the ceiling");process.exit(1);\n');
  const c9 = checkGate({ root: path.join(tmp, 'gate'), repoRoot: '' });
  t('a gate that is already red refuses the fill', c9.ok === false && c9.code === 'gate' && c9.line.includes('check-tree'), JSON.stringify(c9));
  mk('okgate/tools/check-tree.mjs', 'console.log("check-tree: ok");process.exit(0);\n');
  const c10 = checkGate({ root: path.join(tmp, 'okgate'), repoRoot: '' });
  t('a green gate passes and is named', c10.ok === true && c10.line.includes('check-tree'), JSON.stringify(c10));
  const c11 = checkGate({ root: path.join(tmp, 'nogate'), repoRoot: '' });
  /* A FILL NOTHING CAN GRADE IS NOT A FILL, IT IS A SPEND. This used to be ok:'na' and the run went green on it
     and filled 37 cells (2026-12-28, run 52227412841). It is now a refusal that names both ways to make the gate
     runnable, and the selftest proves it refuses rather than that it prints the word. */
  t('a self-fill whose product ships no gate here is refused, not waved through', c11.ok === false && c11.code === 'gate' && /NOT APPLICABLE and therefore not fillable/.test(c11.line), JSON.stringify(c11));
  t('the refusal names both ways to make the gate runnable', /ship tools\/i18n-chrome\.mjs/.test(c11.line) && /--repo-root/.test(c11.line) && /nothing was spent/.test(c11.line), c11.line);
  /* THE OTHER HALF OF THE SAME DISTINCTION, and the one that refuses: a product repository WAS checked out and
     the gate is not in it. Same absence, different fact - the gate should be there. */
  const c11b = checkGate({ root: path.join(tmp, 'gate'), repoRoot: 'site-repo' });
  t('a checked-out product tree with no gate refuses the fill', c11b.ok === false && c11b.code === 'gate' && /should be here and is not/.test(c11b.line), JSON.stringify(c11b));

  /* 7. the record: today's non-clearing code refuses, yesterday's does not */
  const rec = mk('rec/i18n-fill-record.json', JSON.stringify({ de: { Hello: { source: 'refused', code: 'product_cap_reached', at: TODAY } } }));
  const c12 = checkRecord({ recordFile: rec });
  /* the record check reads the file the fill writes when nobody names one, or the guard and the run look at
     different files and the run keeps no memory */
  const c12b = checkRecord({ dir: path.join(tmp, 'rec-prod', 'i18n') });
  t('with no record named, the check looks where the fill writes', c12b.ok === null && c12b.line.includes('rec-prod/i18n-fill-record.json'), JSON.stringify(c12b));
  /* IT USED TO REFUSE, AND THAT REFUSAL WAS WRONG ON THE FIRST DAY IT FIRED. 2026-12-31: the door refused at 08:09Z
     with product_cap_reached, answered a probe at 09:43:43Z, and the 09:47Z dispatch was stopped by this check
     alone - nothing spent, nothing possible until the UTC day turned. A product cap is a window; checkRepeat owns
     when to come back, and this check no longer pretends to know the day. */
  t('a product cap recorded today does NOT refuse the fill - it is a window, and the repeat check owns it', c12.ok === true && /no cell in the record/.test(c12.line), JSON.stringify(c12));
  const recAcct = mk('rec-acct/i18n-fill-record.json', JSON.stringify({ de: { Hello: { source: 'refused', code: 'account_quota', at: TODAY } } }));
  t('the account allocation from today still refuses the fill, because that one does not clear inside the day', checkRecord({ recordFile: recAcct }).ok === false, 'let an account allocation through');
  const rec2 = mk('rec2/i18n-fill-record.json', JSON.stringify({ de: { Hello: { source: 'refused', code: 'product_cap_reached', at: '2020-01-01' } } }));
  t('a cap reached on another day does not refuse today', checkRecord({ recordFile: rec2 }).ok === true, 'refused a stale day');
  const rec3 = mk('rec3/i18n-fill-record.json', JSON.stringify({ de: { Hello: { source: 'machine', route: 'm2m', at: TODAY } } }));
  t('a filled cell is not a refusal', checkRecord({ recordFile: rec3 }).ok === true, 'read a fill as a refusal');

  /* 8. the repetition guard: a failure with nothing succeeding since refuses, a reason releases it, a success
        releases it, and a failure older than the window does not hold the lane */
  const st = mk('state/fill-state.json', JSON.stringify({ entries: [{ product: 'prism', code: 'gate', at: new Date(Date.parse(NOW) - 2 * 36e5).toISOString(), run: '1', ok: false }] }));
  const c13 = checkRepeat({ product: 'prism', stateFile: st });
  t('a failure two hours ago with nothing since refuses a repeat', c13.ok === false && c13.code === 'repeat' && c13.line.includes('"gate"'), JSON.stringify(c13));
  const c14 = checkRepeat({ product: 'prism', stateFile: st, overrideReason: 'the gate was fixed in 7d45cbf' });
  t('a dispatch that carries a reason is allowed through, and the reason is printed', c14.ok === true && c14.line.includes('7d45cbf'), JSON.stringify(c14));

  /* 8b. THE KIND OF THE LAST FAILURE DECIDES HOW IT CLEARS. A cap that names a window is a wait; a code failure
         is a defect. Before this, both were held by the same sentence, and a cap held the lane forever. */
  const capSt = mk('state2/fill-state.json', JSON.stringify({ entries: [{ product: 'nur', code: 'http 429 product_cap_reached', at: new Date(Date.parse(NOW) - 0.4 * 36e5).toISOString(), run: '52227412841', ok: false }] }));
  const d15 = checkRepeat({ product: 'nur', stateFile: capSt });
  t('a cap with no recorded reset refuses as a wait, names when to come back, and says the window was assumed from a dated measurement', d15.ok === false && /wait, not a fix/.test(d15.line) && /retry after /.test(d15.line) && /assumed 120-minute window/.test(d15.line) && /2026-12-31/.test(d15.line) && !/fix the cause/.test(d15.line), JSON.stringify(d15));
  /* TWO REFUSALS IN A ROW IS NOT A WINDOW, IT IS A CAP THAT HAS NOT MOVED. The wait doubles and the rule stops
     permitting attempts, so a short-window rule cannot become a hammer on a shared door. */
  const capTwice = mk('state2b/fill-state.json', JSON.stringify({ entries: [
    { product: 'nur', code: 'http 429 product_cap_reached', at: new Date(Date.parse(NOW) - 5 * 36e5).toISOString(), run: '1', ok: false },
    { product: 'nur', code: 'http 429 product_cap_reached', at: new Date(Date.parse(NOW) - 3 * 36e5).toISOString(), run: '2', ok: false },
  ] }));
  const dTwice = checkRepeat({ product: 'nur', stateFile: capTwice });
  t('two product-cap refusals in a row stop permitting attempts, naming the run count', dTwice.ok === false && /2 time\(s\) in a row/.test(dTwice.line) && /has not moved/.test(dTwice.line), JSON.stringify(dTwice));
  const capOpen = mk('state3/fill-state.json', JSON.stringify({ entries: [{ product: 'nur', code: 'http 429 product_cap_reached', retry_at: new Date(Date.parse(NOW) - 60e3).toISOString(), at: new Date(Date.parse(NOW) - 3 * 36e5).toISOString(), run: '1', ok: false }] }));
  const d16 = checkRepeat({ product: 'nur', stateFile: capOpen });
  t('a cap whose named window has passed permits one attempt', d16.ok === true && /one permitted attempt/.test(d16.line), JSON.stringify(d16));
  const capShut = mk('state4/fill-state.json', JSON.stringify({ entries: [{ product: 'nur', code: 'http 429 product_cap_reached', retry_at: new Date(Date.parse(NOW) + 6 * 36e5).toISOString(), at: new Date(Date.parse(NOW) - 0.4 * 36e5).toISOString(), run: '1', ok: false }] }));
  const d17 = checkRepeat({ product: 'nur', stateFile: capShut });
  t('a cap whose window has not passed still refuses, and says when', d17.ok === false && /retry after /.test(d17.line), JSON.stringify(d17));
  const rl = mk('state5/fill-state.json', JSON.stringify({ entries: [{ product: 'nur', code: 'http 429 rate_limited', retry_at: new Date(Date.parse(NOW) - 60e3).toISOString(), at: new Date(Date.parse(NOW) - 2 * 36e5).toISOString(), run: '1', ok: false }] }));
  t('rate_limited re-permits at its own window too', checkRepeat({ product: 'nur', stateFile: rl }).ok === true, 'held a lane whose window had passed');
  const codeSt = mk('state6/fill-state.json', JSON.stringify({ entries: [{ product: 'nur', code: 'gate', retry_at: new Date(Date.parse(NOW) - 60e3).toISOString(), at: new Date(Date.parse(NOW) - 2 * 36e5).toISOString(), run: '1', ok: false }] }));
  const d18 = checkRepeat({ product: 'nur', stateFile: codeSt });
  t('a code failure keeps refusing even with a stale retry time, because its cause does not clear by itself', d18.ok === false && /fix the cause/.test(d18.line), JSON.stringify(d18));
  const st2 = mk('state2/fill-state.json', JSON.stringify({ entries: [
    { product: 'prism', code: 'gate', at: new Date(Date.parse(NOW) - 3 * 36e5).toISOString(), run: '1', ok: false },
    { product: 'prism', code: '', at: new Date(Date.parse(NOW) - 1 * 36e5).toISOString(), run: '2', ok: true }] }));
  t('a success after a failure releases the lane', checkRepeat({ product: 'prism', stateFile: st2 }).ok === true, 'held a lane that had succeeded');
  const st3 = mk('state3/fill-state.json', JSON.stringify({ entries: [{ product: 'prism', code: 'gate', at: new Date(Date.parse(NOW) - 30 * 36e5).toISOString(), run: '1', ok: false }] }));
  t('a failure outside the window does not hold the lane', checkRepeat({ product: 'prism', stateFile: st3 }).ok === true, 'held a lane past its window');
  t('no state file is could-not-look, and says what it cannot tell', checkRepeat({ product: 'prism', stateFile: '' }).ok === null, 'treated a missing state as clean');

  /* 9. landing: a self fill with no origin cannot push; a site-repo fill with no checkout cannot land */
  const c15 = checkLanding({ selfFill: true, root: tmp, repo: 'aethongroup/aethon-desktop' });
  t('a self fill with no origin remote refuses before spending', c15.ok === false && c15.code === 'landing', JSON.stringify(c15));
  const c16 = checkLanding({ selfFill: false, root: tmp, repoIn: 'aethongroup/nur-web' });
  t('a named repository with no site-repo refuses before spending', c16.ok === false && c16.code === 'landing', JSON.stringify(c16));
  const c16b = checkLanding({ land: 'patch', root: tmp, patchOut: '' });
  t('patch mode with no patch file refuses before spending', c16b.ok === false && c16b.code === 'landing' && c16b.line.includes('no patch file'), JSON.stringify(c16b));
  const c16c = checkLanding({ land: 'patch', root: tmp, patchOut: 'not-here/x.patch' });
  t('patch mode naming a directory that is not there refuses', c16c.ok === false && c16c.code === 'landing', JSON.stringify(c16c));
  const taken = path.join(tmp, 'taken.patch'); fs.writeFileSync(taken, 'x');
  const c16d = checkLanding({ land: 'patch', root: tmp, patchOut: taken });
  t('patch mode refuses a file another run already wrote', c16d.ok === false && c16d.code === 'landing', JSON.stringify(c16d));
  const c16e = checkLanding({ land: 'patch', root: tmp, patchOut: path.join(tmp, 'fresh.patch') });
  t('patch mode with a real destination passes and names it', c16e.ok === true && c16e.line.includes('fresh.patch'), JSON.stringify(c16e));
  const wide = mk('scope/wide.json', JSON.stringify({ id: ['a', 'b'], de: ['c'], _note: 'x' }));
  const s1 = checkScope({ locales: ['id'] }, wide);
  t('a queue wider than the request refuses and counts both', s1.ok === false && s1.code === 'scope', JSON.stringify(s1));
  const narrow = mk('scope/narrow.json', JSON.stringify({ id: ['a', 'b'] }));
  const s2 = checkScope({ locales: ['id'] }, narrow);
  t('a queue that is the scope passes', s2.ok === true && s2.cells === 2, JSON.stringify(s2));
  const s3 = checkScope({ locales: [] }, narrow);
  t('no scope named is could-not-look, not a pass', s3.ok === null, JSON.stringify(s3));
  const sc1 = checkScheduledScope({ scheduled: true, locales: ['ky', 'la'] });
  t('a scheduled run handed a narrowed scope is refused, by name', sc1.ok === false && sc1.line.includes('ky, la'), JSON.stringify(sc1));
  const sc2 = checkScheduledScope({ scheduled: true, locales: [] });
  t('a scheduled run with no --locales asks for the whole queue', sc2.ok === true, JSON.stringify(sc2));
  const sc3 = checkScheduledScope({ scheduled: false, locales: ['ky'] });
  t('a dispatch may name a scope', sc3.ok === true, JSON.stringify(sc3));
  const s5 = checkScope({ locales: ['id'], expectCells: 5 }, narrow);
  t('a queue narrower than the expected count refuses and says how many would be left', s5.ok === false && s5.line.includes('leave 3'), JSON.stringify(s5));
  const s6 = checkScope({ locales: ['id'], expectCells: 2 }, narrow);
  t('a queue that holds the expected count passes', s6.ok === true, JSON.stringify(s6));
  const s4 = checkScope({ locales: ['id', 'fr'] }, narrow);
  t('a scope the list does not hold refuses', s4.ok === false && s4.code === 'scope', JSON.stringify(s4));
  const c16g = checkLanding({ land: 'as-patch', root: tmp, patchOut: path.join(tmp, 'named.patch') });
  t('the flag the parent named, --land as-patch, is the mode the guard reads', c16g.ok === true && c16g.line.includes('named.patch'), JSON.stringify(c16g));
  const c16f = checkLanding({ land: 'somewhere-else', root: tmp });
  t('a landing mode the guard does not know refuses rather than passing', c16f.ok === false && c16f.code === 'landing', JSON.stringify(c16f));

  /* 9b. a vocabulary file that is not there refuses by name instead of throwing, and a check that throws is a
         refusal rather than a pass */
  const c17 = checkRoute({ root: path.join(tmp, 'novocab'), route: 'auto', locales: ['de'] });
  t('a missing m2m100 vocabulary refuses and names the file', c17.ok === false && c17.code === 'route' && c17.line.includes('m2m100-languages.json'), JSON.stringify(c17));
  const c18 = guard('tree', () => { throw new Error('ENOENT: no such file'); });
  t('a check that throws is a refusal naming the check, never a pass', c18.ok === false && c18.code === 'tree-unreadable' && c18.line.includes('ENOENT'), JSON.stringify(c18));

  /* 10. the queue count reads the shape the fill is handed */
  const sl = mk('slots/missing.json', JSON.stringify({ de: ['a', 'b'], fr: ['a'], _note: 'x' }));
  const q = countSlots(sl);
  t('the queue counts cells across locales and skips metadata', q.cells === 3 && q.locales === 2, JSON.stringify(q));

  if (bad) { console.log(`SELF-TEST FAIL: ${bad} case(s) did not hold`); return 1; }
  /* THE PER-CELL RECORD ON THE STATE BRANCH: a preflight that can answer from it must not say it cannot look,
     and the answer must still refuse a cap that was reached today. */
  mk('statecells/ident-web/i18n/keep.json', '{}');
  const stCells = mk('statecells/i18n-fill-state.json', JSON.stringify({
    entries: [],
    cells: { ident: {
      ku: { asked: 12, filled: 0, refused: 12, code: 'product_cap_reached', codes: ['product_cap_reached'], at: NOW },
      de: { asked: 40, filled: 40, refused: 0, code: 'filled', codes: [], at: NOW },
    } },
  }));
  const sxA = checkRecord({ product: 'ident', dir: 'statecells/ident-web/i18n', stateFile: stCells, recordFile: 'statecells/ident-web/i18n/i18n-fill-record.json' });
  t('a product cap recorded on the state branch no longer refuses the run, and the check says the day-turning list is empty', sxA.ok !== false && /none was refused with a code that does not clear until the day turns/.test(sxA.line), JSON.stringify(sxA));
  mk('stateold/ident-web/i18n/keep.json', '{}');
  const stOld = mk('stateold/i18n-fill-state.json', JSON.stringify({ entries: [], cells: { ident: { ku: { codes: ['product_cap_reached'], at: '2020-01-01' } } } }));
  const sxB = checkRecord({ product: 'ident', dir: 'stateold/ident-web/i18n', stateFile: stOld, recordFile: 'stateold/ident-web/i18n/i18n-fill-record.json' });
  t('a product cap from another day is not a refusal either, and nothing claims it is', sxB.ok !== false && /none was refused with a code that does not clear until the day turns/.test(sxB.line), JSON.stringify(sxB));
  /* A BUNDLE IS A PACK THIS FILL CAN READ - the shape ident ships - and a bundle that is not an object of
     locales is read-nothing by name, not a pass. */
  mk('bundle/ui/i18n-all.json', JSON.stringify({ en: { a: 'A', b: 'B' }, de: { a: 'A' }, _meta: { x: 1 } }));
  const bn = checkTree({ dir: path.join(tmp, 'bundle/ui'), kind: 'json' });
  t('a bundle directory is a pack this fill can read, and it says how many locales and cells', bn.ok === true && /2 locale\(s\) and 3 cell\(s\)/.test(bn.line), JSON.stringify(bn));
  mk('bundlebad/ui/i18n-all.json', JSON.stringify(['not', 'an', 'object']));
  const bb = checkTree({ dir: path.join(tmp, 'bundlebad/ui'), kind: 'json' });
  t('a bundle that is not an object of locales is read-nothing, by name', bb.ok === false && bb.code === 'read-nothing' && /not the object of locales/.test(bb.line), JSON.stringify(bb));
  /* A PRODUCT THAT DECLARES ITS OWN GATE. REDLINE carries tools/i18n/gate.py and none of GATES, and it was
     refused for carrying no gate while standing in front of the tool that prints its failures. Three cases: the
     declaration is honoured, a red declared gate still refuses with its own line, and a product with no
     declaration at all is still refused - the original rule exists for a reason and must survive the fix. */
  mk('decl/.github/workflows/i18n-gate.yml', 'jobs:\n  gate:\n    steps:\n      - name: the gate\n        run: python3 tools/i18n/gate.py --verbose\n');
  mk('decl/tools/i18n/gate.py', 'import sys\nsys.exit(0)\n');
  mk('decl/ui/i18n/de.json', JSON.stringify({ a: 'A' }));
  const dg = checkGate({ root: tmp, dir: path.join(tmp, 'decl/ui'), kind: 'json', repoRoot: 'decl' });
  t('a product that declares its own gate is run, not refused for lacking aethon-desktop\'s', dg.ok === true && /tools\/i18n\/gate\.py/.test(dg.line), JSON.stringify(dg));
  mk('reddecl/.github/workflows/i18n-gate.yml', 'jobs:\n  gate:\n    steps:\n      - name: the gate\n        run: python3 tools/i18n/gate.py\n');
  mk('reddecl/tools/i18n/gate.py', 'import sys\nprint("FAILED: 4168 string(s)")\nsys.exit(1)\n');
  mk('reddecl/ui/i18n/de.json', JSON.stringify({ a: 'A' }));
  const rd = checkGate({ root: tmp, dir: path.join(tmp, 'reddecl/ui'), kind: 'json', repoRoot: 'reddecl' });
  t('a declared gate that is red still refuses, and names the gate and its first failure', rd.ok === false && rd.code === 'gate' && /already red/.test(rd.line) && /4168/.test(rd.line), JSON.stringify(rd));
  mk('nogates/ui/i18n/de.json', JSON.stringify({ a: 'A' }));
  const ng = checkGate({ root: tmp, dir: path.join(tmp, 'nogates/ui'), kind: 'json', repoRoot: 'nogates' });
  t('a product with no gate and no declaration is still refused, so the fix did not remove the rule', ng.ok === false && ng.code === 'gate' && /should be here and is not/.test(ng.line), JSON.stringify(ng));
  /* THE TREE LINE COUNTS LOCALES, whatever name the bundle has and whatever kind the fill names. */
  mk('wrapped/ui/i18n-data.js', 'window.I18N_DATA = ' + JSON.stringify({ nl: { a: 'A' }, la: { a: 'B' } }, null, 1) + ';\n');
  const wr = checkTree({ dir: path.join(tmp, 'wrapped/ui'), kind: 'js' });
  t('a wrapped bundle under another name is counted in locales, not as one pack file', wr.ok === true && /2 locale\(s\)/.test(wr.line), JSON.stringify(wr));
  /* A RED GATE IS NOT ALWAYS A STOP, and the safety is the half that matters: every failing cell in the queue
     proceeds; one failing cell outside it refuses and is named; a failure that is not a cell at all refuses too,
     because a fill cannot write a picker row. */
  const slots = (rel, doc) => mk(rel, JSON.stringify(doc));
  mk('qg/.github/workflows/i18n-gate.yml', 'jobs:\n  gate:\n    steps:\n      - run: python3 tools/i18n/gate.py\n');
  mk('qg/tools/i18n/gate.py', 'import sys, json\nprint(json.dumps({"ok": False, "other_failures": 0, "cells": [{"surface": "desktop", "lang": "de", "key": "A", "kind": "identical"}]}))\nsys.exit(1)\n');
  mk('qg/ui/i18n/de.json', JSON.stringify({ a: 'A' }));
  const qs = slots('qg/slots.json', { de: ['A'] });
  const qg = checkGate({ root: tmp, dir: path.join(tmp, 'qg/ui'), kind: 'json', repoRoot: 'qg', sourcesOut: qs });
  t('a red gate whose every failing cell is in the queue proceeds - the fill is the repair', qg.ok === true && /every one of them in the queue/.test(qg.line), JSON.stringify(qg));
  mk('qo/.github/workflows/i18n-gate.yml', 'jobs:\n  gate:\n    steps:\n      - run: python3 tools/i18n/gate.py\n');
  mk('qo/tools/i18n/gate.py', 'import sys, json\nprint(json.dumps({"ok": False, "other_failures": 0, "cells": [{"surface": "desktop", "lang": "de", "key": "A"}, {"surface": "desktop", "lang": "es", "key": "Z"}]}))\nsys.exit(1)\n');
  mk('qo/ui/i18n/de.json', JSON.stringify({ a: 'A' }));
  const qo = checkGate({ root: tmp, dir: path.join(tmp, 'qo/ui'), kind: 'json', repoRoot: 'qo', sourcesOut: slots('qo/slots.json', { de: ['A'] }) });
  t('one failing cell outside the queue refuses, and the cell is named', qo.ok === false && qo.code === 'gate' && /es:Z/.test(qo.line), JSON.stringify(qo));
  mk('qn/.github/workflows/i18n-gate.yml', 'jobs:\n  gate:\n    steps:\n      - run: python3 tools/i18n/gate.py\n');
  mk('qn/tools/i18n/gate.py', 'import sys, json\nprint(json.dumps({"ok": False, "other_failures": 2, "cells": [{"surface": "desktop", "lang": "de", "key": "A"}]}))\nsys.exit(1)\n');
  mk('qn/ui/i18n/de.json', JSON.stringify({ a: 'A' }));
  const qn = checkGate({ root: tmp, dir: path.join(tmp, 'qn/ui'), kind: 'json', repoRoot: 'qn', sourcesOut: slots('qn/slots.json', { de: ['A'] }) });
  t('a failure that is not a cell refuses, because no fill can write a picker row', qn.ok === false && qn.code === 'gate' && /not cells a fill can write/.test(qn.line), JSON.stringify(qn));
  /* ONE FILL WRITES ONE SURFACE. A gate that measures two of them and a queue that holds one must not refuse the
     fill for the other surface's cells, and must not silently pick a surface either. */
  mk('two/.github/workflows/i18n-gate.yml', 'jobs:\n  gate:\n    steps:\n      - run: python3 tools/i18n/gate.py\n');
  mk('two/tools/i18n/gate.py', 'import sys, json\nprint(json.dumps({"ok": False, "other_failures": 0, "cells": [{"surface": "desktop", "lang": "de", "key": "A"}, {"surface": "web", "lang": "fr", "key": "W"}]}))\nsys.exit(1)\n');
  mk('two/ui/i18n/de.json', JSON.stringify({ a: 'A' }));
  const oneSlot = slots('two/one.json', { de: ['A'] });
  const two = checkGate({ root: tmp, dir: path.join(tmp, 'two/ui'), kind: 'json', repoRoot: 'two', sourcesOut: oneSlot });
  t('a single-surface fill is not refused for failing to name its surface: the queue says which one it writes', two.ok === true && /desktop cells this fill will fill/.test(two.line), JSON.stringify(two));
  const bothSlots = slots('two/both.json', { de: ['A'], fr: ['W'] });
  const twoBoth = checkGate({ root: tmp, dir: path.join(tmp, 'two/ui'), kind: 'json', repoRoot: 'two', sourcesOut: bothSlots });
  t('a queue covering two surfaces and no --surface refuses rather than guessing', twoBoth.ok === false && /covers 2 of them/.test(twoBoth.line), JSON.stringify(twoBoth));
  const wrong = checkGate({ root: tmp, dir: path.join(tmp, 'two/ui'), kind: 'json', repoRoot: 'two', sourcesOut: oneSlot, surface: 'web' });
  t('a --surface the fill does not write is refused, because the comparison would be against another surface', wrong.ok === false && /carries none of web/.test(wrong.line), JSON.stringify(wrong));
  /* A CELLS FILE IS THE QUEUE, after it has been checked cell by cell: slots are handed on, translated cells cost
     nothing and are counted, a stale cell refuses the run. */
  mk('cf/ui/i18n-all.json', JSON.stringify({ de: { A: 'A', B: 'B', C: 'uebersetzt' }, fr: { A: 'A' } }));
  const cfSlots = slots('cf/slots.json', { de: ['A', 'B'], fr: ['A'] });
  const cfFile = mk('cf/batch.json', JSON.stringify({ de: ['A', 'B', 'C'] }));
  const cf = checkCellsFile({ dir: path.join(tmp, 'cf/ui'), kind: 'json', cellsFile: cfFile, sourcesOut: cfSlots, cellsOut: path.join(tmp, 'cf/batch.out.json') });
  t('a cells file hands on the slots it names and counts the cells already translated', cf.ok === true && /2 are still slots/.test(cf.line) && /1 are already translated/.test(cf.line), JSON.stringify(cf));
  const cfWritten = JSON.parse(fs.readFileSync(path.join(tmp, 'cf/batch.out.json'), 'utf8'));
  t('the batch it writes carries exactly the slots, not the whole file', JSON.stringify(cfWritten) === JSON.stringify({ de: ['A', 'B'] }), JSON.stringify(cfWritten));
  const cfStale = mk('cf/stale.json', JSON.stringify({ de: ['A', 'ZZZ'] }));
  const cfs = checkCellsFile({ dir: path.join(tmp, 'cf/ui'), kind: 'json', cellsFile: cfStale, sourcesOut: cfSlots, cellsOut: path.join(tmp, 'cf/stale.out.json') });
  t('a cells file naming a cell the tree does not have is refused by name', cfs.ok === false && cfs.code === 'cells' && /ZZZ/.test(cfs.line), JSON.stringify(cfs));
  console.log(`self-test passed: ${ran} cases - a missing tree, a tree with no packs, packs counted against what is there, m2m refusing a set it cannot carry, auto splitting, a stale tree of this fill refused and a stale tree elsewhere left alone, an unmeasured invariant, a red gate refused and a green one named and a missing one never a pass, a product cap no longer treated as a day-long wall while an account allocation still is, a fill read as a fill, a repeat refused and released by a reason and by a success and by the window, a self fill with nowhere to push, a named repository with no checkout, a missing vocabulary refused by name, a check that throws refused as a refusal and not a pass, the queue count, a locale claimed by two pack files refused with both named, and a scheduled run refusing a narrowed scope while a dispatch may name one, and a scope read off the tree rather than a literal in this file`);
  return 0;
}

if (IS_PROGRAM && process.argv.includes('--self-test')) process.exit(selfTest());
if (IS_PROGRAM) main();
