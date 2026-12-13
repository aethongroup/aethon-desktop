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

const args = process.argv.slice(2);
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
let productVersion = '';
try { productVersion = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || ''; } catch (e) { /* reported below */ }
if (!/^\d+\.\d+\.\d+$/.test(productVersion)) {
  console.error(`FAIL [lucid-stamp]: ${pkgPath} carries no x.y.z version (read ${JSON.stringify(productVersion)}), so /version.json would publish none`);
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
if (/^\d+\.\d+\.\d+$/.test(declared) && declared !== productVersion) {
  if (!allowDivergence) {
    console.error(`FAIL [lucid-stamp]: ${declaredPath} says ${declared} and ${pkgPath} says ${productVersion}. ` +
      `The package is the authority - it is the file the desktop and Android builds are held to and the one this stamp reads - ` +
      `so the label in ${declaredPath} is not what any user will see. Make them agree before deploying: cut the payload at the ` +
      `version you mean (it bumps the package), or correct the label. Refusing rather than overwriting, because overwriting is ` +
      `how ${declared} reached nobody. Pass --allow-version-divergence only to stamp a tree whose label is deliberately ahead.`);
    process.exit(1);
  }
  console.error(`NOTE [lucid-stamp]: --allow-version-divergence: ${declaredPath} says ${declared}, ${pkgPath} says ${productVersion}; writing ${productVersion} over it as asked`);
}
const versionJson = JSON.stringify({ product: 'lucid', version: productVersion, build, web: build }, null, 2) + '\n';
fs.writeFileSync(path.join(dir, 'version.json'), versionJson);
const versionReread = JSON.parse(fs.readFileSync(path.join(dir, 'version.json'), 'utf8'));
if (versionReread.build !== build || versionReread.version !== productVersion) {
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
console.log(`stamped ${build} (from the commit, not from a number in the tree): ${found.join(' ')}, ${bumped} asset reference(s) cache-busted to v${num}, version.json carries ${productVersion}`);
