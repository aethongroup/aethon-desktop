#!/usr/bin/env node
// Assemble one product's desktop app from the shared shell and the shell fetched live.
//
// The point of this file is that a new desktop product is an input, not a new project: the
// shell in tools/desktop/shell carries the window, the window bar and the navigation rules,
// and this writes the few facts that differ - product name, app id, version, icon, site -
// into the assembled app. Nothing here knows what ORION or EON is.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, copyFileSync, mkdtempSync, rmSync, chmodSync } from 'fs';
import { dirname } from 'path';
import { join, extname } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';

// The files the shell is made of, in one place. The self-test used to keep its own copy of this list and it
// drifted the moment a file was added: updatelog.cjs went into the copy list and not into the fixture, so all
// five assemble-smoke cases died with ENOENT before asserting anything and the red read as "the assembly is
// broken" when the assembly was fine. A fixture that keeps a second copy of a list will always drift.
/* WHAT IS COPIED IS NOW DERIVED FROM THE REQUIRES, NOT LISTED.
   The list below was the source of truth for three releases in a row: updatelog.cjs on FERRY 0.1.5, about.js on
   2026-12-16, download-installer.cjs on 2026-12-23 - each one a module main.js required, sitting in this directory,
   and absent from the list, so the package carried a main.js that could not load. A hand list beside a program is
   a list the program can outrun. So the copied set is the relative requires read out of main.js, plus the assets a
   require cannot name: splash.html and preload.js are named by path string, and deb-after-install.sh is run by
   electron-builder as the deb's postinst. Those three are declared here and each must be named somewhere in the
   shell's own text (or by this file, for the postinst) - a declared file nothing names is refused, which is how a
   stale entry stops being possible. The asar allowlist in package.json.tmpl is generated from the same set, so the
   two lists cannot disagree again. */
// splash.html and preload.js are named by path string in main.js; update-check.cjs is loaded from a candidate list
// (path.join(__dirname, 'update-check.cjs')) rather than a literal require, so no require names it; and
// deb-after-install.sh is run by electron-builder as the deb's postinst, which no line of the app ever reads.
const SHELL_ASSETS = ['splash.html', 'preload.js', 'update-check.cjs', 'deb-after-install.sh'];
// The self-test's fixture tree, which must look like the real shell: a main.js that requires the modules and names
// the assets, so the derived path is what the cases exercise rather than a shortcut only the fixture takes.
const SHELL_FIXTURE_MODULES = ['about.js', 'updatelog.cjs', 'download-installer.cjs', 'page-cache.js'];
const SHELL_FILES = [...SHELL_FIXTURE_MODULES, ...SHELL_ASSETS];
const SHELL_FIXTURE_MAIN = SHELL_FIXTURE_MODULES.map((m, i) => `const m${i} = require('./${m}');`).join('\n') + '\n// ' + SHELL_ASSETS.join(' ') + '\n';
// THE FIXTURE'S OPENING SCREEN IS A REAL ONE. The bake step rewrites out/splash.html and refuses a template that
// does not carry the shell background, so a fixture made of '// shell' failed the suite's first case and the
// eleven behind it inherited the red - which is what the Linux assemble job did on 2026-12-28 (run 52216548205)
// while the Windows job, which never runs this suite, stayed green. The fixture carries the marker and a script
// block, and the cases at the end of the suite remove one or the other on purpose.
const SHELL_SPLASH_FIXTURE = [
  '<!doctype html>',
  '<html lang="en"><head><meta charset="utf-8"><title>opening</title>',
  '<style>',
  '  html, body { margin: 0; height: 100%; overflow: hidden; background: #05070f; }',
  '</style></head>',
  '<body><div class="w"><img id="mark" src="icon.png" alt=""></div>',
  '<script>',
  '  // the query-string reader the real template carries',
  '</script>',
  '</body></html>',
  ''
].join('\n');
import { declare, fired, dump } from '../ci/refusals.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const ENGINE_DIR = arg('engine', false) || '';
const ENGINE_ENTRY = arg('engine-entry', false) || '';
/* ONE SHARED SERVER, NOT ONE COPY PER PRODUCT. --engine ships a whole directory, which is right for FERRY's engine
   and wrong for tools/desktop/page-server.js: that file is the same for every caller, and copying it into five
   product trees is five copies that drift. --engine-file ships the one file into resources/engine, and
   --engine-port names the number it listens on - the number that is the page's origin, and therefore the only reason
   a person stays signed in between two launches. */
const ENGINE_FILE = arg('engine-file', false) || '';
const ENGINE_PORT = arg('engine-port', false) || '';
// The first three refusals declare themselves by id, as step one of the contract that replaces counting spellings
// in source text: declare() at the site, fired() in the case that fires it, and --refusals prints both lists so a
// gate can compare ids instead of reading this file's prose. The other eleven follow the same way, one at a time,
// and the gate keeps counting by spelling until the last of them is converted - a half-converted file is only
// dangerous once the gate has switched.
declare('engine-without-entry', 'FAIL: --engine was given without --engine-entry, so the shell would not know what to start');
declare('engine-entry-without-engine', 'FAIL: --engine-entry was given without --engine, so there is no engine to ship');
declare('win-icon-not-ico', 'FAIL: --win-icon is not an .ico, so it would be an image wearing the wrong name in the installer resources');
declare('engine-data-env-not-var-subdir', 'FAIL: --engine-data-env is not VAR=subdir');
declare('engine-file-with-engine', 'FAIL: --engine-file and --engine were both given, so there are two engines to ship');
declare('engine-file-missing', 'FAIL: no engine file at the path given');
declare('engine-port-without-engine', 'FAIL: --engine-port was given with no engine, so nothing would listen on it');
declare('engine-port-not-a-number', 'FAIL: --engine-port is not a port number');
declare('required-flag-missing', 'FAIL: a required flag was not given, and the flag is named in the message');
declare('version-not-semver', 'FAIL: --version is not x.y.z');
declare('shell-requires-an-unshipped-module', 'FAIL: the shell requires a module the package does not carry, named');
declare('desk-requires-an-unshipped-module', 'FAIL: a desk program requires a module its build.files does not carry, named');
declare('asar-allowlist-names-a-file-the-shell-does-not-carry', 'FAIL: package.json.tmpl build.files names a shell file nothing copies');
declare('shell-without-index-html', 'FAIL: the fetched shell has no index.html');
declare('icon-missing', 'FAIL: no icon at the path given');
declare('win-icon-missing', 'FAIL: no Windows icon at the path given');
declare('deb-after-install-missing', 'FAIL: the template has no deb-after-install.sh, so the deb would carry electron-builder own postinst');
declare('template-not-json', 'FAIL: package.json.tmpl is not JSON');
declare('shown-field-says-none', 'FAIL: a shown field would read the word "none", a sentinel that reached the package');
declare('no-credit-package-names-datum', 'FAIL: assembled with no credit and the package still names DATUM');
declare('splash-template-lost-the-shell-background', 'FAIL: the template splash.html no longer carries the shell background #05070f');
declare('splash-still-carries-a-script', 'FAIL: the packaged splash.html does not carry the product background with no script');
if (ENGINE_DIR && !ENGINE_ENTRY) { console.error('FAIL: --engine was given without --engine-entry, so the shell would not know what to start'); process.exit(1); }
if (ENGINE_ENTRY && !ENGINE_DIR) { console.error('FAIL: --engine-entry was given without --engine, so there is no engine to ship'); process.exit(1); }
if (ENGINE_FILE && ENGINE_DIR) { console.error('FAIL: --engine-file and --engine were both given, so there are two engines to ship and this package would carry one of them silently'); process.exit(1); }
if (ENGINE_FILE && !existsSync(ENGINE_FILE)) { console.error('FAIL: no engine file at ' + ENGINE_FILE + ', so the package would name an engine it does not carry'); process.exit(1); }
if (ENGINE_PORT && !ENGINE_DIR && !ENGINE_FILE) { console.error('FAIL: --engine-port was given with no engine, so nothing would listen on it'); process.exit(1); }
if (ENGINE_PORT && !/^[0-9]+$/.test(String(ENGINE_PORT))) { console.error('FAIL: --engine-port is ' + JSON.stringify(ENGINE_PORT) + ', not a port number'); process.exit(1); }
if (ENGINE_PORT && (Number(ENGINE_PORT) < 1024 || Number(ENGINE_PORT) > 65535)) { console.error('FAIL: --engine-port is ' + JSON.stringify(ENGINE_PORT) + ', not a port number between 1024 and 65535'); process.exit(1); }


/* THE SAME RULE, FOR EVERY DESK PROGRAM, NOT ONLY THE SHELL.
   The shell's derivation above was built because a hand list beside a program falls behind it. Every product's
   desk tree has the same hand list in its package.json build.files, and nothing in the fleet read it against
   what the program requires: on 2026-12-23 prism/desk-src/main.js and cortex/desk-src/updater.cjs both required
   ./update-check.cjs and neither list named it, so both packages would have thrown "Cannot find module" before
   a window existed. This is one mechanism rather than a second checker: the same relative-require reading, the
   same resolution, applied to each desk tree and walked transitively - cortex's gap was one level down, in a
   file main.js requires, which a main.js-only reading would have missed.
   Run with --check-desk-payloads [root]; it changes nothing that ships. */
