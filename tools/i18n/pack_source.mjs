#!/usr/bin/env node
/* One source for the i18n packs: i18n/<code>.json.
 *
 * The packs shipped as two hand-maintained copies of the same strings. The page loads
 * i18n/<code>.js as a script tag and keeps i18n/<code>.json as the fetch fallback, so a fix written
 * into one of them only ever reached half the readers: the gate read the .json, the phone painted the
 * .js, and a Burmese user kept reading English while every check said the pack was translated. The
 * two copies drifted in ten keys across five packs before anyone noticed, and nothing in the tree
 * could have noticed.
 *
 * So the .js is generated from the .json at build time and is never tracked. The .json is the only
 * file a person edits.
 *
 * Usage:
 *   node tools/i18n/pack_source.mjs emit  --dir <app dir>                  write i18n/<code>.js from every .json
 *   node tools/i18n/pack_source.mjs check --dir <app dir>                  fail if a .js is missing, stale or orphaned
 *   node tools/i18n/pack_source.mjs tracked [--tree prism/desk-src/app]    fail if a pack .js is tracked by git
 *
 * <app dir> is the directory that holds index.html and i18n/ - the tree itself when a build stamps in
 * place, or the stamped output directory.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const HEADER = 'window.__I18NPACK=';

export function packJs(jsonText) {
  return HEADER + jsonText.trim() + ';';
}

/* A language code, and nothing else. This is the first half of the allowlist: a file in i18n/ whose name
 * is not a code is not a pack, whatever is inside it. The second half is the product's own declaration,
 * read below. */
const CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

/* The codes a product declares it offers, or null when it declares none.
 *
 * The rule this replaces was "every .json in i18n/ is a pack", and it wrote a window.__I18NPACK=<report>;
 * sibling for each of LUCID's four report files (origin, brand-debt, complete, unreferenced) into every
 * staged web, desktop and android tree. LUCID's payload carried 257 web files while the site served 253,
 * and nothing noticed because the packer printed the count it walked rather than the count it wrote.
 *
 * An allowlist, not a denylist of those four names: a denylist names today's defect and waves the next
 * report file straight through, and there will be a next one, because the reason those four exist is that
 * reports keep being generated into i18n/. So a pack is a file named like a code that the product also
 * declares. Three product models exist and all three are read here:
 *   - i18n/index.json with a `languages` array (PRISM, CORTEX)
 *   - window.<NAME>LANGS = [['code','Name'], ...] in the app's i18n.js (LUCID, EON)
 *   - no declaration at all, packs named by code (FORGE): every code-named .json is a pack
 */
