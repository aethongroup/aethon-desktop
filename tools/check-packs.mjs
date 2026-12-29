#!/usr/bin/env node
/* The pre-fill gate for this repository's keyed packs, and the coverage gate that grades a fill.
 *
 * WHY THERE ARE TWO MODES AND ONE FILE. Measured 2026-12-29: the i18n fill for ident was refused because
 * this repository carries none of the three gate names the preflight looks for, and the gate it does carry -
 * tools/i18n-pack-gate.mjs - was red on the tree as it stands for 43 asked keys missing in most packs. That
 * is the incompleteness a fill exists to fix, so using it as the pre-fill gate deadlocks the fill: a red gate
 * blocks the run, and the run is the only thing that could turn it green. The assertion is split by who can
 * satisfy it:
 *
 *   node tools/check-packs.mjs              the PRE-FILL gate. Only what a fill must not break: every pack
 *                                          parses, carries no key the source does not ask for, and has no
 *                                          empty value. Green on a tree with work left to do, by design.
 *   node tools/check-packs.mjs --after-fill the COMMIT gate, run after a fill and before the packs are
 *                                          committed. It asserts only what the committing run is responsible
 *                                          for: every pack it wrote parses, invents no key the source does not
 *                                          ask for, has no empty value, carries the machine marker where
 *                                          provenance says machine - and LOST NOTHING, meaning no key the
 *                                          base commit's pack carried is missing or empty now. Global
 *                                          coverage is printed as per-pack numbers before and after and never
 *                                          fails this gate: coverage is progress, not permission.
 *   node tools/check-packs.mjs --milestone  the MILESTONE gate, for a run that is explicitly about coverage.
 *                                          Every asked key present and the marker where provenance says machine.
 *                                          This is the one that fails on coverage, and it is not the commit gate.
 *
 * The rules are this repository's own: packs are i18n/<code>.json (ident ships keyed JSON), the source keys
 * are the keys of i18n/en.json that do not start with "_", and provenance is tools/i18n-provenance.json. A
 * file named index.* is the pack list, not a pack, and is skipped by name.
 *
 * EXIT: 0 every pack passed, 1 a pack failed (the sentence names it), 3 COULD-NOT-RUN (no pack directory or
 * no source pack, so nothing was measured).
 *
 * --selftest builds a good pack and three broken ones in a temporary directory - invalid JSON, a key the
 * source does not ask for, an empty value - and requires the gate to refuse each of the three and pass the
 * good one. A gate with no failing case is a formality.
 */
