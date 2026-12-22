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

/* THE NAMESPACE THE APP ACTUALLY READS, read out of the app rather than assumed.
 *
 * One constant was wrong for one product and it cost the language nobody can afford to lose: LUCID's
 * loader reads window.LUCIDTR (app.js: `const packOf = (code) => (window.LUCIDTR && window.LUCIDTR[code])`),
 * while this emitter wrote every pack as window.__I18NPACK=. The site serves hand-written .js and was fine;
 * the payload regenerates ar.js from ar.json, so the APK shipped 333 Egyptian Arabic strings wrapped in a
 * namespace nothing reads and the whole interface fell back to English. Measured on lucid-android-v1.10.121
 * (apk sha256 0ff8fd4f4bd4b381969627b91077390c9d9d0a7e97e02ec69ec8e86bf16f0a12): 104 of 105 packs identical
 * to the web's, ar.js the only one different, and it differed in format, not in content.
 *
 * So the header comes from the app's own code. A tree whose loader reads window.X[code] gets window.X;
 * a tree with no such reader keeps the wire format it had. */
export function loaderNamespace(appDir) {
  const counts = new Map();
  /* Every script the page loads is a candidate loader, not three fixed names.
   *
   * Measured 2026-12-22: EON's loader is eon.js, which reads window.EONTR in the guard that decides
   * whether a pack is already on the page (`if(c==='en'||(window.EONTR&&window.EONTR[c]))`). Scanning
   * app.js, i18n.js and main.js found nothing, so check-ns reported "no loader that reads a window
   * namespace ... (not measured)" for both of EON's trees - a gate that can only see one loading style
   * exempts every product that uses another, and it does it by printing a word that reads like a pass.
   * The page names its own entry points, so the page is asked. */
  const candidates = new Set(['app.js', 'i18n.js', 'main.js']);
  try {
    const html = fs.readFileSync(path.join(appDir, 'index.html'), 'utf8');
    for (const m of html.matchAll(/<script[^>]+src=["']([^"'?#]+)/g)) {
      const src = m[1];
      if (/^[a-z]+:/i.test(src) || src.startsWith('//')) continue;   // another origin is not this app
      if (src.startsWith('i18n/')) continue;                          // a pack is not a loader
      candidates.add(src.replace(/^\.\//, ''));
    }
  } catch { /* no page: the fixed names are all there is to try */ }
  for (const f of candidates) {
    let text;
    try { text = fs.readFileSync(path.join(appDir, f), 'utf8'); } catch { continue; }
    const re = /window\.([A-Z][A-Z0-9_]{2,})\s*(?:&&|\[|\))/g;
    let m;
    while ((m = re.exec(text))) {
      const name = m[1];
      if (name === '__I18NPACK') continue;
      counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  let best = null; let n = 0;
  for (const [name, c] of counts) if (c > n) { best = name; n = c; }
  return best;
}

export function packJs(jsonText, ns = null, code = null) {
  if (ns && code) {
    /* The shape the loader indexes: one object per language, merged rather than replaced, so a pack loaded
     * on its own cannot drop the languages already on the page. */
    return 'window.' + ns + '=window.' + ns + '||{};\nwindow.' + ns + '[' + JSON.stringify(code) + ']=' + jsonText.trim() + ';';
  }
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
  const ns = loaderNamespace(appDir);
  if (ns) log(`${p.dir}: packs are emitted into window.${ns}, which is what this app reads`);
  for (const j of p.json) {
    const text = fs.readFileSync(path.join(p.dir, j), 'utf8');
    const js = j.replace(/\.json$/, '.js');
    const want = packJs(text, ns, j.replace(/\.json$/, ''));
    const target = path.join(p.dir, js);
    if (fs.existsSync(target)) {
      const have = fs.readFileSync(target, 'utf8');
      if (have === want) continue;
      /* A HAND-WRITTEN PACK IS NOT A STALE GENERATED ONE. LUCID's ar.js is written by a person, carries a
       * header saying so, and holds 335 keys where its .json holds 333 - so regenerating it from the .json
       * both drops the header and loses two strings. This emitter's job is to produce the .js from the
       * .json; where a person already wrote the .js, the .json is not the source and this must not overwrite
       * it. Anything that is not already in one of the generated shapes is left alone and judged by
       * check-ns instead, which asks whether the loader can read it. */
      const generatedShape = /^\s*(?:window\.__I18NPACK=|window\.[A-Z][A-Z0-9_]*\s*=\s*window\.[A-Z][A-Z0-9_]*\s*\|\|)/.test(have);
      if (!generatedShape) {
        log(`${js}: hand-written, kept as it is (its ${j} is not its source)`);
        continue;
      }
    }
    fs.writeFileSync(target, want);
    written += 1;
  }
  log(`generated ${written} pack .js from ${p.json.length} pack .json in ${p.dir} (${p.js.length} .js already there)`);
  /* The names, not only a count: the caller asserts the staged tree against exactly these. */
  return { json: p.json.length, written, packs: p.json.map((j) => j.replace(/\.json$/, '.js')).sort(), skipped: p.skipped };
}

export function checkPacks(appDir, log = console.log) {
  const ns = loaderNamespace(appDir);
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
    const want = packJs(fs.readFileSync(path.join(p.dir, j), 'utf8'), ns, j.replace(/\.json$/, ''));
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

/* EVERY PACK THAT IS IN THE PACKAGE MUST DEFINE THE NAMESPACE ITS LOADER READS.
 *
 * This exists because a pack can be complete and dead at the same time. LUCID 1.10.121's APK carried
 * i18n/ar.js with 333 of its own Egyptian Arabic strings, and every completeness count said 104 of 104,
 * because the count read the file's keys and never asked whether the app could load it. The loader reads
 * window.LUCIDTR; the file defined window.__I18NPACK; Arabic fell back to English on every Android phone.
 *
 * A count of keys in a file is not a measurement of a language a person can read. This is. */
export function checkLoaderNamespace(appDir, log = console.log) {
  const ns = loaderNamespace(appDir);
  const dir = path.join(appDir, 'i18n');
  if (!fs.existsSync(dir)) { console.error(`FAIL [pack-ns]: no i18n/ directory in ${appDir}, so no pack was checked`); return 1; }
  if (!ns) {
    log(`pack-ns: ${appDir} has no loader that reads a window namespace, so there is nothing to compare (not measured)`);
    return 0;
  }
  const NOT_PACKS = new Set(['folder-seeds.js', 'chat-title-seeds.js', 'index.json']);
  /* A file in i18n/ whose name is not a language code is not a pack, and this is the same allowlist the
   * rest of this module uses. Without it, EON's own i18n/index.js (the language index the page loads
   * before any pack) and i18n/provenance.js (the provenance declaration) were read as two dead packs:
   * the gate found the loader at last and then failed the product for files that were never languages. */
  const packs = fs.readdirSync(dir)
    .filter((f) => f.endsWith('.js') && !NOT_PACKS.has(f) && CODE.test(f.replace(/\.js$/, '')))
    .sort();
  if (!packs.length) { console.error(`FAIL [pack-ns]: ${dir} holds no .js pack, so nothing was checked`); return 1; }
  const needle = new RegExp('window\\.' + ns + '\\b');
  const dead = [];
  for (const f of packs) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    if (!needle.test(text)) dead.push(f);
  }
  if (dead.length) {
    for (const f of dead.slice(0, 20)) console.error(`FAIL [pack-ns]: ${f} does not define window.${ns}, which is what this app reads, so this pack loads nothing`);
    if (dead.length > 20) console.error(`FAIL [pack-ns]: ... and ${dead.length - 20} more`);
    console.error(`FAIL [pack-ns]: ${dead.length} of ${packs.length} packs in ${dir} cannot be read by the loader`);
    return 1;
  }
  log(`pack-ns ok: all ${packs.length} packs in ${dir} define window.${ns}, the namespace this app reads`);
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
  if (cmd === 'check-ns') process.exit(checkLoaderNamespace(opt('--dir', '.')));
  console.error('usage: pack_source.mjs emit|check|check-ns --dir <app dir>   |   tracked [--tree <path>] [--root <repo>]');
  process.exit(2);
}
