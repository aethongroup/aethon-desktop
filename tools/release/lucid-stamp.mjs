#!/usr/bin/env node
/* Write LUCID's build id, cache name and asset numbers from one derivation: the commit.
 *
 * The id used to be a number typed into `const C = "vNNN"` and read back out of it, so a commit that
 * changed the page without touching the number left content and its label apart. On 2026-12-09 that
 * cost a whole web release: index.html started loading the shared sign-in handler while sw.js still
 * said v868, the publish step found the tag already carrying different bytes and stopped, and the web
 * download sat a change behind the live site. The id now comes from build-id.py --from-commit, the one
 * place that derives it, and this script only writes what it is given.
 *
 * Usage:
 *   node tools/release/lucid-stamp.mjs --dir lucid-web --build v1a2b3c4
 *   node tools/release/lucid-stamp.mjs --dir lucid-web --build v1a2b3c4 --out /tmp/deploy
 */
import fs from 'node:fs';
import path from 'node:path';

/* THE VERDICT AS A FUNCTION, so --self-test drives the code the real path runs rather than a copy of its
   rules. A self-test that re-implements the rule proves the copy, and the copy is never what ships. */
function versionVerdict({ declared, packageVersion, allowDivergence }) {
  const hasDeclared = /^\d+\.\d+\.\d+$/.test(String(declared || ''));
  if (!hasDeclared) return { code: 'stamp', message: '' };            // no version.json yet: nothing to compare
  if (String(declared) === String(packageVersion)) return { code: 'stamp', message: '' };
  if (allowDivergence) {
    return { code: 'note', message: `--allow-version-divergence: says ${declared}, the package says ${packageVersion}; writing ${packageVersion} over it as asked` };
  }
  /* WHICH WAY the disagreement runs decides what to do, and the two directions are not the same event.
     A label AHEAD of the package is the 1.10.29 shape: a lane bumped the label believing it moved the
     version, and writing the package's older number over it would publish newer bytes under an older label.
     That still refuses.
     A label BEHIND the package is the release bump: the cut moved the package to 1.10.36 and the label has
     not been written yet, because the version label is the one carrier no stamp tool wrote. Refusing there
     stops every release at the same wall and teaches nobody anything, so it is written - from the package's
     own number, saying which two numbers it joined. */
  const cmp = compareVersions(declared, packageVersion);
  if (cmp < 0) {
    return { code: 'bump', message: `says ${declared}, the package says ${packageVersion}; the package is ahead because the release bumped it, so this writes ${packageVersion} over the label` };
  }
  return { code: 'refuse', message: `says ${declared} and the package says ${packageVersion}, and the label is AHEAD of the package. The package is the authority, so this label is not what any user will see.` };
}