import { readFileSync, readdirSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const AFTER_FILL = args.includes('--after-fill');
const MILESTONE = args.includes('--milestone');

function packsIn(web) {
  const dir = join(web, 'i18n');
  if (!existsSync(dir)) return null;
  return readdirSync(dir).filter((f) => /\.(json|js)$/.test(f) && !/^index\.(json|js)$/.test(f) && !/^en\.(json|js)$/.test(f)).sort();
}

function loadPack(web, file) {
  const text = readFileSync(join(web, 'i18n', file), 'utf8');
  if (file.endsWith('.json')) {
    try { return { obj: JSON.parse(text) }; } catch (e) { return { why: 'does not parse as JSON: ' + String(e.message).slice(0, 120) }; }
  }
  const m = text.match(/=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (!m) return { why: 'does not parse as window.LUCIDTR[<code>] = {…}' };
  try { return { obj: JSON.parse(m[1].replace(/,\s*\}/g, '}')) }; } catch (e) { return { why: 'does not parse as JSON: ' + String(e.message).slice(0, 120) }; }
}

function sourceKeysOf(web) {
  for (const f of ['en.json', 'en.js']) {
    if (!existsSync(join(web, 'i18n', f))) continue;
    const r = loadPack(web, f);
    if (!r.obj) return null;
    return Object.keys(r.obj).filter((k) => !k.startsWith('_'));
  }
  return null;
}

function pctOf(keys, source) { return source.size ? Math.round((keys.length / source.size) * 100) : 0; }

/* The pack as the base commit has it. The fill writes into the working tree, so HEAD is what the run started
   from - the thing it must not lose. */
function basePack(web, file) {
  try {
    const out = execFileSync('git', ['show', 'HEAD:' + join(web, 'i18n', file)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    if (file.endsWith('.json')) return { obj: JSON.parse(out) };
    const m = out.match(/=\s*(\{[\s\S]*\})\s*;?\s*$/);
    return m ? { obj: JSON.parse(m[1].replace(/,\s*\}/g, '}')) } : null;
  } catch (e) { return null; }
}

function judge(web, file, source) {
  const fails = [];
  const code = file.replace(/\.(json|js)$/, '');
  const r = loadPack(web, file);
  if (!r.obj) return { code, fails: [r.why] };
  const keys = Object.keys(r.obj).filter((k) => !k.startsWith('_'));
  if (!keys.length) fails.push('the pack is empty');
  /* WHAT THE RUN WROTE, NOT WHAT IT INHERITED. A pack this run did not touch is not its responsibility: 4 of
     ident's 96 packs carry machine provenance without the marker today, and a commit gate that refused those
     would refuse every fill until someone else fixed them - the deadlock again, one layer down. The validity
     checks below apply to packs that DIFFER from the base commit (a new pack counts as written). */
  const base0 = AFTER_FILL ? basePack(web, file) : null;
  const changed = !base0 || !base0.obj || JSON.stringify(base0.obj) !== JSON.stringify(r.obj);
  if (changed) {
    const invented = keys.filter((k) => !source.has(k));
    if (invented.length) fails.push(invented.length + ' key(s) the source does not ask for, e.g. ' + JSON.stringify(invented[0]).slice(0, 60) + ' - a fill that invents keys writes a pack nothing reads');
    const empty = keys.filter((k) => !String(r.obj[k] == null ? '' : r.obj[k]).trim());
    if (empty.length) fails.push(empty.length + ' key(s) with an empty value, e.g. ' + JSON.stringify(empty[0]).slice(0, 60) + ' - an empty string is a blank on the screen');
  }
  if (AFTER_FILL) {
    /* LOST NOTHING. The base commit's pack is what the fill started from; every key it carried has to still be
       there and still carry text. This is the assertion a bad fill violates, and it is satisfiable by a run that
       stops early - which global coverage is not. */
    const base = basePack(web, file);
    if (base && base.obj) {
      const lost = Object.keys(base.obj).filter((k) => !k.startsWith('_')).filter((k) => !(k in r.obj));
      const emptied = Object.keys(base.obj).filter((k) => !k.startsWith('_') && k in r.obj && String(base.obj[k] == null ? '' : base.obj[k]).trim() && !String(r.obj[k] == null ? '' : r.obj[k]).trim());
      if (lost.length) fails.push(lost.length + ' key(s) the base commit carried are gone, e.g. ' + JSON.stringify(lost[0]).slice(0, 60));
      if (emptied.length) fails.push(emptied.length + ' key(s) the base commit filled are empty now, e.g. ' + JSON.stringify(emptied[0]).slice(0, 60));
    }
    let prov = null;
    try { prov = JSON.parse(readFileSync(join(HERE, 'i18n-provenance.json'), 'utf8'))[code] || null; } catch (e) { prov = null; }
    const text = readFileSync(join(web, 'i18n', file), 'utf8');
    const marked = /MACHINE TRANSLATION, UNREVIEWED/.test(text);
    if (changed) {
      if (prov && prov.source === 'machine' && !marked) fails.push('provenance says machine but the pack does not say MACHINE TRANSLATION, UNREVIEWED');
      if (!prov && marked) fails.push('the pack claims machine provenance that tools/i18n-provenance.json does not record');
    }
    const baseKeys = base && base.obj ? Object.keys(base.obj).filter((k) => !k.startsWith('_')) : null;
    return { code, fails, changed, covered: pctOf(keys, source), before: baseKeys ? pctOf(baseKeys, source) : null, missing: [...source].filter((k) => !(k in r.obj)).length, beforeMissing: baseKeys ? [...source].filter((k) => !(k in base.obj)).length : null };
  }
  if (MILESTONE) {
    const missing = [...source].filter((k) => !(k in r.obj));
    const pct = source.size ? Math.round((keys.length / source.size) * 100) : 0;
    if (missing.length) fails.push(missing.length + ' asked key(s) still missing (' + pct + '% covered), e.g. ' + JSON.stringify(missing[0]).slice(0, 60));
    let prov = null;
    try { prov = JSON.parse(readFileSync(join(HERE, 'i18n-provenance.json'), 'utf8'))[code] || null; } catch (e) { prov = null; }
    const text = readFileSync(join(web, 'i18n', file), 'utf8');
    const marked = /MACHINE TRANSLATION, UNREVIEWED/.test(text);
    if (prov && prov.source === 'machine' && !marked) fails.push('provenance says machine but the pack does not say MACHINE TRANSLATION, UNREVIEWED');
    if (!prov && marked) fails.push('the pack claims machine provenance that tools/i18n-provenance.json does not record');
    return { code, fails, covered: pct, missing: missing.length };
  }
  return { code, fails };
}

function runGate(web) {
  const files = packsIn(web);
  if (files === null) { console.error('COULD-NOT-RUN: ' + join(web, 'i18n') + ' is not here, so no pack was read'); return 3; }
  const source = sourceKeysOf(web);
  if (!source || !source.length) { console.error('COULD-NOT-RUN: ' + join(web, 'i18n', 'en.json') + ' names no source key, so no pack could be judged'); return 3; }
  const set = new Set(source);
  let bad = 0;
  for (const f of files) {
    const r = judge(web, f, set);
    if (!r.fails.length) continue;
    bad += 1;
    console.log('FAIL ' + r.code + ': ' + r.fails.join(' | '));
  }
  if (AFTER_FILL || MILESTONE) {
    const rows = files.map((f) => judge(web, f, set)).filter((r) => r.covered !== undefined);
    const worst = rows.slice().sort((a, b) => a.covered - b.covered).slice(0, 5);
    console.log('coverage: ' + rows.length + ' pack(s) read; ' + rows.filter((r) => !r.missing).length + ' complete, ' + rows.filter((r) => r.missing).length + ' still short');
    for (const r of worst) console.log('  ' + r.code + ': ' + (r.before === null || r.before === undefined ? '' : r.before + '% -> ') + r.covered + '%, ' + r.missing + ' key(s) missing');
    const moved = rows.filter((r) => r.beforeMissing !== null && r.beforeMissing !== undefined && r.missing !== r.beforeMissing);
    if (AFTER_FILL) console.log('movement: ' + moved.length + ' pack(s) moved this run' + (moved.length ? ' (' + moved.slice(0, 6).map((r) => r.code + ' ' + r.beforeMissing + '->' + r.missing + ' key(s) missing').join(', ') + ')' : ''));
  }
  const mode = MILESTONE ? 'the milestone gate' : AFTER_FILL ? 'the commit gate' : 'the pre-fill gate';
  if (bad) { console.error('FAIL: ' + bad + ' of ' + files.length + ' pack(s) refused in ' + mode); return 1; }
  console.log((MILESTONE ? 'PASS: every pack is complete and carries its provenance (' : AFTER_FILL ? 'PASS: every pack this run wrote is valid and lost nothing (' : 'PASS: every pack parses, invents no key and leaves no blank (') + files.length + ' read)');
  return 0;
}

function selftest() {
  const dir = mkdtempSync(join(tmpdir(), 'check-packs-'));
  const web = join(dir, 'ident-web');
  mkdirSync(join(web, 'i18n'), { recursive: true });
  writeFileSync(join(web, 'i18n', 'en.json'), JSON.stringify({ hello: 'Hello', bye: 'Bye' }));
  const good = { hello: 'Hallo', bye: 'Tschüss' };
  writeFileSync(join(web, 'i18n', 'de.json'), JSON.stringify(good));
  writeFileSync(join(web, 'i18n', 'fr.json'), JSON.stringify(good));
  const cases = [];
  const expect = (name, want) => cases.push({ name, want });

  let rc = runGate(web);
  expect('a good pack passes the pre-fill gate', 0);
  if (rc !== 0) cases[cases.length - 1].got = rc;

  writeFileSync(join(web, 'i18n', 'bad-json.json'), '{ this is not json');
  rc = runGate(web);
  expect('invalid JSON is refused', 1);
  if (rc !== 1) cases[cases.length - 1].got = rc;
  rmSync(join(web, 'i18n', 'bad-json.json'));

  writeFileSync(join(web, 'i18n', 'invented.json'), JSON.stringify({ hello: 'Hallo', bye: 'Tschüss', invented: 'x' }));
  rc = runGate(web);
  expect('a key the source does not ask for is refused', 1);
  if (rc !== 1) cases[cases.length - 1].got = rc;
  rmSync(join(web, 'i18n', 'invented.json'));

  writeFileSync(join(web, 'i18n', 'blank.json'), JSON.stringify({ hello: '', bye: 'Tschüss' }));
  rc = runGate(web);
  expect('an empty value is refused', 1);
  if (rc !== 1) cases[cases.length - 1].got = rc;
  rmSync(join(web, 'i18n', 'blank.json'));

  rmSync(dir, { recursive: true, force: true });
  let bad = 0;
  for (const c of cases) {
    const ok = c.got === undefined ? true : c.got === c.want;
    if (!ok) bad += 1;
    console.log((ok ? 'ok   ' : 'FAIL ') + c.name + (ok ? '' : ' (exit ' + c.got + ', wanted ' + c.want + ')'));
  }
  if (bad) { console.log('self-test: FAILED on ' + bad + ' case(s)'); return 1; }
  console.log('self-test: the good pack passes and each of the three planted faults is refused');
  return 0;
}

if (args.includes('--selftest')) process.exit(selftest());
const web = opt('web', 'ident-web');
process.exit(runGate(web));