function deskPrograms(root) {
  const out = [];
  const seen = new Set();
  const walk = (dir, depth) => {
    let ents;
    try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (!e.isDirectory() || e.name === 'node_modules' || e.name === '.git' || e.name === 'dist') continue;
      const full = join(dir, e.name);
      if (seen.has(full)) continue;
      seen.add(full);
      const pj = join(full, 'package.json');
      if (existsSync(pj)) {
        let doc = null;
        try { doc = JSON.parse(readFileSync(pj, 'utf8')); } catch { doc = null; }
        const files = doc && doc.build && doc.build.files;
        if (Array.isArray(files) && files.length) out.push({ dir: full, files });
      }
      if (e.name.endsWith('-desk-src') || e.name === 'desk-src' || depth === 0) walk(full, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}

function carriedBy(files, rel) {
  let yes = false;
  for (const pat of files) {
    if (pat.startsWith('!')) continue;
    if (pat === '**/*' || pat === '**') yes = true;
    else if (pat.endsWith('/**/*') && (rel === pat.slice(0, -5) || rel.startsWith(pat.slice(0, -5) + '/'))) yes = true;
    else if (pat.endsWith('/**') && rel.startsWith(pat.slice(0, -3) + '/')) yes = true;
    else if (pat === rel) yes = true;
    else if (pat.includes('*') && new RegExp('^' + pat.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$').test(rel)) yes = true;
  }
  for (const pat of files) {
    if (!pat.startsWith('!')) continue;
    const neg = pat.slice(1);
    if (neg.endsWith('/**/*') && rel.startsWith(neg.slice(0, -5) + '/')) yes = false;
    else if (neg.includes('*') && new RegExp('^' + neg.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$').test(rel)) yes = false;
    else if (neg === rel) yes = false;
  }
  return yes;
}

function checkDeskPayloads(root) {
  const progs = deskPrograms(root);
  if (!progs.length) {
    console.log('COULD-NOT-RUN: no desk program with build.files was found under ' + root + ', so nothing was compared');
    return 3;
  }
  let bad = 0;
  for (const { dir, files } of progs) {
    const name = (root === '.' || root === './' || root === process.cwd()) ? dir.replace(/^\.\//, '') : (dir.startsWith(root + '/') ? dir.slice(root.length + 1) : dir);
    const queue = ['main.js'];
    const seenF = new Set();
    const problems = [];
    while (queue.length) {
      const rel = queue.shift();
      if (seenF.has(rel) || !existsSync(join(dir, rel))) continue;
      seenF.add(rel);
      if (!carriedBy(files, rel)) { problems.push(rel + ' is required and build.files does not carry it'); continue; }
      const text = readFileSync(join(dir, rel), 'utf8');
      for (const m of text.matchAll(/require\(\s*['"]\.[^'"]*['"]\s*\)/g)) {
        const idm = m[0].match(/['"](\.[^'"]+)['"]/);
        if (!idm) continue;
        const id = idm[1];
        const base = join(dirname(join(dir, rel)), id);
        for (const t of [base, base + '.js', base + '.cjs', base + '.mjs', join(base, 'index.js')]) {
          if (existsSync(t) && !seenF.has(t.slice(dir.length + 1))) { queue.push(t.slice(dir.length + 1)); break; }
        }
      }
    }
    if (problems.length) {
      bad += problems.length;
      for (const p of problems) console.log('FAIL: ' + name + ': ' + p + ' - the packaged app would throw Cannot find module');
    } else {
      console.log('PASS: ' + name + ' - every relative require, transitively, resolves to a file its build.files carries (' + seenF.size + ' file(s) read)');
    }
  }
  return bad ? 1 : 0;
}

if (IS_PROGRAM && process.argv.includes('--check-desk-payloads')) {
  const i = process.argv.indexOf('--check-desk-payloads');
  const root = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : process.cwd();
  process.exit(checkDeskPayloads(root));
}

// --self-test: every refusal in this file, fired. A refusal nobody has watched fail is a refusal that
// may never have worked, and this file had seven of them with no case at all until 12 December. Each
// case assembles from a tree that is broken in exactly one way and requires that exact message back.
// --refusals runs the same cases as --self-test and then prints what each declared refusal is and which of them a
// case fired: a declaration list without the run would say what the file claims, not what its cases exercise.
const WANT_REFUSALS = process.argv.includes('--refusals');
if ((IS_PROGRAM && process.argv.includes('--self-test')) || WANT_REFUSALS) {
  const root = mkdtempSync(join(tmpdir(), 'assemble-selftest-'));
  let fails = 0;
  let refusals = 0;
  let controls = 0;
  const pass = (what) => { controls += 1; console.log(`PASS self-test: ${what}`); };
  const bad = (what, why) => { console.log(`SELF-TEST FAIL: ${what} - ${why}`); fails += 1; };
  const tree = (name, opts = {}) => {
    const d = join(root, name);
    mkdirSync(join(d, 'template', 'nsis'), { recursive: true });
    mkdirSync(join(d, 'renderer'), { recursive: true });
    mkdirSync(join(d, 'out'), { recursive: true });
    for (const f of SHELL_FILES) writeFileSync(join(d, 'template', f), f === 'splash.html' ? (opts.splash ?? SHELL_SPLASH_FIXTURE) : '// shell\n');
    writeFileSync(join(d, 'template', 'main.js'), SHELL_FIXTURE_MAIN);
    writeFileSync(join(d, 'template', 'nsis', 'installer-check.nsh'), '; nsis\n');
    writeFileSync(join(d, 'renderer', 'index.html'), '<html><meta name="build" content="selftest"></html>');
    writeFileSync(join(d, 'icon.png'), 'not-really-a-png');
    const pkg = opts.pkg === undefined
      ? { name: 'x', version: '1.0.0', lang: '__LANG__', author: { name: 'X', email: 'x@example.com' }, build: {} }
      : opts.pkg;
    writeFileSync(join(d, 'template', 'package.json.tmpl'), opts.rawPkg !== undefined ? opts.rawPkg : JSON.stringify(pkg, null, 1));
    return d;
  };
  const run = (d, extra = [], drop = []) => {
    const args = [join(d, 'template'), join(d, 'out'), join(d, 'renderer'), 'X', 'x', 'com.x.y', '1.2.3', 'https://x.example', join(d, 'icon.png'), ...extra]
      .filter((_, i) => !drop.includes(i));
    const r = spawnSync(process.execPath, [process.argv[1], '--template', args[0], '--out', args[1], '--renderer', args[2],
      '--product', args[3], '--slug', args[4], '--appid', args[5], '--version', args[6], '--site', args[7], '--icon', args[8], ...extra, '--lang', 'ar'], { encoding: 'utf8' });
    return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
  };
  const expectFail = (what, r, needle) => {
    refusals += 1;
    if (r.code === 0) return bad(what, 'it exited 0');
    if (!r.out.includes(needle)) return bad(what, `it failed without saying "${needle}": ${r.out.trim().split('\n')[0]}`);
    // Not through pass(): that counts controls, and a refusal that fired as expected is not one.
    console.log(`PASS self-test: ${what}`);
  };

  // 0a. --win-icon given something that is not an .ico is refused by name
  {
    const d = tree('win-icon-not-ico');
    const r = run(d, ['--win-icon', join(d, 'icon.png')]);
    fired('win-icon-not-ico');
    expectFail('a --win-icon that is not an .ico is refused', r, 'is not an .ico');
  }
  // 0a-win-icon-missing. The refusal that names a --win-icon path which does not exist had no case at all,
  //     which is the shape this contract exists to find: a rule nothing had watched refuse.
  {
    const d = tree('win-icon-missing');
    const r = run(d, ['--win-icon', join(d, 'no-such.ico')]);
    fired('win-icon-missing');
    expectFail('a --win-icon path that does not exist is refused by name', r, 'no Windows icon at');
  }
  // 0a-requires. The case that would have caught about.js on 2026-12-16: main.js requires a module the
  //     package does not carry, so the app dies before it paints - on a person's machine, not a runner.
  {
    const d = tree('requires-unshipped');
    writeFileSync(join(d, 'template', 'main.js'), SHELL_FIXTURE_MAIN + "const g = require('./ghost.js');\n");
    const r = run(d);
    fired('shell-requires-an-unshipped-module');
    expectFail('a shell that requires a module the package does not carry is refused by name', r, "requires './ghost.js'");
  }
  // 0a-allowlist. The allowlist is generated from the copied set, so an omission is now impossible by construction
  //     rather than refused - which is the point, because page-cache.js on 2026-12-23 was an omission. What is still
  //     refused is the other direction: an entry claiming to ship a shell file nothing copies. That entry is a stale
  //     line, and a stale line is how the hand list stopped describing the program in the first place.
  {
    const d = tree('allowlist-stale-entry', { pkg: { name: 'x', version: '1.0.0', author: { name: 'X', email: 'x@example.com' }, build: { files: ['main.js', 'ghost-module.js'] } } });
    const r = run(d);
    fired('asar-allowlist-names-a-file-the-shell-does-not-carry');
    expectFail('an allowlist entry for a shell file nothing copies is refused by name', r, 'ghost-module.js');
  }
  // 0a-engine-file-extra-resources. THE SINGLE-FILE ENGINE WAS COPIED, DECLARED AND NEVER SHIPPED. extraResources
  //     was written only when --engine (the whole directory) was given, so a caller passing --engine-file got the
  //     file in out/engine, engine.entry in the asar config, and no extraResources entry - electron-builder then
  //     shipped the declaration and not the file. Caught on Al-Hayat's 2.6.27 linux leg, on the installed package:
  //     "the package declares engine page-server.js and does not carry it: /opt/Al-Hayat/resources/engine/
  //     page-server.js is not on disk". The windows leg was green throughout, which is why this case exists
  //     rather than another cut.
  {
    const d = tree('engine-file-extra-resources');
    const eng = join(d, 'page-server.js');
    writeFileSync(eng, '// the shared page server\n');
    const r = run(d, ['--engine-file', eng, '--engine-port', '8742']);
    if (r.code !== 0) bad('a tree with a single-file engine assembles', r.out.trim().split('\n')[0]);
    else {
      let pkg = null;
      try { pkg = JSON.parse(readFileSync(join(d, 'out', 'package.json'), 'utf8')); } catch (e) { bad('the assembled package.json is readable JSON', String(e)); }
      const ex = (pkg && pkg.build && pkg.build.extraResources) || [];
      const engineEntry = ex.some((e) => e && e.from === 'engine' && e.to === 'engine');
      if (!engineEntry) bad('a single-file engine is listed in extraResources, so electron-builder ships resources/engine', JSON.stringify(ex));
      else pass('a single-file engine is listed in extraResources');
      const pageEntry = ex.some((e) => e && e.from === 'page' && e.to === 'page');
      if (!pageEntry) bad('a single-file engine ships the page its server resolves as ../page, so resources/page exists', JSON.stringify(ex));
      else pass('a single-file engine ships the page its server resolves as ../page');
      if (!existsSync(join(d, 'out', 'page', 'index.html'))) bad('the page lands at out/page/index.html', 'missing');
      else pass('the page lands at out/page/index.html');
      if (!existsSync(join(d, 'out', 'engine', 'page-server.js'))) bad('the engine file lands at out/engine/page-server.js', 'missing');
      else pass('the engine file lands at out/engine/page-server.js');
    }
  }
  // 0a-engine-dir-extra-resources. The control: the whole-directory engine still ships BOTH the engine and the page,
  //     so the fix above cannot have narrowed the shape FERRY uses.
  {
    const d = tree('engine-dir-extra-resources');
    mkdirSync(join(d, 'engine-src', 'page'), { recursive: true });
    writeFileSync(join(d, 'engine-src', 'ferry-server.js'), '// engine\n');
    writeFileSync(join(d, 'engine-src', 'page', 'index.html'), '<html></html>');
    const r = run(d, ['--engine', join(d, 'engine-src'), '--engine-entry', 'ferry-server.js']);
    if (r.code !== 0) bad('a tree with a whole-directory engine assembles', r.out.trim().split('\n')[0]);
    else {
      const pkg = JSON.parse(readFileSync(join(d, 'out', 'package.json'), 'utf8'));
      const ex = (pkg.build && pkg.build.extraResources) || [];
      const names = ex.map((e) => e && e.from).sort().join(',');
      if (names !== 'engine,page') bad('a whole-directory engine still ships engine and page', JSON.stringify(ex));
      else pass('a whole-directory engine still ships engine and page');
    }
  }
  // 0a-allowlist-generated. The property that replaces the refusal: a template whose allowlist names no shell modules
  //     at all still produces a package.json that names every one of them, because the list is written from COPIED.
  {
    const d = tree('allowlist-generated', { pkg: { name: 'x', version: '1.0.0', author: { name: 'X', email: 'x@example.com' }, build: { files: ['app-config.json', 'renderer/**', 'icon.png'] } } });
    const r = run(d);
    if (r.code !== 0) bad('a tree whose allowlist names no shell modules still assembles', r.out.trim().split('\n')[0]);
    else {
      const files = JSON.parse(readFileSync(join(d, 'out', 'package.json'), 'utf8')).build.files;
      const absent = [...SHELL_FIXTURE_MODULES, 'main.js', 'splash.html', 'preload.js'].filter((f) => !files.includes(f));
      if (absent.length) bad('the generated allowlist names every shell module', `missing ${absent.join(', ')}`);
      else if (files.includes('deb-after-install.sh')) bad('the generated allowlist packs the deb postinst', 'deb-after-install.sh is run by electron-builder, not packed');
      else pass('a template that names no shell modules gets an allowlist naming all of them');
    }
  }
  // 0a-requires-ok. And the same tree with the module shipped assembles: the check refuses a missing file,
  //     not a require.
  {
    const d = tree('requires-shipped');
    writeFileSync(join(d, 'template', 'main.js'), SHELL_FIXTURE_MAIN);
    const r = run(d);
    if (r.code !== 0) bad('a shell whose every require is shipped assembles', r.out.trim().split('\n')[0]);
    else pass('a shell whose every require is shipped assembles');
  }
  // 0a-engine. The three engine refusals, each fired rather than counted. They were added to the file without
  //     cases, which the coverage gate reported as 11 refusals against 14 - a rule nobody had watched fail.
  {
    const d = tree('engine-without-entry');
    fired('engine-without-entry');
    expectFail('--engine without --engine-entry is refused', run(d, ['--engine', join(d, 'renderer')]),
      'FAIL: --engine was given without --engine-entry');
  }
  {
    const d = tree('engine-entry-without-engine');
    fired('engine-entry-without-engine');
    expectFail('--engine-entry without --engine is refused', run(d, ['--engine-entry', 'engine.js']),
      'FAIL: --engine-entry was given without --engine');
  }
  {
    const d = tree('engine-file-with-engine');
    fired('engine-file-with-engine');
    expectFail('--engine-file beside --engine is refused', run(d, ['--engine', join(d, 'renderer'), '--engine-entry', 'engine.js', '--engine-file', join(d, 'renderer', 'index.html')]),
      'FAIL: --engine-file and --engine were both given');
  }
  {
    const d = tree('engine-file-missing');
    fired('engine-file-missing');
    expectFail('an --engine-file that is not there is refused', run(d, ['--engine-file', join(d, 'nope', 'page-server.js')]),
      'FAIL: no engine file at');
  }
  {
    const d = tree('engine-port-without-engine');
    fired('engine-port-without-engine');
    expectFail('an --engine-port with no engine is refused', run(d, ['--engine-port', '8741']),
      'FAIL: --engine-port was given with no engine');
  }
  {
    const d = tree('engine-port-not-a-number');
    fired('engine-port-not-a-number');
    expectFail('an --engine-port that is not a number is refused', run(d, ['--engine', join(d, 'renderer'), '--engine-entry', 'engine.js', '--engine-port', 'eighty']),
      'FAIL: --engine-port is');
  }
  {
    const d = tree('engine-file-shipped');
    writeFileSync(join(d, 'shared-server.js'), 'module.exports = { server: null };\n');
    const r = run(d, ['--engine-file', join(d, 'shared-server.js'), '--engine-port', '8741']);
    const cfg = (() => { try { return JSON.parse(readFileSync(join(d, 'out', 'app-config.json'), 'utf8')); } catch { return null; } })();
    if (r.code !== 0) bad('a shared engine file is shipped as itself', 'it exited ' + r.code + ': ' + r.out.trim().split('\n')[0]);
    else if (!existsSync(join(d, 'out', 'engine', 'shared-server.js'))) bad('a shared engine file is shipped as itself', 'there is no engine/shared-server.js in the package');
    else if (!cfg || !cfg.engine || cfg.engine.entry !== 'shared-server.js' || cfg.engine.port !== 8741) bad('a shared engine file is shipped as itself', 'app-config.json names ' + JSON.stringify(cfg && cfg.engine));
    else pass('a shared engine file is shipped as itself, with its port named in app-config.json');
  }
  {
    const d = tree('engine-data-env-shape');
    fired('engine-data-env-not-var-subdir');
    expectFail('an --engine-data-env that is not VAR=subdir is refused',
      run(d, ['--engine', join(d, 'renderer'), '--engine-entry', 'engine.js', '--engine-data-env', 'nope']),
      'FAIL: --engine-data-env is');
  }
  // 0b. --win-icon given an .ico lands in build/icon.ico and is named in build.win.icon, while the
  //     PNG the app itself loads stays a PNG
  {
    const d = tree('win-icon-ok');
    writeFileSync(join(d, 'mark.ico'), 'not-really-an-ico');
    const r = run(d, ['--win-icon', join(d, 'mark.ico')]);
    if (r.code !== 0) bad('--win-icon places the .ico', `it exited ${r.code}: ${r.out.trim().split('\n')[0]}`);
    else if (!existsSync(join(d, 'out', 'build', 'icon.ico'))) bad('--win-icon places the .ico', 'there is no build/icon.ico in the package');
    else {
      const pkg = JSON.parse(readFileSync(join(d, 'out', 'package.json'), 'utf8'));
      if (!pkg.build.win || pkg.build.win.icon !== 'build/icon.ico') bad('--win-icon places the .ico', `build.win.icon is ${JSON.stringify(pkg.build.win && pkg.build.win.icon)}`);
      else if (readFileSync(join(d, 'out', 'icon.png'), 'utf8') !== 'not-really-a-png') bad('--win-icon places the .ico', 'the app icon.png was overwritten');
      else pass('--win-icon places the .ico and leaves the app PNG alone');
    }
  }
  // 1. a required argument missing
  {
    const d = tree('missing-arg');
    const r = spawnSync(process.execPath, [process.argv[1], '--template', join(d, 'template'), '--out', join(d, 'out'), '--lang', 'ar'], { encoding: 'utf8' });
    fired('required-flag-missing');
    expectFail('a missing --renderer is refused by name', { code: r.status, out: (r.stdout || '') + (r.stderr || '') }, 'FAIL: --renderer is required');
  }
  // 2. a version that is not x.y.z
  {
    const d = tree('bad-version');
    const r = spawnSync(process.execPath, [process.argv[1], '--template', join(d, 'template'), '--out', join(d, 'out'),
      '--renderer', join(d, 'renderer'), '--product', 'X', '--slug', 'x', '--appid', 'com.x.y', '--version', '1.2',
      '--site', 'https://x.example', '--icon', join(d, 'icon.png'), '--lang', 'ar'], { encoding: 'utf8' });
    fired('version-not-semver');
    expectFail('a version that is not x.y.z is refused', { code: r.status, out: (r.stdout || '') + (r.stderr || '') }, 'is not x.y.z');
  }
  // 3. a fetched shell with no index.html
  {
    const d = tree('no-index');
    rmSync(join(d, 'renderer', 'index.html'));
    fired('shell-without-index-html');
    expectFail('a shell with no index.html is refused', run(d), 'has no index.html');
  }
  // 4. no icon
  {
    const d = tree('no-icon');
    rmSync(join(d, 'icon.png'));
    fired('icon-missing');
    expectFail('a missing icon is refused', run(d), 'FAIL: no icon at');
  }
  // 5. a template that is not JSON
  {
    const d = tree('bad-json', { rawPkg: '{ not json' });
    fired('template-not-json');
    expectFail('a template that is not JSON is refused with the file named', run(d), 'is not JSON');
  }
  // 6. the sentinel reaching the package
  {
    const d = tree('sentinel');
    const r = spawnSync(process.execPath, [process.argv[1], '--template', join(d, 'template'), '--out', join(d, 'out'),
      '--renderer', join(d, 'renderer'), '--product', 'X', '--slug', 'x', '--appid', 'com.x.y', '--version', '1.2.3',
      '--site', 'https://x.example', '--icon', join(d, 'icon.png'), '--credit', 'none', '--lang', 'ar'], { encoding: 'utf8' });
    // "none" is translated to no credit, so the sentinel is only refused if it survives in a field; drive
    // it through the description instead, which the caller can set to the word itself.
    const r2 = spawnSync(process.execPath, [process.argv[1], '--template', join(d, 'template'), '--out', join(d, 'out'),
      '--renderer', join(d, 'renderer'), '--product', 'X', '--slug', 'x', '--appid', 'com.x.y', '--version', '1.2.3',
      '--site', 'https://x.example', '--icon', join(d, 'icon.png'), '--credit', 'none', '--description', 'none', '--lang', 'ar'], { encoding: 'utf8' });
    fired('shown-field-says-none');
    expectFail('the word "none" in a shown field is refused', { code: r2.status, out: (r2.stdout || '') + (r2.stderr || '') }, 'contains the word "none"');
    void r;
  }
  // 7. a package that still names DATUM while assembled with no credit
  {
    const d = tree('datum-leak', { pkg: { name: 'x', version: '1.0.0', description: 'X by DATUM.', author: { name: 'X' }, build: {} } });
    const r = spawnSync(process.execPath, [process.argv[1], '--template', join(d, 'template'), '--out', join(d, 'out'),
      '--renderer', join(d, 'renderer'), '--product', 'X', '--slug', 'x', '--appid', 'com.x.y', '--version', '1.2.3',
      '--site', 'https://x.example', '--icon', join(d, 'icon.png'), '--credit', 'none', '--lang', 'ar'], { encoding: 'utf8' });
    fired('no-credit-package-names-datum');
    expectFail('a no-credit package that still names DATUM is refused', { code: r.status, out: (r.stdout || '') + (r.stderr || '') }, 'still names DATUM');
  }
  // 8. a template with no deb after-install script, which would ship an app that cannot start
  {
    const d = tree('no-deb-after-install');
    rmSync(join(d, 'template', 'deb-after-install.sh'), { force: true });
    fired('deb-after-install-missing');
    expectFail('a template with no deb after-install script is refused by name', run(d), 'is missing');
  }
  // and the control: a good tree assembles, so the cases above are failing for their own reasons
  {
    const d = tree('good');
    const r = run(d);
    if (r.code === 0 && r.out.includes('assembled X 1.2.3')) pass('a good tree still assembles');
    else bad('a good tree still assembles', `it exited ${r.code}: ${r.out.trim().split('\n')[0]}`);
  }
  // 9. a display name with a space must not become the executable's path, and a name without one must not
  //    change at all. Both are read off the package.json the assembler wrote.
  {
    const d = tree('space-in-name');
    const r = spawnSync(process.execPath, [process.argv[1], '--template', join(d, 'template'), '--out', join(d, 'out'),
      '--renderer', join(d, 'renderer'), '--product', 'Al-Hayat Room', '--slug', 'alhayat-room', '--appid', 'com.alhayat.room',
      '--version', '1.5.11', '--site', 'https://x.example', '--icon', join(d, 'icon.png'), '--lang', 'ar'], { encoding: 'utf8' });
    let got = null;
    try { got = JSON.parse(readFileSync(join(d, 'out', 'package.json'), 'utf8')); } catch { got = null; }
    const exe = got && got.build && got.build.linux && got.build.linux.executableName;
    const name = got && got.name;
    if (r.status === 0 && exe === 'alhayat-room') pass('a name with a space gets a slug executable, so /opt has no space in it');
    else bad('a name with a space gets a slug executable, so /opt has no space in it', `exited ${r.status}, executableName ${JSON.stringify(exe)}, name ${JSON.stringify(name)}`);
    /* The menu entry's name lives under entry in electron-builder 26.18's LinuxDesktopFile, which refuses
     * any other key. A flat Name here assembled fine and then killed the linux leg before packaging, so the
     * shape is asserted where it is written rather than discovered by a build. */
    const de = got && got.build && got.build.linux && got.build.linux.desktop;
    const okShape = !!de && !('Name' in de) && de.entry && de.entry.Name === 'Al-Hayat Room';
    if (okShape) pass('the menu entry name is written under desktop.entry, the only shape 26.18 accepts');
    else bad('the menu entry name is written under desktop.entry, the only shape 26.18 accepts', `desktop ${JSON.stringify(de)}`);
  }
  {
    const d = tree('no-space-in-name');
    const r = run(d);
    let got = null;
    try { got = JSON.parse(readFileSync(join(d, 'out', 'package.json'), 'utf8')); } catch { got = null; }
    const exe = got && got.build && got.build.linux && got.build.linux.executableName;
    if (r.code === 0 && exe === undefined) pass('a name with no space gets no executableName, so its install path does not move');
    else bad('a name with no space gets no executableName, so its install path does not move', `exited ${r.code}, executableName ${JSON.stringify(exe)}`);
  }

  // 10. a product that names no language is refused: the shell would otherwise open in the machine's language,
  //     which is the device detection main's rule removed.
  {
    const d = tree('no-language');
    const r = spawnSync(process.execPath, [process.argv[1], '--template', join(d, 'template'), '--out', join(d, 'out'),
      '--renderer', join(d, 'renderer'), '--product', 'X', '--slug', 'x', '--appid', 'com.x.y', '--version', '1.2.3',
      '--site', 'https://x.example', '--icon', join(d, 'icon.png')], { encoding: 'utf8' });
    expectFail('a product that names no language is refused', { code: r.status, out: (r.stdout || '') + (r.stderr || '') }, 'has to name its own language');
  }
  {
    const d = tree('declared-language');
    const r = run(d);
    let got = null;
    try { got = JSON.parse(readFileSync(join(d, 'out', 'package.json'), 'utf8')); } catch { got = null; }
    if (r.code === 0 && got && got.lang === 'ar') pass('a declared language reaches the package the shell reads it from');
    else bad('a declared language reaches the package the shell reads it from', `exited ${r.code}, lang ${JSON.stringify(got && got.lang)}`);
  }

  // A DESK PROGRAM'S build.files IS A HAND LIST, and the refusal that catches a gap in it had no case: the
  // workflow runs --check-desk-payloads against the real desk trees, which pass, so nothing had watched this
  // fire - and a refusal nobody has watched fire is a sentence, not a check. Measured 2026-12-23:
  // prism/desk-src/main.js and cortex/desk-src/updater.cjs both required ./update-check.cjs and neither
  // build.files named it, so both packages would have thrown "Cannot find module" before a window existed.
  {
    const d = join(root, 'desk-gap');
    mkdirSync(join(d, 'demo-desk-src'), { recursive: true });
    writeFileSync(join(d, 'demo-desk-src', 'package.json'), JSON.stringify({ name: 'demo-desk', build: { files: ['main.js'] } }, null, 1));
    writeFileSync(join(d, 'demo-desk-src', 'main.js'), "const u = require('./update-check.cjs');\nmodule.exports = u;\n");
    writeFileSync(join(d, 'demo-desk-src', 'update-check.cjs'), 'module.exports = {};\n');
    const r = spawnSync(process.execPath, [process.argv[1], '--check-desk-payloads', d], { encoding: 'utf8' });
    fired('desk-requires-an-unshipped-module');
    expectFail('a desk program whose build.files omits a required module is refused by name', { code: r.status, out: (r.stdout || '') + (r.stderr || '') }, 'build.files does not carry it');
  }
  {
    const d = join(root, 'desk-ok');
    mkdirSync(join(d, 'demo-desk-src'), { recursive: true });
    writeFileSync(join(d, 'demo-desk-src', 'package.json'), JSON.stringify({ name: 'demo-desk', build: { files: ['main.js', 'update-check.cjs'] } }, null, 1));
    writeFileSync(join(d, 'demo-desk-src', 'main.js'), "const u = require('./update-check.cjs');\nmodule.exports = u;\n");
    writeFileSync(join(d, 'demo-desk-src', 'update-check.cjs'), 'module.exports = {};\n');
    const r = spawnSync(process.execPath, [process.argv[1], '--check-desk-payloads', d], { encoding: 'utf8' });
    const out = (r.stdout || '') + (r.stderr || '');
    if (r.status === 0 && /every relative require, transitively, resolves/.test(out)) pass('a desk program whose build.files names every required module passes');
    else bad('a desk program whose build.files names every required module passes', `exited ${r.status}: ${out.trim().split('\n')[0]}`);
  }

  // THE OPENING SCREEN'S TWO REFUSALS, AND THE BAKE ITSELF. Both refusals arrived with the bake step on
  // 2026-12-28 and had no case at all, so nothing had watched them fire; the suite was red for a fixture that
  // carried no splash, which hid that as well.
  {
    const d = tree('splash-lost-the-marker', { splash: SHELL_SPLASH_FIXTURE.split('background: #05070f').join('background: #101010') });
    const r = run(d);
    fired('splash-template-lost-the-shell-background');
    expectFail('a template splash without the shell background is refused by name', r, 'no longer carries the shell background #05070f');
  }
  {
    const d = tree('splash-kept-a-script', { splash: SHELL_SPLASH_FIXTURE + '<script>a second reader</script>\n' });
    const r = run(d);
    fired('splash-still-carries-a-script');
    expectFail('a splash that would keep a script is refused', r, 'with no script');
  }
  {
    const d = tree('splash-baked');
    const r = run(d, ['--background', '#123456']);
    let s = '';
    try { s = readFileSync(join(d, 'out', 'splash.html'), 'utf8'); } catch { s = ''; }
    if (r.code === 0 && s.includes('background: #123456') && !/<script>/.test(s)) pass('the product background is baked into the packaged splash and no script is left behind');
    else bad('the product background is baked into the packaged splash and no script is left behind', `exited ${r.code}, carries the product colour ${s.includes('background: #123456')}, still has a script ${/<script>/.test(s)}`);
  }

  rmSync(root, { recursive: true, force: true });
  if (WANT_REFUSALS) dump();
  if (fails) { console.log(`SELF-TEST FAIL: ${fails} case(s)`); process.exit(1); }
  // Counted from the cases that ran, not typed: the number in this line was 7 while there were 9.
  console.log(`self-test: ${refusals} refusals and ${controls} controls, all as expected`);
  process.exit(0);
}

function arg(name, required = true) {
  const i = process.argv.indexOf('--' + name);
  const v = i === -1 ? undefined : process.argv[i + 1];
  if (required && (!v || v.startsWith('--'))) {
    console.error(`FAIL: --${name} is required`);
    process.exit(1);
  }
  return v;
}

const template = arg('template');
const out = arg('out');
const renderer = arg('renderer');
/* THE LANGUAGE A PRODUCT IS, NOT THE LANGUAGE THIS MACHINE SPEAKS. Main's rule, 2026-12-25: no app detects the
 * device's language. Each one opens in a chosen default and the person changes it in Settings - Al-Hayat in Arabic,
 * the global products in English - and the shell sets Chromium's --lang from that value instead of inheriting the
 * operating system's. A product that does not say is refused rather than defaulted: a silent default is exactly how
 * English crept back into an Arabic app. */
const LANGUAGES = ['ar', 'en', 'fr'];
const lang = arg('lang', false);
if (!LANGUAGES.includes(lang)) {
  console.error(`FAIL: --lang is ${JSON.stringify(lang || '')} and a product has to name its own language (${LANGUAGES.join(', ')}). ` +
    'The shell sets Chromium\'s --lang from it and the page reads the same value, so a package that does not say what ' +
    'language it is would open in whatever the machine speaks - which is the device detection this replaced.');
  process.exit(1);
}
const product = arg('product');
const slug = arg('slug');
const appid = arg('appid');
const version = arg('version');
// site is where the shell was fetched from, and it is provenance: it goes into version.json so a package
// found later names the deploy that produced it. homepage is where the product lives, which for every
// product here is a stable alias that does not move; a per-deploy address in a .deb's Homepage field
// would be a 404 in the metadata once Cloudflare retires it. They are separate on purpose, and a
// caller that passes no --homepage gets site, which is what every caller before this did.
const site = arg('site');
const homepage = arg('homepage', false) || site;
// The update feed: where the shell asks whether a newer package exists for this platform. It is
// derived from the product's own slug, so a product whose slug is its download id gets its own feed
// without a second list to keep, and a caller can override it for a product that publishes elsewhere.
/* The package carries the router's address and its slug, not a per-product feed URL: the shell builds
   <updateBase>/version/<slug>/<platform> at runtime, so one address serves every product and the
   row it answers is the router's own. datum-dl still answers the old paths for installs that ask
   them, but nothing built from here asks. */
// ONE ADDRESS, WRITTEN ONCE. Every package asks this host, and this is the only place the address
// appears: a product that publishes somewhere else passes --update-base, and nobody edits a second copy
// of the default. It was https://aethon-dl.aethongroup.workers.dev until 2026-12-17 - the legacy host,
// which still answers the old paths, so a package built against it looks like it works while it measures
// a different instrument than the one the download page, the doors and the feed are built from. Measured
// that day: EON 1.12.27 shipped with the legacy address inside its app.asar, and its update check timed
// out against a host that took ~15s to answer while the package's own socket timeout was 8s.
const UPDATE_ROUTER = 'https://datum-dl.pages.dev';
const updateBase = arg('update-base', false) || (slug ? UPDATE_ROUTER : '');
const icon = arg('icon');
const background = arg('background', false) || '#05070f';
// Who the app credits as its maker. Every DATUM product's menu entry and window title read
// "<PRODUCT> by DATUM", and that is what the owner asked for, so it stays the default and nothing
// changes for them. A product that is not DATUM's passes --credit none, and then no DATUM credit
// appears anywhere a user sees it: not the description (electron-builder writes it into the .deb's
// desktop entry as Comment=), not the copyright, not the package author. Al-Hayat and Al-Mahdi are
// gifts to other people's centres and their owner said plainly that neither is a DATUM product.
// A sentinel is not a value. "none" means "this product credits nobody", and mapping it to empty here
// is a translation a consumer has to remember; the guard below refuses the word if it ever survives.
// An absent flag still means the default, DATUM, because that is what every DATUM product carries.
const creditArg = arg('credit', false);
const creditRaw = String(creditArg === undefined ? 'DATUM' : creditArg).trim();
const credit = /^none$/i.test(creditRaw) ? '' : creditRaw;
// The maintainer address a package manager shows. A DATUM product gets DATUM's own; a product that
// credits nobody gets the address it publishes itself, and no address at all if it publishes none -
// never ours by default, because a Maintainer field naming the company that did not make the app is
// the same mistake as a credit line. Filling it with a plausible string is worse than leaving it out:
// a wrong address in package metadata is invisible until someone writes to it.
const authorEmailArg = (arg('author-email', false) || '').trim();
const authorEmail = authorEmailArg || (credit ? 'hello@datumhq.pages.dev' : '');
// The .deb's Maintainer field. electron-builder's FpmTarget reads build.linux.maintainer first and
// only demands author.email when it is absent (app-builder-lib 25.1.8, FpmTarget.js: "if (author ==
// null) { ... a.email == null -> authorEmailIsMissed }"), and dpkg-deb accepts a name with no address
// - measured, not assumed. So the field is always written here: a name and an address when the product
// publishes one, and the name alone when it publishes none. A package that has no contact to give
// declines to claim one, which is honest and is a lintian warning rather than an error.
const maintainer = authorEmail ? `${credit || product} <${authorEmail}>` : (credit || product);
const description = arg('description', false) || (credit ? `${product} by ${credit}.` : `${product}.`);

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`FAIL: --version ${version} is not x.y.z`);
  process.exit(1);
}
if (!existsSync(join(renderer, 'index.html'))) {
  console.error(`FAIL: the fetched shell has no index.html in ${renderer}`);
  process.exit(1);
}
if (!existsSync(icon)) {
  console.error(`FAIL: no icon at ${icon}`);
  process.exit(1);
}
// The Windows installer's own icon resource, and only that. --icon stays a PNG because the app itself
// needs one: main.js loads __dirname/icon.png for the window icon and splash.html shows it with a
// relative <img src>, so an .ico there costs the window and the splash their mark.
//
// This is not the .ico that was dropped on 12 December. That one was a file in the repo wearing a .png
// name, derived from an artwork that had been superseded - the object was the problem, not the idea.
// This one is generated by tools/brand/make-desktop-ico.py from the current 1024 artwork, with its two
// smallest sizes drawn rather than resized, and a self-test that fails if the drawn 16 ever equals the
// resized 16. A single 256 in the exe is what Windows then downsamples to mush in a taskbar.
const winIcon = arg('win-icon', false) || '';
if (winIcon) {
  if (!existsSync(winIcon)) {
    console.error(`FAIL: no Windows icon at ${winIcon}`);
    process.exit(1);
  }
  if (extname(winIcon).toLowerCase() !== '.ico') {
    console.error(`FAIL: --win-icon ${winIcon} is not an .ico, so it would be an image wearing the wrong name in the installer's resources. Pass the generated .ico through --win-icon and the PNG through --icon.`);
    process.exit(1);
  }
}
mkdirSync(join(out, 'build'), { recursive: true });
// The NSIS include that makes a silent install say when it could not write where it was told. It is copied
// into the package's build resources and named RELATIVE to the project, not by an absolute path: this
// template is JSON, and a Windows absolute path substituted into it is an invalid escape sequence, which is
// how the first attempt failed (alhayat 2.6.14, run 48781100614 - "Bad escaped character in JSON").
// electron-builder resolves nsis.include against build resources first and the project dir second
// (app-builder-lib 26.18.0, platformPackager.getResource), so "build/installer-check.nsh" lands on the copy
// written here.
copyFileSync(join(template, 'nsis', 'installer-check.nsh'), join(out, 'build', 'installer-check.nsh'));
/* The deb's after-install script, copied beside the nsis include for the same reason: electron-builder
   resolves it relative to the project, so it has to be in the directory it packages. It sets
   chrome-sandbox to 4755, which the generated postinst does not do correctly - see the script's header. */
// Refused by name rather than left to a stack trace: without this file the deb carries electron-builder's own
// postinst, which always takes the 0755 branch and leaves an app that will not start. On 2026-12-14 the first
// version of this copy threw ENOENT against a smoke fixture and the red read as "the assembly is broken".
if (!existsSync(join(template, 'deb-after-install.sh'))) {
  console.error(`FAIL: ${join(template, 'deb-after-install.sh')} is missing, so the deb would carry electron-builder's own postinst - the one that decides chrome-sandbox's mode by testing user namespaces as root, always takes 0755, and leaves an app that will not start. Refusing to assemble a Linux package without it.`);
  process.exit(1);
}
copyFileSync(join(template, 'deb-after-install.sh'), join(out, 'build', 'after-install.sh'));
chmodSync(join(out, 'build', 'after-install.sh'), 0o755);
// splash.html is part of the shell, not of any product: it is the opening screen every product that
// uses this template gets. It was left out of this list, so the splash window loaded nothing and showed
// as a white rectangle on a dark product (run 48762711168).
//
// updatelog.cjs is here for a harder reason: the shell's main.js requires it at line 472, it has been in
// this directory the whole time, and it was in neither this list nor the files allowlist in
// package.json.tmpl. So every package built through desktop-release.yml carried a main.js that could not
// load, and died before its window with "Cannot find module './updatelog.cjs'" - measured on FERRY 0.1.5,
// on the published .exe and the published .deb. A file the shell requires is not optional: if it is in
// the template it is copied, and if it is copied it is named in the allowlist.
/* THE COPIED SET, DERIVED. Relative requires out of main.js are the modules; SHELL_ASSETS are the files a require
   cannot name. A require that resolves to nothing in the template is refused here by name, before anything is
   copied - that is the failure this replaces a hand list to prevent. */
const SHELL_SOURCE = readFileSync(join(template, 'main.js'), 'utf8');
const DERIVED_MODULES = [...new Set([...SHELL_SOURCE.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)]
  .map((m) => m[1]).filter((id) => id.startsWith('.')).map((id) => id.replace(/^\.\//, '')))];
{
  const unresolved = DERIVED_MODULES.filter((f) => !existsSync(join(template, f)));
  if (unresolved.length) {
    console.error(`FAIL: the shell requires ${unresolved.map((f) => `'./${f}'`).join(', ')} and the template does not carry ${unresolved.length === 1 ? 'it' : 'them'}. A required module is not optional: it must exist beside main.js in the template, or the app dies before it paints - "Cannot find module './${unresolved[0]}'" on a person's machine, not on a runner.`);
    process.exit(1);
  }
}
/* A declared asset has to be named by something: the shell's own text for splash.html and preload.js, this file
   for the deb postinst it copies and electron-builder runs. An entry nothing names is a stale line, and a stale
   line is what a hand list becomes. */
{
  const named = [SHELL_SOURCE, readFileSync(new URL(import.meta.url), 'utf8')];
  for (const f of ['package.json.tmpl', 'splash.html', 'preload.js']) {
    if (existsSync(join(template, f))) named.push(readFileSync(join(template, f), 'utf8'));
  }
  const orphans = SHELL_ASSETS.filter((f) => existsSync(join(template, f)) && !named.some((t) => t.includes(f)));
  if (orphans.length) {
    console.error(`FAIL: ${orphans.join(', ')} is declared as part of the shell and nothing names ${orphans.length === 1 ? 'it' : 'them'} - not main.js, not package.json.tmpl, not this file. A declared file nothing uses is a stale entry, and a stale entry is how a list stops describing the program. Remove it from SHELL_ASSETS or name it where it is used.`);
    process.exit(1);
  }
}
// main.js is the program itself: nothing requires it, and it is copied because it is what the requires are read from.
const COPIED = ['main.js', ...DERIVED_MODULES, ...SHELL_ASSETS.filter((f) => existsSync(join(template, f)))];
for (const f of COPIED) {
  copyFileSync(join(template, f), join(out, f));
}

/* THE OPENING SCREEN CARRIES ITS OWN BACKGROUND, BAKED HERE RATHER THAN AT LAUNCH.
 *
 * Until 2026-12-28 the shell wrote a copy of splash.html into userData on every launch and asked a renderer to
 * load it, because the background belongs to the product and the packaged file belongs to the shell. Measured on
 * the room's 1.5.322 cut (run 52199626895): the copy was written with writeFileSync, stat-ed successfully, and then
 * refused by the renderer twice - ERR_FAILED (-2) on the file path and again as an explicit file:// URL - so the
 * launch fell back to the packaged splash. A file that existed and a load that failed, for a reason the app cannot
 * see, on the screen a person sees first. A file that does not need to exist cannot fail to load, so the
 * background is baked into the package: one file, the product's colour, nothing written at launch.
 *
 * This runs for every product that uses this template, which is every desktop product in the fleet. */
{
  const p = join(out, 'splash.html');
  const bg = /^#[0-9a-fA-F]{6}$/.test(String(background)) ? background : '#05070f';
  let s = readFileSync(p, 'utf8');
  if (!s.includes('background: #05070f')) {
    console.error('FAIL: the template splash.html no longer carries the shell background #05070f, so this step cannot bake the product background into the package - and a splash that paints the shell colour on a product page is the defect this replaces.');
    process.exit(1);
  }
  s = s.split('background: #05070f').join('background: ' + bg);
  /* THE QUERY-STRING READER GOES WITH IT. It existed so a runtime copy could be handed the product's colour; with
   * the colour in the file there is nothing to hand over, and a script that reads a parameter nothing passes is a
   * line that reads as if something still does. */
  s = s.replace(/\n<script>[\s\S]*?<\/script>/, '\n');
  writeFileSync(p, s);
  if (!s.includes('background: ' + bg) || /<script>/.test(s)) {
    console.error('FAIL: the packaged splash.html does not carry ' + bg + ' with no script, so the opening screen this package would show is not the one this step wrote.');
    process.exit(1);
  }
  console.log('opening screen: the packaged splash carries ' + bg + ' and no launch writes a copy of it');
}

/* update-check.cjs is vendored, and a vendored copy is a copy that drifts. tools/desktop/shared/ holds the
 * one the products share; the shell carries a byte-identical copy so the packaged app resolves it beside
 * main.js. Compare the two here, by bytes, and refuse the package that carries a different policy than the
 * one the shared module says - a silent drift would ship an updater rule nobody edited on purpose. */
{
  const vendored = join(template, 'update-check.cjs');
  const shared = join(dirname(template), 'shared', 'update-check.cjs');
  if (existsSync(shared) && existsSync(vendored)) {
    const a = readFileSync(vendored), b = readFileSync(shared);
    if (!a.equals(b)) {
      console.log('FAIL: tools/desktop/shell/update-check.cjs differs from tools/desktop/shared/update-check.cjs. The shell carries a vendored copy of the shared policy; copy the shared file over the vendored one rather than editing it in place.');
      process.exit(1);
    }
  }
}

/* The list above is a list of files beside a program that requires them, and a list beside a program falls
 * behind - updatelog.cjs fell behind once (FERRY 0.1.5 died on "Cannot find module './updatelog.cjs'"), and
 * about.js fell behind again on 2026-12-16: main.js required it, the package did not carry it, and every
 * desktop package assembled after 14:43 died before it painted. Both were found by somebody running the
 * app, which is the most expensive place to find it.
 *
 * So the requires are read out of the shell and every relative one must be in the package. A require that
 * is neither shipped nor a node builtin is refused here, by name, before anything is assembled. */
const shellText = readFileSync(join(out, 'main.js'), 'utf8');
const BUILTINS = new Set(['electron', 'fs', 'path', 'https', 'http', 'crypto', 'child_process', 'url', 'os', 'util', 'events', 'stream', 'net', 'zlib', 'assert', 'querystring', 'buffer', 'worker_threads', 'module']);
const required = new Set();
for (const m of shellText.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)) {
  const id = m[1];
  if (id.startsWith('.')) required.add(id.replace(/^\.\//, ''));
  else if (!BUILTINS.has(id)) required.add(id);   // a bare package: electron-builder vendors it, so it is not ours to copy
}
const shipped = new Set(readdirSync(out));
const missing = [...required].filter((f) => !shipped.has(f) && !f.includes('/'));
if (missing.length) {
  console.log(`FAIL: the shell requires ${missing.map((f) => `'./${f}'`).join(', ')} and the package does not carry ${missing.length === 1 ? 'it' : 'them'}. A required module is not optional: add it to SHELL_FILES so it is copied, or the app dies before it paints - "Cannot find module './${missing[0]}'" on a person's machine, not on a runner.`);
  process.exit(1);
}
// Every value is set on the parsed object, never spliced into the template's text. The template is JSON
// whose placeholders are string values, so it parses as it stands; filling the strings afterwards and letting
// the serializer own the escaping means a path, a quote, a backslash or an Arabic product name is a value and
// cannot be a syntax error on any platform. The same lesson as the nsis include below, applied to all ten
// fields instead of the one that happened to break: Al-Hayat's assembly died on "Bad escaped character in
// JSON" because a Windows path was substituted into text (run 48781100614), and every other field was still
// text-spliced after that fix.
const PLACEHOLDERS = {
  __LANG__: lang,
  __SLUG__: slug,
  __PRODUCT__: product,
  __APPID__: appid,
  __VERSION__: version,
  __DESCRIPTION__: description,
  __AUTHOR__: credit || product,
  __AUTHOR_EMAIL__: authorEmail,
  __MAINTAINER__: maintainer,
  __COPYRIGHT__: credit ? `${credit} Technology Group` : product,
  __SITE__: homepage,
};
function fillPlaceholders(value) {
  if (typeof value === 'string') {
    let out = value;
    for (const [key, replacement] of Object.entries(PLACEHOLDERS)) out = out.split(key).join(String(replacement));
    return out;
  }
  if (Array.isArray(value)) return value.map(fillPlaceholders);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillPlaceholders(v)]));
  }
  return value;
}
let pkgJson;
try {
  pkgJson = fillPlaceholders(JSON.parse(readFileSync(join(template, 'package.json.tmpl'), 'utf8')));
} catch (err) {
  // The template is the only thing that can fail to parse now, so say which file and why rather than
  // letting a stack trace stand in for the reason.
  console.error(`FAIL: ${join(template, 'package.json.tmpl')} is not JSON, so no package can be assembled from it: ${err.message}`);
  process.exit(1);
}
/* THE ASAR ALLOWLIST IS GENERATED FROM THE SAME SET, so the two cannot disagree. It used to be a second hand list:
 * on 2026-12-23 page-cache.js was copied into the app directory and left out of build.files, so the asar carried a
 * main.js requiring a module it did not contain and the packaged-app check refused two legs of the cut four minutes
 * in (run 51239320235). The shell's entries are now written from COPIED; the product's entries (app-config.json,
 * renderer/**, icon.png) stay as the template writes them. A shell-shaped entry in the template that nothing copies
 * is refused rather than silently dropped, because that entry is a stale line claiming to ship something. */
{
  const allow = pkgJson.build && Array.isArray(pkgJson.build.files) ? pkgJson.build.files : null;
  if (allow) {
    // deb-after-install.sh is run by electron-builder as the deb's postinst; it is copied for that and is not packed.
    const packed = COPIED.filter((f) => f !== 'deb-after-install.sh');
    const shellShaped = (f) => !f.includes('/') && /\.(js|cjs|html|sh)$/.test(f);
    const stale = allow.filter((f) => shellShaped(f) && !packed.includes(f));
    if (stale.length) {
      console.error(`FAIL: package.json.tmpl's build.files names ${stale.join(', ')}, which the shell does not carry: no require asks for it and it is not a declared asset. A stale allowlist entry claims to ship a file that is not there; remove it, or make the shell use it.`);
      process.exit(1);
    }
    const product = allow.filter((f) => !packed.includes(f));
    pkgJson.build.files = [...packed, ...product];
  }
}
// A path is never spliced into JSON text. The first version of this substituted an absolute path into the
// template and on Windows its backslashes were invalid escapes, so assembly died with "Bad escaped
// character in JSON" (alhayat 2.6.14, run 48781100614) while the same code assembled fine on Linux, where
// the path has no backslashes. Set as a value here, the serializer owns the escaping and there is no
// platform on which a path can be a syntax error.
pkgJson.build.nsis = { ...(pkgJson.build.nsis || {}), include: 'build/installer-check.nsh' };
/* The deb's own after-install hook. Without it the package installs a chrome-sandbox the ordinary user
   cannot use, and the app does not start at all. */
pkgJson.build.deb = { ...(pkgJson.build.deb || {}), afterInstall: 'build/after-install.sh' };
if (winIcon) {
  // Named relative to the project, like the nsis include above, for the same reason: an absolute path
  // spliced into JSON text is a Windows escape sequence waiting to fail.
  pkgJson.build.win = { ...(pkgJson.build.win || {}), icon: 'build/icon.ico' };
}
/* A display name with a space in it must not become the executable's path. electron-builder names the
 * deb's install directory after the executable, so "Al-Hayat Room" installed to /opt/Al-Hayat Room and the
 * launch split at the space: 2026-12-15, room desktop 1.5.11, run 49597599033 - "LaunchProcess: failed to
 * execvp: /opt/Al-Hayat" and "zygote_host_impl_linux.cc(207) Check failed: . : Invalid argument (22)",
 * then "nothing drew a window in 20s". The deb installed cleanly; the app could not start.
 * The product name stays exactly as it is for the window, the menu entry, the installer and the file names
 * - only the executable, and the directory named after it, lose the space. A product whose name has no
 * space is assembled byte for byte as it was before this line existed. */
if (/\s/.test(product) && slug) {
  /* The executable name was not enough: measured 2026-12-15 on room desktop 1.5.15 (run 49603049039), the
   * binary became /opt/Al-Hayat Room/alhayat-room and the DIRECTORY was still named after productName, so
   * the launch still split at the space - "failed to execvp: /opt/Al-Hayat". app-builder names that
   * directory after the product, and the .desktop Exec line and the after-install hook are written from the
   * same value, so passing fpm a prefix would desynchronise the three. The product's packaged name becomes
   * the slug; the menu entry keeps the name a person reads, and the window title comes from the page. The
   * one thing that moves is Electron's own data directory, which is named after productName - said plainly
   * here because it is a real consequence, not a detail. File names are unaffected: artifactName is filled
   * with the display name at assemble time, not with ${productName}. */
  pkgJson.build.linux = { ...(pkgJson.build.linux || {}), executableName: slug };
  pkgJson.build.productName = slug;
  pkgJson.productName = slug;
  /* electron-builder 26.18 reads linux.desktop as a LinuxDesktopFile - { entry, desktopActions } with
   * additionalProperties false - so a flat Name here is refused as an invalid configuration object and
   * the linux leg dies before packaging: "configuration.linux.desktop should be one of these: null".
   * The Desktop Entry keys live under entry now; the menu entry still carries the name a person reads. */
  const desktopEntry = pkgJson.build.linux.desktop || {};
  pkgJson.build.linux.desktop = { ...desktopEntry, entry: { ...(desktopEntry.entry || {}), Name: product } };
}

if (pkgJson.author && !pkgJson.author.email) {
  // No address published, so no address written. electron-builder needs one for a .deb unless
  // build.linux.maintainer is set, which is the caller's decision to make, not a string to invent here.
  delete pkgJson.author.email;
}
/* A size ladder for Linux. linux.icon names ONE file, and electron-builder then installs one icon into
 * the package's hicolor tree - measured 2026-12-20 on the shipped debs: ten of eleven carried a single
 * 1024 or 512 PNG, so the menu scales one large image down to 16, and two packages carried no icon under
 * the name their .desktop entry asks for at all (CORTEX asked for "cortex" and shipped maskable-512.png;
 * IDENT asked for "sentrix-desktop" and shipped nothing). A DIRECTORY of <N>x<N>.png files is the shape
 * electron-builder installs every size from, under the executable name the entry looks up.
 * Written only when python3 and Pillow are both present - the same pair the site build already needs -
 * and the config is switched only when every file landed. Without them the package keeps the single
 * icon it has always had rather than pointing at a directory that is not there.
 * The 16 and 24 layers come from a second master when the product ships one: a file named
 * <master>-small.png beside the master. A detailed mark cannot be resized into 16px - Al-Hayat's hand
 * holding a torch out of an open book turns into a smudge at 24 and a blob at 16, measured 2026-12-20 -
 * so the small sizes get a simplified drawing of the same seal, and 32 and above keep the real one.
 * That is the same split Windows and macOS ship for their own icons. Without the sibling file the small
 * layers are the master's own downscale, and every other product is unaffected. */
const ICON_LADDER = [16, 24, 32, 48, 64, 128, 256, 512];
const ladderDir = join(out, 'build', 'icons');
let ladderOk = false;
try {
  mkdirSync(ladderDir, { recursive: true });
  const py = [
    'import sys',
    'from PIL import Image',
    'src, out = sys.argv[1], sys.argv[2]',
    'im = Image.open(src).convert("RGBA")',
    'small_src = src[:-4] + "-small.png" if src.lower().endswith(".png") else None',
    'small = None',
    'if small_src:',
    '    try:',
    '        small = Image.open(small_src).convert("RGBA")',
    '    except Exception:',
    '        small = None',
    'for n in [16,24,32,48,64,128,256,512]:',
    '    base = small if (small is not None and n <= 24) else im',
    '    piece = base.resize((n, n), Image.LANCZOS)',
    '    piece.save(out + "/%dx%d.png" % (n, n))',
  ].join('\n');
  const py2 = 'from PIL import Image, ImageFilter, ImageChops\n' + py;
  const r = spawnSync('python3', ['-c', py2, icon, ladderDir], { encoding: 'utf8' });
  ladderOk = r.status === 0 && ICON_LADDER.every((n) => existsSync(join(ladderDir, `${n}x${n}.png`)));
  if (!ladderOk) console.error(`note: no icon ladder written (${(r.stderr || '').trim().split('\n')[0] || 'python3 or Pillow missing'}); the package keeps its single icon`);
} catch (e) {
  ladderOk = false;
  console.error(`note: no icon ladder written (${e.message}); the package keeps its single icon`);
}
if (ladderOk) {
  pkgJson.build.linux = { ...(pkgJson.build.linux || {}), icon: 'build/icons' };
}
let pkgFinal = JSON.stringify(pkgJson, null, 1);
// The choke point, not each caller: every fact a package manager or a menu shows comes through here, so
// a product assembled with --credit none cannot carry a DATUM credit even if a template or a caller
// puts one back. This is the check that would have caught "Comment=Al-Hayat by DATUM." in the published
// 2.6.2 .deb, which nothing in this repository read.
// The sentinel must never reach a package. A caller that passes "none" and a template that writes it
// are two different places, and the word would ship as the maker's name if either changed; so the
// word is refused here rather than trusted to have been translated upstream.
{
  const shown = {
    description,
    author: credit || product,
    copyright: credit ? `${credit} Technology Group` : product,
    'author email': authorEmail,
  };
  for (const [field, value] of Object.entries(shown)) {
    if (/\bnone\b/i.test(String(value))) {
      console.error(`FAIL: the package's ${field} would read "${value}", which contains the word "none" - a sentinel reached the package instead of being absent. Pass no credit at all rather than the word.`);
      process.exit(1);
    }
  }
}
if (!credit && /DATUM/i.test(pkgFinal)) {
  const line = pkgFinal.split('\n').find((l) => /DATUM/i.test(l)) || '';
  console.error(`FAIL: this product is assembled with no credit, but its package.json still names DATUM: ${line.trim()}`);
  process.exit(1);
}
if (ENGINE_DIR || ENGINE_FILE) {
  // extraResources puts these beside app.asar instead of inside it, which is what process.resourcesPath reads.
  //
  // ENGINE_FILE WAS MISSING FROM THIS CONDITION UNTIL 2027-01-02, and the omission was invisible on every
  // platform that never checked: the file was copied into out/engine, the asar declared engine.entry
  // page-server.js, and extraResources was never written - so electron-builder shipped the declaration and
  // not the file. Al-Hayat's 2.6.27 linux leg caught it on the installed package: "the package declares
  // engine page-server.js and does not carry it: /opt/Al-Hayat/resources/engine/page-server.js is not on
  // disk". The single-file engine is the one Al-Hayat uses, so this is its own packaging defect and not a
  // fleet-wide one: no other caller declares engine_file.
  const pkgObj = JSON.parse(pkgFinal);
  pkgObj.build = pkgObj.build || {};
  // BOTH SHAPES SHIP BOTH DIRECTORIES. The first version of this fix gave a single-file engine only
  // {from: engine} and the 2.6.27 linux leg then said "it installed but never started its engine": the file was
  // in the package, and page-server.js resolves its page as ../page from resources/engine, which is
  // resources/page - a directory that was not shipped, so it threw at load and the window opened around nothing.
  // A page server without its page is the same defect one layer along.
  pkgObj.build.extraResources = [{ from: 'engine', to: 'engine' }, { from: 'page', to: 'page' }];
  pkgFinal = JSON.stringify(pkgObj, null, 1);
}
writeFileSync(join(out, 'package.json'), pkgFinal);

// site here is the same provenance value. main.js reads product, background and serveScheme and nothing
// else; the page it shows comes from ./renderer inside the package, so an unreachable address cannot
// change what the app displays.
/* THE PRODUCT'S OWN ACCENT, so the window bar's three dots can be three tones of it. He asked for the
   three buttons to be three colours close to each other, taken from the program's own palette, and picked
   the rule: the accent's hue with one 24-degree step either side, read from the inline start as hue+24,
   accent, hue-24. A product that declares nothing gets no accent here rather than a guessed one - the bar
   then says so in its log and keeps its fallback, and the omission is a finding rather than a silent colour. */
const ACCENT = String(arg('accent', false) || '').trim();
if (ACCENT && !/^#[0-9a-fA-F]{6}$/.test(ACCENT)) { console.error('FAIL: --accent is ' + JSON.stringify(ACCENT) + ', not #rrggbb'); process.exit(1); }
const CONFIG = { product, site, background, updateBase, slug, serveScheme: arg('serve-scheme', false) || '' };
/* THE PRODUCT'S OWN RELEASE, AS THE SECOND WITNESS FOR ITS UPDATE CHECK. The router's row can lag (measured
   2026-12-28: alhayat-room at 1.5.322 on the router while 1.5.326 was published), so a product that names its
   repository and tag prefix here gets a shell that can ask its own releases when the row is not newer than the
   build. Empty for every product that names neither, and then the package is byte for byte what it was. */
/* The witness is declared in tools/desktop/update-fallback.json, keyed by slug, rather than threaded through
   desktop-release.yml as two more dispatch inputs: that workflow's dispatch event already carries the maximum
   twenty-five inputs it is allowed, so a twenty-sixth makes every dispatch a 422 - measured on this very cut. */
let FB = null;
try { FB = JSON.parse(readFileSync(new URL('./update-fallback.json', import.meta.url), 'utf8')); } catch (e) { FB = null; }
const FB_ROW = (FB && FB[slug]) || null;
const FB_REPO = arg('update-fallback-repo', false) || (FB_ROW && FB_ROW.repo) || '';
const FB_TAG = arg('update-fallback-tag', false) || (FB_ROW && FB_ROW.tagPrefix) || '';
if (FB_REPO && FB_TAG) CONFIG.updateFallback = { repo: FB_REPO, tagPrefix: FB_TAG };
if (ACCENT) CONFIG.accent = ACCENT;
/* A PRODUCT THAT WANTS ITS PACKAGE TO CARRY A PAGE WHICH MOVES names its site here, and the shell then refreshes
   it at startup and caches a newer one for the next launch (tools/release/PAGE-CACHE.md). Empty for every
   product that does not, and then app-config.json is byte for byte what it was. */
const PAGE_CACHE_SITE = arg('page-cache', false) || '';
if (PAGE_CACHE_SITE) CONFIG.pageCache = { site: PAGE_CACHE_SITE, ttlHours: Number(arg('page-cache-ttl', false) || 6) };
if (ENGINE_DIR || ENGINE_FILE) {
  if (ENGINE_FILE) {
    /* The shared file, shipped as itself. Its own page resolution is ../page from resources/engine, which is where
       the page lands two lines down - the same layout FERRY's engine uses. */
    mkdirSync(join(out, 'engine'), { recursive: true });
    const base = ENGINE_FILE.split(/[\\/]/).pop();
    copyFileSync(ENGINE_FILE, join(out, 'engine', base));
    cpSync(renderer, join(out, 'page'), { recursive: true });
    CONFIG.engine = { entry: base, dir: 'engine' };
  } else {
    // The engine's own layout is kept: shipped at resources/engine with its page at resources/page, which is
    // exactly where ferry-server.js resolves it (PAGE is ../../page from node/ferry-server.js).
    cpSync(ENGINE_DIR, join(out, 'engine'), { recursive: true });
    cpSync(renderer, join(out, 'page'), { recursive: true });
    CONFIG.engine = { entry: ENGINE_ENTRY, dir: 'engine' };
  }
  if (ENGINE_PORT) CONFIG.engine.port = Number(ENGINE_PORT);
  const dataEnv = arg('engine-data-env', false) || '';
  if (dataEnv) {
    const [k, v] = dataEnv.split('=');
    if (!k || !v) { console.error('FAIL: --engine-data-env is ' + JSON.stringify(dataEnv) + ', not VAR=subdir'); process.exit(1); }
    CONFIG.engine.dataEnv = { name: k, subdir: v };
  }
}
writeFileSync(join(out, 'app-config.json'), JSON.stringify(CONFIG, null, 2));

cpSync(renderer, join(out, 'renderer'), { recursive: true });
// site is provenance, not a dependency: it records the address the shell was fetched from, so a package
// found in a year can be traced to the deploy that produced it. Nothing in the shell reads it to fetch
// anything - the window loads the copy inside the package - and this field must never become the thing
// that decides what the app shows. version.json and app-config.json are the two places it appears.
copyFileSync(icon, join(out, 'icon.png'));
copyFileSync(icon, join(out, 'build', 'icon.png'));
if (winIcon) copyFileSync(winIcon, join(out, 'build', 'icon.ico'));

const files = readFileSync(join(out, 'renderer', 'index.html'), 'utf8');
const meta = /<meta name="build" content="([^"]*)"/.exec(files);

/* THE COMMIT IN THIS DOCUMENT IS THE ONE THE PACKAGE WAS BUILT FROM, NOT THE ONE THE DISPATCH CAME FROM.
   It was process.env.GITHUB_SHA, which is the dispatch's commit, and the two agree only when the dispatch
   happens to name the same commit as the tree the leg resolved - which is exactly the case where nobody
   looks. Measured 2026-12-27: PRISM 1.0.156's package named source_commit 94e9c141 while its tag named
   1521dadc and its web tag named 5e0877de, three values and none equal; the leg already exports BUILT_SHA
   from its own HEAD for the build-identity files, and this document was the one place that ignored it.
   source_commit is written under that name as well as the old `commit`, because a reader looking for either
   finds the same fact rather than a field that means something else. build is the shell the PACKAGED page
   carries, so the id can be tested against this document without opening the page. */
const BUILT_COMMIT = process.env.BUILT_SHA || process.env.GITHUB_SHA || '';
writeFileSync(join(out, 'renderer', 'version.json'), JSON.stringify({
  product,
  version,
  site,
  /* A PLACEHOLDER THAT READS LIKE A VALUE IS WORSE THAN AN ABSENCE. This field used to print "unstamped"
     when the page carried no meta, which a reader takes as a state of the shell rather than as "this package
     cannot say what it wraps". It says so in words instead, and desktop-release.yml refuses a package whose
     page carries no id before it ever gets here - so this sentence is what a hand-assembled directory shows,
     not what a cut ships. */
  build: (meta && meta[1] && meta[1] !== 'unstamped') ? meta[1]
    : 'unreadable: the packaged page carries no build id - it is empty or the placeholder "unstamped" - so this package cannot say which shell it wraps',
  /* THE SAME RULE AS build, FOR THE SAME REASON: an empty commit in a document that exists to name
     provenance reads as "this build has no commit" rather than "nothing recorded one". A leg always exports
     BUILT_SHA - desktop-release.yml refuses to write its build record without it - so this sentence is what
     a hand-assembled directory shows, not what a cut ships. */
  source_commit: BUILT_COMMIT || 'unreadable: no commit was recorded for this build, so this document cannot say which tree it came from',
  commit: BUILT_COMMIT || 'unreadable: no commit was recorded for this build, so this document cannot say which tree it came from',
  builtAt: new Date().toISOString()
}, null, 1));
console.log(`assembled ${product} ${version} from ${site}`);
console.log(`  homepage    ${homepage}`);
console.log(`  app id      ${appid}`);
console.log(`  icon        ${icon}`);
console.log(`  shell build ${meta ? meta[1] : 'the page carries no build meta'}`);
console.log(`  renderer    ${renderer}`);