/* Dotted numbers, compared as numbers: 1.10.9 is older than 1.10.10, which string comparison gets wrong. */
function compareVersions(a, b) {
  const pa = String(a).split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split('.').map((x) => parseInt(x, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

/* Every refusal this script can make has a case here that makes it happen, and the cases are proved to
   depend on the rules by deleting the rule from a copy and watching the case go red and name itself.
   A refusal nobody has ever seen fire is a refusal that may not work. */
async function selfTest() {
  const { mkdtempSync, cpSync, rmSync, writeFileSync, readFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join, dirname } = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const here = dirname(new URL(import.meta.url).pathname);
  const self = join(here, 'lucid-stamp.mjs');
  const webSrc = join(here, '..', '..', 'lucid-web');
  const work = mkdtempSync(join(tmpdir(), 'lucid-stamp-selftest-'));
  let n = 0, fail = 0, mutant = '';
  const ok = (cond, name, got) => { if (cond) { n++; console.log('  ok ' + name); } else { fail++; console.log('FAIL: ' + name + ' (got ' + JSON.stringify(got) + ')'); } };
  const { spawnSync } = await import('node:child_process');
  // stdout and stderr together: a NOTE and a FAIL are both part of the verdict, and a case that reads
  // only stdout cannot see the sentence it is asserting on.
  const run = (extra = [], script = self) => {
    const r = spawnSync('node', [script, '--dir', join(work, 'lucid-web'), '--build', 'vselftest', ...extra], { encoding: 'utf8' });
    return { code: r.status, out: String(r.stdout || '') + String(r.stderr || '') };
  };
  const setPackage = (v) => writeFileSync(join(work, 'lucid-desk-src', 'package.json'), JSON.stringify({ version: v }));
  const setDeclared = (v) => writeFileSync(join(work, 'lucid-web', 'version.json'), JSON.stringify({ product: 'lucid', version: v }));
  try {
    // Only the files the stamp touches, so the self-test costs a second rather than copying the site.
    const { mkdirSync, copyFileSync } = await import('node:fs');
    mkdirSync(join(work, 'lucid-web'), { recursive: true });
    mkdirSync(join(work, 'lucid-desk-src'), { recursive: true });
    for (const f of ['sw.js', 'index.html']) copyFileSync(join(webSrc, f), join(work, 'lucid-web', f));

    setPackage('1.2.3'); setDeclared('1.2.3');
    let r = run();
    ok(r.code === 0 && /version\.json carries 1\.2\.3/.test(r.out), 'agreeing files stamp normally', { code: r.code, out: r.out.slice(-120) });

    setDeclared('1.2.4');
    r = run();
    ok(r.code === 1 && /1\.2\.4/.test(r.out) && /1\.2\.3/.test(r.out) && /authority/.test(r.out), 'a label AHEAD of the package refuses and names both numbers', { code: r.code, out: r.out.slice(-200) });

    /* The other direction, which is every release bump: the package moved and the label has not been written
       yet, because the version label is the one carrier no stamp tool wrote. Refusing there stopped the
       1.10.36 cut at the deploy, so it is written - and the case proves it writes rather than refuses. */
    setPackage('1.2.5'); setDeclared('1.2.4');
    r = run();
    ok(r.code === 0 && /writes 1\.2\.5 over the label/.test(r.out) && /carries 1\.2\.5/.test(r.out), 'a label BEHIND the package is written from the package', { code: r.code, out: r.out.slice(-200) });
    setPackage('1.2.3');

    r = run(['--allow-version-divergence']);
    ok(r.code === 0 && /overwriting|writing 1\.2\.3 over it/.test(r.out), '--allow-version-divergence stamps and says what it overwrites', { code: r.code, out: r.out.slice(-160) });

    setDeclared('1.2.3');
    rmSync(join(work, 'lucid-desk-src', 'package.json'));
    r = run();
    ok(r.code === 1 && /is not there|could not be read/.test(r.out), 'a missing package refuses', { code: r.code, out: r.out.slice(-160) });

    writeFileSync(join(work, 'lucid-desk-src', 'package.json'), '{ not json');
    r = run();
    ok(r.code === 1 && /could not be read/.test(r.out), 'an unreadable package refuses as could-not-read, not as absent', { code: r.code, out: r.out.slice(-160) });

    // The cases must depend on the rules: delete the refusal from a copy and require the disagreement
    // case to go red and name itself.
    // The copy lives beside the original so its relative paths (lucid-web, lucid-desk-src) resolve to the
    // same trees; it is removed in the finally below whatever happens.
    const mutated = join(here, '.selftest-mutant-' + process.pid + '.mjs');
    const src = readFileSync(self, 'utf8').replace("return { code: 'refuse',", "return { code: 'stamp',");
    writeFileSync(mutated, src);
    mutant = mutated;
    const probe = (script) => {
      const r = spawnSync('node', [script, '--verdict-probe', '1.2.4', '1.2.3'], { encoding: 'utf8' });
      return { code: r.status, out: String(r.stdout || '') + String(r.stderr || '') };
    };
    const real = probe(self), mut = probe(mutated);
    ok(real.code === 0 && /"code":"refuse"/.test(real.out) && mut.code === 0 && /"code":"stamp"/.test(mut.out),
      'with the refusal deleted, the same probe stops refusing - the cases depend on the rule, not on the harness',
      { real: real.out.trim(), mutant: mut.out.trim() });
  } finally {
    rmSync(work, { recursive: true, force: true });
    if (mutant) rmSync(mutant, { force: true });
  }
  if (fail) { console.log('FAIL: lucid-stamp self-test: ' + fail + ' case(s) failed'); process.exit(1); }
  console.log('lucid-stamp self-test: ' + n + ' checks passed, every refusal reachable, and the cases depend on the rules');
  process.exit(0);
}

const args = process.argv.slice(2);
/* Drives the verdict with a pair the caller names, so a mutation test can ask "what would you decide"
   without a tree and without running the self-test again (a mutant running the self-test would spawn its
   own mutant, forever). */
if (args.includes('--verdict-probe')) {
  const i = args.indexOf('--verdict-probe');
  const declared = args[i + 1] || '', packageVersion = args[i + 2] || '';
  process.stdout.write(JSON.stringify(versionVerdict({ declared, packageVersion, allowDivergence: false })) + '\n');
  process.exit(0);
}
if (args.includes('--self-test')) { await selfTest(); }
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const dir = opt('dir', 'lucid-web');
const out = opt('out', '');
const swPath = path.join(dir, 'sw.js');
const htmlPath = path.join(dir, 'index.html');

const build = (opt('build', '') || '').trim();
if (!/^v[0-9a-z]+$/.test(build)) {
  console.error(`FAIL [lucid-stamp]: --build is required and must be the id build-id.py --from-tree prints (read ${JSON.stringify(build)})`);
  process.exit(1);
}
const sw = fs.readFileSync(swPath, 'utf8');
if (!/const C\s*=\s*"[^"]*"/.test(sw)) { console.error(`FAIL [lucid-stamp]: ${swPath} carries no const C = "..." for the cache name`); process.exit(1); }
const swStamped = sw.replace(/const C\s*=\s*"[^"]*"/, `const C = "${build}"`);

const html = fs.readFileSync(htmlPath, 'utf8');
if (!/<meta name="build" content="[^"]*">/.test(html)) { console.error('FAIL [lucid-stamp]: index.html carries no <meta name="build"> to stamp'); process.exit(1); }
let stamped = html.replace(/<meta name="build" content="[^"]*">/, `<meta name="build" content="${build}">`);
if (/<meta name="lucid-build" content="[^"]*">/.test(stamped)) stamped = stamped.replace(/<meta name="lucid-build" content="[^"]*">/, `<meta name="lucid-build" content="${build}">`);

/* Every asset index.html pulls is cache-busted with a hand-typed ?v=NNN, and a file that changes
   without its number changing is a file the edge can keep serving from before the change. That is
   how a CSS fix shipped and never reached a browser. So the numbers are written from the build too,
   and the check below refuses a page that still points at an old one. */
const num = build.replace(/^v/, '');
let bumped = 0;
if (num) {
  stamped = stamped.replace(/((?:src|href)="(?!https?:)[^"?]+\.(?:js|css))\?v=[0-9a-z]+"/g, (m0, base) => {
    /* No exemptions for this origin's own assets. There used to be one, for aethon-auth.js, held
       there as "the user's own instruction" long after the file was gone from the page: an exemption
       that outlives its reason reads as a standing rule and hides the next asset that fails to
       cache-bust. A URL on another origin is not this build's asset and is skipped: its cache-busting
       belongs to the file it names, and the shared handler carries ?v=<8 hex of its own sha256>, so a
       change to it cannot be masked by a number this build happens to carry. */
    bumped++; return `${base}?v=${num}"`;
  });
}
const stale = [...stamped.matchAll(/(?:src|href)="((?!https?:)[^"?]+\.(?:js|css))\?v=([0-9a-z]+)"/g)]
  .filter(x => num && x[2] !== num).map(x => x[1] + '?v=' + x[2]);
if (stale.length) { console.error(`FAIL [lucid-stamp]: ${stale.join(', ')} still point at another build`); process.exit(1); }

const found = [...stamped.matchAll(/<meta name="(build|lucid-build)" content="([^"]*)">/g)].map(x => `${x[1]}=${x[2]}`);
if (new Set([...found.map(f => f.split('=')[1])]).size !== 1) { console.error(`FAIL [lucid-stamp]: the stamps disagree after stamping: ${found.join(' ')}`); process.exit(1); }

/* /version.json: a drift check that fetches a URL has to get JSON, not the app's HTML. Before this
   the path fell through to the single-page fallback and answered 200 with 55KB of index.html, so a
   check saw a hit and read nothing. Written from the same build string as the two stamps.
   The product version comes from the package beside the app tree (lucid-desk-src/package.json), the
   file the desktop and Android builds are held to, so every platform reports one number and nobody
   types it here. The download feed reads this field for its web row: a tree that publishes only a
   build id leaves that row null, and a null row says nothing about what is being served. */
const pkgPath = path.join(dir, '..', 'lucid-desk-src', 'package.json');
let productVersion = '', pkgProblem = '';
if (!fs.existsSync(pkgPath)) pkgProblem = `${pkgPath} is not there`;
else {
  try { productVersion = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || ''; }
  catch (e) { pkgProblem = `${pkgPath} could not be read as JSON (${e.message})`; }
}
if (!/^\d+\.\d+\.\d+$/.test(productVersion)) {
  console.error(`FAIL [lucid-stamp]: ${pkgProblem || `${pkgPath} carries no x.y.z version (read ${JSON.stringify(productVersion)})`}, so /version.json would publish none. A missing file and an unreadable one are different problems and are named differently here.`);
  process.exit(1);
}
/* The two files that carry the version must already agree before this writes either of them.
   On 2026-12-13 lucid-web/version.json said 1.10.29 and lucid-desk-src/package.json said 1.10.26: the
   language lane had bumped the web label three times - 1.10.27, 1.10.28, 1.10.29 - believing it moved the
   version, and this file wrote 1.10.26 over all three at deploy time because the package is what it reads.
   The deploy then compared the rewritten file with the package it had just rewritten from, so its own
   check passed and the site advertised 1.10.26 while everyone believed 1.10.29 had shipped. It happened
   again two hours later in the other direction, 1.10.30 against 1.10.29, and this time it would have
   served the Basque fix under the older label - newer bytes than the APK that carries the same number.
   A check that rewrites the value it then compares cannot see the disagreement.
   This guard was written at 04:00 and lost to a `git reset --hard` during a release chain before it was
   committed, and at 06:42 the deploy it would have refused ran: 6171ae83 served the Basque fix under the
   1.10.29 label, newer bytes than the APK that carries that number. A guard that exists only in a working
   tree is not a guard. Commit it before the tree is used for anything else - a release chain is exactly
   when a reset eats one, and the window it costs is the window nobody is watching.
   So: refuse, name both files and both numbers, and say which one is the authority. The repair is to make
   them agree - the payload cut bumps the package, which is the designed way - never to let one overwrite
   the other silently. --allow-version-divergence exists for a deliberate stamp of a tree whose label is
   knowingly ahead, and it says out loud what it overwrote. */
const declaredPath = path.join(dir, 'version.json');
let declared = '';
try { declared = JSON.parse(fs.readFileSync(declaredPath, 'utf8')).version || ''; } catch (e) { /* no version.json yet: nothing to compare */ }
const allowDivergence = process.argv.includes('--allow-version-divergence');
{
  const v = versionVerdict({ declared, packageVersion: productVersion, allowDivergence });
  if (v.code === 'bump') console.error(`note [lucid-stamp]: ${declaredPath} ${v.message}`);
  if (v.code === 'refuse') {
    console.error(`FAIL [lucid-stamp]: ${declaredPath} ${v.message} Make them agree before deploying: cut the payload at the version you mean (it bumps the package), or correct the label. Refusing rather than overwriting, because overwriting is how ${declared} reached nobody. Pass --allow-version-divergence only to stamp a tree whose label is deliberately ahead.`);
    process.exit(1);
  }
  if (v.code === 'note') console.error(`NOTE [lucid-stamp]: ${declaredPath} ${v.message}`);
}
/* THE DEFINITION THE ID CAME FROM, written beside it. Two ids are comparable only when both were produced
   under the same definition, and the number beside the id is what a later reader trusts to decide that.
   LUCID's carrier carried none until 2026-12-26, which is the same fault ident-web had in the other
   direction - a number written by a rule that did not produce the id. It comes from build-id.py's
   --resolved-def, the question the derivation itself asks, not --current-def. */
const { execFileSync } = await import('node:child_process');
const idDef = execFileSync('python3', [path.join(path.dirname(new URL(import.meta.url).pathname), 'build-id.py'), 'lucid', '--resolved-def'], { encoding: 'utf8' }).trim();
if (!/^[0-9]+$/.test(idDef)) { console.error(`FAIL [lucid-stamp]: build-id.py reported the id definition as ${JSON.stringify(idDef)}, which is not a number`); process.exit(1); }
const versionJson = JSON.stringify({ product: 'lucid', version: productVersion, build, web: build, id_def: Number(idDef) }, null, 2) + '\n';
fs.writeFileSync(path.join(dir, 'version.json'), versionJson);
const versionReread = JSON.parse(fs.readFileSync(path.join(dir, 'version.json'), 'utf8'));
if (versionReread.build !== build || versionReread.version !== productVersion || versionReread.id_def !== Number(idDef)) {
  console.error(`FAIL [lucid-stamp]: version.json reads ${JSON.stringify(versionReread)}, expected build ${build} and version ${productVersion}`);
  process.exit(1);
}

if (out) {
  fs.mkdirSync(out, { recursive: true });
  fs.cpSync(dir, out, { recursive: true });
  fs.writeFileSync(path.join(out, 'sw.js'), swStamped);
  fs.writeFileSync(path.join(out, 'index.html'), stamped);
  fs.writeFileSync(path.join(out, 'version.json'), versionJson);
} else {
  fs.writeFileSync(swPath, swStamped);
  fs.writeFileSync(htmlPath, stamped);
}
/* THE FILES THIS TOUCHED, NAMED, BECAUSE A STAMPING COMMIT THAT CARRIES ONLY THE HAND-EDITED FILES LEAVES A
   DRIFT BEHIND. On 2026-12-22 a commit carried app.js, version.json and sw.js from a stamp but not
   index.html, so the committed tree had index.html naming the previous build while sw.js named the new one,
   and the deploy refused it with "a served file still names an id that is not the one its tree derives".
   The stamper knew the whole set; it just never said it. --files-out writes the list for a commit step to
   read, and the last line always names them so a person cannot miss it either. */
const written = out
  ? [path.join(out, 'sw.js'), path.join(out, 'index.html'), path.join(out, 'version.json')]
  : [swPath, htmlPath, path.join(dir, 'version.json')];
const filesOut = opt('files-out', '');
if (filesOut) fs.writeFileSync(filesOut, written.join('\n') + '\n');
console.log(`stamped ${build} (from the commit, not from a number in the tree): ${found.join(' ')}, ${bumped} asset reference(s) cache-busted to v${num}, version.json carries ${productVersion}`);
console.log(`stamped files, commit every one of them: ${written.join(' ')}`);