function declaredCodes(appDir) {
  const idx = path.join(appDir, 'i18n', 'index.json');
  if (fs.existsSync(idx)) {
    try {
      const j = JSON.parse(fs.readFileSync(idx, 'utf8'));
      const langs = Array.isArray(j.languages) ? j.languages : null;
      if (langs) {
        const codes = langs.map((l) => (Array.isArray(l) ? l[0] : l)).filter((c) => typeof c === 'string' && CODE.test(c));
        if (!codes.length) throw new Error('its languages array names no code');
        return new Set(codes);
      }
    } catch (e) {
      // A declaration that cannot be read is not "no declaration": the packs would silently stop being
      // generated, which is the failure this module exists to prevent. So it fails, loudly, by name.
      throw new Error(`${idx} declares languages and could not be read (${e.message})`);
    }
  }
  const js = path.join(appDir, 'i18n.js');
  if (fs.existsSync(js)) {
    const src = fs.readFileSync(js, 'utf8');
    const m = src.match(/window\.[A-Z_]*LANGS\s*=\s*\[([\s\S]*?)\];/);
    if (m) {
      const codes = [...m[1].matchAll(/\[\s*['"]([a-zA-Z]{2,3}(?:-[A-Za-z]{2,4})?)['"]/g)].map((x) => x[1]);
      if (!codes.length) throw new Error(`${js} declares a language list that names no code`);
      return new Set(codes);
    }
  }
  return null;
}

function packsIn(appDir) {
  const dir = path.join(appDir, 'i18n');
  if (!fs.existsSync(dir)) return null;
  const names = fs.readdirSync(dir);
  const declared = declaredCodes(appDir);
  const all = names.filter((n) => n.endsWith('.json')).sort();
  const isPack = (n) => {
    const code = n.replace(/\.json$/, '');
    return CODE.test(code) && (!declared || declared.has(code));
  };
  return {
    dir,
    json: all.filter(isPack),
    js: names.filter((n) => n.endsWith('.js')).sort(),
    skipped: all.filter((n) => !isPack(n)),
    declared,
  };
}

/* The first key whose value differs between two packs, so a failure names the string and not just the file. */
function firstDifferingKey(jsonText, jsText) {
  let a, b;
  try { a = JSON.parse(jsonText); } catch (e) { return `the .json does not parse: ${e.message}`; }
  const body = jsText.startsWith(HEADER) ? jsText.slice(HEADER.length).replace(/;\s*$/, '') : jsText;
  try { b = JSON.parse(body); } catch (e) { return `the .js does not parse: ${e.message}`; }
  for (const k of Object.keys(a)) if (a[k] !== b[k]) return `"${k}"`;
  for (const k of Object.keys(b)) if (!(k in a)) return `"${k}" (in the .js only)`;
  return 'the same keys and values, differing only in formatting';
}

export function emitPacks(appDir, log = console.log) {
  const p = packsIn(appDir);
  if (!p) throw new Error(`no i18n/ directory in ${appDir}`);
  /* The skip is a stated fact, never a silent one: each name is printed with the reason it is not a pack. */
  if (p.skipped.length) {
    log(`${p.dir}: ${p.skipped.length} .json not a pack, not generated: ` + p.skipped.map((n) => {
      const code = n.replace(/\.json$/, '');
      return CODE.test(code) ? `${n} (not in the product's declared languages)` : `${n} (not a language code)`;
    }).join(', '));
  }
  let written = 0;
  for (const j of p.json) {
    const text = fs.readFileSync(path.join(p.dir, j), 'utf8');
    const js = j.replace(/\.json$/, '.js');
    const want = packJs(text);
    const target = path.join(p.dir, js);
    if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') === want) continue;
    fs.writeFileSync(target, want);
    written += 1;
  }
  log(`generated ${written} pack .js from ${p.json.length} pack .json in ${p.dir} (${p.js.length} .js already there)`);
  /* The names, not only a count: the caller asserts the staged tree against exactly these. */
  return { json: p.json.length, written, packs: p.json.map((j) => j.replace(/\.json$/, '.js')).sort(), skipped: p.skipped };
}

export function checkPacks(appDir, log = console.log) {
  const p = packsIn(appDir);
  if (!p) { console.error(`FAIL [packs]: no i18n/ directory in ${appDir}`); return 1; }
  if (!p.json.length) {
    /* Two different situations, said differently. A product whose packs are hand-maintained .js (LUCID,
     * EON) has nothing to generate and is not failing; a product that lost its .json source is. */
    if (p.js.length) {
      log(`packs: ${p.dir} ships its packs as ${p.js.length} .js with no .json source` +
        (p.declared ? ` and declares ${p.declared.size} language(s)` : '') + ', so there is nothing to generate');
      return 0;
    }
    console.error(`FAIL [packs]: ${p.dir} carries no .json pack and no .js pack, so this product has no packs at all`);
    return 1;
  }
  const fails = [];
  const byJs = new Set(p.json.map((j) => j.replace(/\.json$/, '.js')));
  for (const j of p.json) {
    const js = j.replace(/\.json$/, '.js');
    const target = path.join(p.dir, js);
    if (!fs.existsSync(target)) { fails.push(`${js} is missing: ${j} has no generated .js, so a device that loads the script tag gets nothing`); continue; }
    const want = packJs(fs.readFileSync(path.join(p.dir, j), 'utf8'));
    const have = fs.readFileSync(target, 'utf8');
    if (have !== want) fails.push(`${js} is stale against ${j} at key ${firstDifferingKey(fs.readFileSync(path.join(p.dir, j), 'utf8'), have)}`);
  }
  for (const js of p.js) if (!byJs.has(js)) fails.push(`${js} has no ${js.replace(/\.js$/, '.json')}: a generated file with no source is a hand-written copy`);
  if (fails.length) {
    for (const f of fails.slice(0, 20)) console.error(`FAIL [packs]: ${f}`);
    if (fails.length > 20) console.error(`FAIL [packs]: ... and ${fails.length - 20} more`);
    console.error(`FAIL [packs]: ${fails.length} problem(s) across ${p.json.length} packs in ${p.dir}`);
    return 1;
  }
  log(`packs ok: ${p.json.length} .json, ${p.json.length} generated .js, every one matches its source in ${p.dir}`);
  return 0;
}

export function trackedPacks(tree = 'prism/desk-src/app', root = '.', log = console.log) {
  let out = '';
  try {
    out = execFileSync('git', ['-C', root, 'ls-files', '--', `${tree}/i18n/*.js`], { encoding: 'utf8' });
  } catch (e) {
    console.error(`FAIL [packs]: git could not list tracked files (${e.message}), so a hand-written .js cannot be ruled out`);
    return 1;
  }
  const files = out.split('\n').map((s) => s.trim()).filter(Boolean);
  if (files.length) {
    for (const f of files.slice(0, 10)) console.error(`FAIL [packs]: ${f} is tracked: a pack .js is generated at build time and must not be in the tree`);
    if (files.length > 10) console.error(`FAIL [packs]: ... and ${files.length - 10} more`);
    console.error(`FAIL [packs]: ${files.length} tracked pack .js under ${tree}/i18n - delete them, the .json is the source`);
    return 1;
  }
  log(`no tracked pack .js under ${tree}/i18n: the .js is generated at build time`);
  return 0;
}

/* CLI */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const argv = process.argv.slice(2);
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const cmd = argv[0];
  if (cmd === 'emit') process.exit(emitPacks(opt('--dir', '.')) ? 0 : 0);
  if (cmd === 'check') process.exit(checkPacks(opt('--dir', '.')));
  if (cmd === 'tracked') process.exit(trackedPacks(opt('--tree', 'prism/desk-src/app'), opt('--root', '.')));
  console.error('usage: pack_source.mjs emit|check --dir <app dir>   |   tracked [--tree <path>] [--root <repo>]');
  process.exit(2);
}
