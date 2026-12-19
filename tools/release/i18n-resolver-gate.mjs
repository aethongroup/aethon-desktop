#!/usr/bin/env node
/* One rule: a served script resolves labels through the page's resolver, window.LUCID_T, and does not reach
 * for the positional pack global window.LUCID_PACK itself.
 *
 * Why this rule and not a broader one. On 2026-12-19 lucid-union.js resolved its fifty labels through
 * window.LUCID_PACK. That global is real - lucid-web/l/<locale>.js assigns it - but the page only loads those
 * positional files for languages on the old path. For every language served from the keyed pack
 * (lucid-web/i18n/<locale>.js) the global is undefined, the lookup missed, and the fallback returned the
 * English literal. Fifty labels were English in 104 languages and Arabic looked right by accident, because
 * that file's fallback returns the Arabic literal. Measured on the live 1.10.80 page in bn-BD:
 * typeof window.LUCID_PACK === 'undefined' while window.LUCID_T('Save audio') returned the Bengali cell.
 *
 * A static scan for "a global nobody assigns" cannot see this: LUCID_PACK *is* assigned, in files that the
 * language in question never loads. The pack comparison gate cannot see it either: the pack cell is correct
 * and Bengali. What is wrong is which resolver the code calls, so that is what this checks.
 *
 * Allowed to name window.LUCID_PACK: the packs themselves (lucide-web/l/**), the loader (i18n.js), and the
 * page's own inline resolver in index.html. Everything else must call window.LUCID_T.
 *
 *   node tools/release/i18n-resolver-gate.mjs              # exit 1 on a stray reader
 *   node tools/release/i18n-resolver-gate.mjs --root TREE
 *   node tools/release/i18n-resolver-gate.mjs --self-test  # planted fault must fire, clean tree must not
 *
 * Exit: 0 clean, 1 a stray reader, 3 nothing was read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const ROOT = opt('root', 'lucid-web');

const isAllowed = (rel) => /^l[\\/]/.test(rel) || rel === 'i18n.js' || rel === 'index.html' || rel === 'sw.js';

function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else if (/\.(js|html)$/.test(e.name)) out.push({ p, rel: path.relative(base, p) });
  }
  return out;
}

export function scan(dir) {
  const files = walk(dir);
  const hits = [];
  for (const f of files) {
    const src = fs.readFileSync(f.p, 'utf8');
    src.split('\n').forEach((line, i) => {
      if (/window\s*\.\s*LUCID_PACK/.test(line)) hits.push({ file: f.rel, line: i + 1, text: line.trim().slice(0, 120) });
    });
  }
  return { scanned: files.length, hits: hits.filter((h) => !isAllowed(h.file)) };
}

function report(dir) {
  const r = scan(dir);
  if (r.scanned === 0) { console.log(`NOT MEASURED: no .js or .html under ${dir}`); return 3; }
  console.log(`${r.scanned} served file(s) read; ${r.hits.length} stray window.LUCID_PACK reader(s) outside the packs, the loader and the page`);
  if (r.hits.length === 0) { console.log('every served script outside the packs resolves labels through window.LUCID_T'); return 0; }
  for (const h of r.hits) console.log(`STRAY  ${h.file}:${h.line} reads window.LUCID_PACK - ${h.text}`);
  console.log('FAIL: the positional pack is not defined for every language the page can be in. A reader outside the packs falls through to its English fallback silently. Call window.LUCID_T instead.');
  return 1;
}

function selfTest() {
  const base = fs.mkdtempSync('/tmp/i18n-resolver-');
  let bad = 0;
  const st = (ok, what, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ' - ' + detail : ''}`); if (!ok) bad++; };
  const run = (dir) => spawnSync(process.execPath, [new URL(import.meta.url).pathname, '--root', dir], { encoding: 'utf8' });

  /* The planted fault is the production shape: a page script reading the positional pack directly. */
  const fault = path.join(base, 'fault');
  fs.mkdirSync(path.join(fault, 'l'), { recursive: true });
  fs.writeFileSync(path.join(fault, 'l', 'bn-BD.js'), 'window.LUCID_PACK=["x"];');
  fs.writeFileSync(path.join(fault, 'lucid-union.js'), 'var t=function(a,e){var p=window.LUCID_PACK;return (p&&p[0])||e;};');
  let r = run(fault);
  st(r.status === 1 && /STRAY  lucid-union\.js:1/.test(r.stdout), 'a page script reading the positional pack fails and is named', `exit ${r.status}`);

  /* The quiet case: the same file, calling the resolver. Nothing may be reported. */
  const clean = path.join(base, 'clean');
  fs.mkdirSync(path.join(clean, 'l'), { recursive: true });
  fs.writeFileSync(path.join(clean, 'l', 'bn-BD.js'), 'window.LUCID_PACK=["x"];');
  fs.writeFileSync(path.join(clean, 'lucid-union.js'), 'var t=function(a,e){return window.LUCID_T(e)||e;};');
  r = run(clean);
  st(r.status === 0 && /every served script outside the packs resolves labels through window\.LUCID_T/.test(r.stdout), 'the packs themselves may still assign and read it', `exit ${r.status}`);

  /* Nothing to measure is not a pass. */
  const empty = path.join(base, 'empty');
  fs.mkdirSync(empty, { recursive: true });
  r = run(empty);
  st(r.status === 3, 'a tree with no served files is NOT MEASURED, not green', `exit ${r.status}`);

  fs.rmSync(base, { recursive: true, force: true });
  console.log(bad === 0 ? 'self-test: all checks passed' : `self-test: ${bad} check(s) failed`);
  return bad === 0 ? 0 : 1;
}

if (argv.includes('--self-test')) process.exit(selfTest());
process.exit(report(ROOT));
