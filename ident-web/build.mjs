#!/usr/bin/env node
/* Build the static web tree for the IDENT console, from the console the Worker already serves.
 *
 * Why a generator instead of a hand-written copy of the page: the console is one 378 KB HTML document that
 * lives in ident-console/src/063-console_default.mjs as a template literal, and it is the thing the Worker
 * answers `/` with. A second copy of that page in a second tree is the drift this repository keeps paying
 * for (see ident-console/README.md, and eon-web-recover.py beside it): the copy that nobody deploys is
 * always the one that looks right. So the web tree is *derived* from the console, and `--check` fails when
 * the committed tree is not what this script produces from the console at HEAD. A page change that forgets
 * to rebuild is a red run, not a site that disagrees with its own source.
 *
 * What is derived, and from where:
 *   index.html            ident-console/src/063-console_default.mjs  (the served page, byte for byte)
 *   manifest.webmanifest  ident-console/src/113-MANIFEST.mjs        (the Worker's own manifest)
 *   icon-192/512/maskable/apple-touch-icon.png
 *                         ident-console/src/111-ICONS.mjs           (the Worker's own icons, base64)
 *   version.json          build-id.py and sentrix-desk-src/package.json
 *   sw.js                written here                               (a static-host service worker)
 *
 * What is NOT derived, and why: config.js, _worker.js, _headers and README.md are the tree's own host
 * surface - the API base, the same-origin proxy, the cache rules. They are hand-written files in this
 * directory, they are part of the tree's bytes, and this script leaves them alone.
 *
 * The two edits the page needs to be a static tree rather than a Worker's response:
 *   1. its <meta name="build"> carries the console's own id ("ident-console/<commit>/<hash>"), which says
 *      nothing about this tree's bytes. It is rewritten to this tree's build id, which is the stamp every
 *      other web tree in this repository carries (tools/release/web-tree-stamp.mjs reads it back).
 *   2. the page's API calls are root-relative ("/api/auth-status"), which is correct when the page and the
 *      API share an origin and wrong the moment they do not. A small script in <head> installs the API base
 *      before the app runs, so the same bytes can be pointed at another Worker without a rebuild. See
 *      config.js for the knob and _worker.js for the origin they share by default.
 *
 * Usage:
 *   node ident-web/build.mjs            write the tree
 *   node ident-web/build.mjs --check    fail (exit 1) if the committed tree is not what this produces
 *
 * The page, cache and version document are stamped from this build's own staged output. The same
 * build-id.py and tracked-file list are used by the deploy guard. --check stages privately and never
 * changes the checkout. Source commit and deployment time are deployment metadata, not local build ids.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { productIcons } from '../tools/brand/icon-set.mjs';

/* fileURLToPath, not URL.pathname: on Windows pathname is "/D:/a/..." and joining it produced
 * "D:\D:\a\...", which is why --check could not run there at all (measured 2026-12-14, run 49264924499). */
const here = dirname(fileURLToPath(new URL(import.meta.url)));
const repo = dirname(here);
const check = process.argv.includes('--check');

/* --- reading the console --------------------------------------------------- */

const consoleDir = join(repo, 'ident-console', 'src');
const src = (name) => readFileSync(join(consoleDir, name), 'utf8');

/* The page is a template literal. It is read by scanning to the matching backtick rather than by taking
 * the rest of the file, because the page contains escaped backticks of its own (the graph SVG path and the
 * curl snippet it shows people) and a naive slice would cut at the first one. Escapes are left to the JS
 * engine: the literal is evaluated, not unescaped by hand, so the string is exactly what the Worker serves.
 */
function templateLiteral(text, name) {
  const pre = text.match(/^\s*var\s+\w+\s*=\s*/);
  if (!pre) throw new Error(`${name}: expected a "var <name> =" declaration to start the file`);
  const start = text.indexOf('`', pre[0].length);
  if (start < 0) throw new Error(`${name}: no template literal`);
  let i = start + 1;
  let closed = true;
  while (i < text.length) {
    const c = text[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '`') break;
    i += 1;
  }
  if (i >= text.length) {
    /* Measured at HEAD 5b42cbb: 063-console_default.mjs ends at "</html>" with no closing backtick. The
     * split that produced src/ dropped the literal's terminator, so the file is not valid JS on its own and
     * the join build.mjs makes is only valid because nothing follows it. This is a fact about the tree, not
     * something to paper over silently: the literal is closed here, the page that comes out is compared
     * against what the Worker serves, and the finding belongs in a report rather than in a comment nobody
     * reads. */
    closed = false;
    if (!/<\/html>\s*$/.test(text)) throw new Error(`${name}: the template literal is never closed and the file does not end at </html>, so this is not the known dropped terminator`);
  }
  const literal = text.slice(start, closed ? i + 1 : text.length) + (closed ? '' : '`');
  return new Function('return ' + literal)();
}

/* The manifest and the icons are plain declarations; evaluated the same way, for the same reason. */
function declaration(text, name, what) {
  const fn = new Function(text + `\nreturn typeof ${what} === 'undefined' ? null : ${what};`);
  const value = fn();
  if (value == null) throw new Error(`${name}: ${what} is not declared`);
  return value;
}

/* Where the manifest and the icons live moved: the split that produced src/ put the manifest in
   065-MANIFEST.mjs (it was 113-MANIFEST.mjs) and the icons at the END of 063-console_default.mjs as a
   second top-level declaration (they were 111-ICONS.mjs). This script kept reading the old names and
   died on ENOENT, which is why the --check that is supposed to make a stale tree a red run had never
   run green either. The icons are sliced out rather than the whole file evaluated, because 063 is not
   valid JS on its own: the console literal in it has no closing backtick. */
function declarationFrom(text, marker, name, what) {
  const at = text.indexOf(marker);
  if (at < 0) throw new Error(`${name}: no "${marker}" declaration, so ${what} cannot be read`);
  return declaration(text.slice(at), name, what);
}

const page = templateLiteral(src('063-console_default.mjs'), '063-console_default.mjs');
const manifest = declaration(src('065-MANIFEST.mjs'), '065-MANIFEST.mjs', 'MANIFEST');
/* The icons come from the brand set, not from a copy inside the console's sources. They were sliced out of
   063-console_default.mjs's `var ICONS` until 2026-12-22, when that copy was found still carrying the plated
   mark the brand set had already replaced: this tree was being written from the stale copy, and the console
   served from it too. tools/brand/icon-set.mjs reads brand/icons/sentrix, the same master the icons checker
   judges every shipped icon against, and derives the 180 from the 512. */
const icons = productIcons('sentrix', join(here, '..'));

/* --- the product's number, and this tree's stamp ---------------------------- */

const versionAuthority = join(repo, 'sentrix-desk-src', 'package.json');
const treeVersion = JSON.parse(readFileSync(versionAuthority, 'utf8')).version;
if (typeof treeVersion !== 'string' || !treeVersion) throw new Error('sentrix-desk-src/package.json carries no version, so version.json has nothing true to say');

/* The version is the desk package's, because that is the number the id is derived from.
 *
 * On 2026-12-21 this briefly read the newest published release instead, so a pre-bump for the next cut
 * would not block a deploy. That was wrong for a reason worth keeping written down: build-id.py reads the
 * version for a definition-4 id from sentrix-desk-src/package.json, so a tree stamped 2.2.75 by a rule of
 * its own derived v453bd65 (the package's 2.2.77) while sw.js and version.json said vca193dd - new bytes
 * under a label the derivation did not agree with, which is the one thing the cache name exists to prevent.
 * A label that disagrees with its own id is worse than a label that is ahead of the cut. Moving the source
 * of the version is a change to build-id.py's own order, and that is a decision about every product.
 */
const productVersion = treeVersion;
/* THE SCRATCH ID CARRIES THIS TREE'S WIDTH, BECAUSE THE DERIVATION READS THE WIDTH FROM ITS CARRIERS.
 * build-id.py takes the id's width from the ids the tree's own carriers hold, so the staged tree it derives
 * from has to carry the same width the real one does. It carried a seven-hex constant, so the stage's only
 * id-shaped token was seven wide, the derivation emitted a seven-hex id, and the shape check refused its own
 * derivation with "build-id.py returned an invalid identity" - which is what generated-copies-refuses.test.sh
 * read, on a clean tree, as "the rule refuses a clean tree". The width comes from the id this tree already
 * carries; a tree that has never been stamped has none, and there the declared default is used and said out
 * loud, because an id derived at a width nothing carried is an id nobody can check.
 * The VALUE does not matter and the width does: every id-shaped token is blanked out of the hash, so a
 * placeholder of the tree's width derives exactly what the committed carriers derive. */
const declaredHexForScratch = Number(JSON.parse(readFileSync(join(here, '..', 'tools', 'release', 'content-id.json'), 'utf8')).hex);
let treeIdForScratch = '';
try { treeIdForScratch = String(JSON.parse(readFileSync(join(here, 'version.json'), 'utf8')).build || ''); } catch { /* first stamp: nothing to read */ }
const treeWidthForScratch = /^v[0-9a-f]{7,64}$/.test(treeIdForScratch) ? treeIdForScratch.length - 1 : null;
if (treeWidthForScratch === null && !(Number.isInteger(declaredHexForScratch) && declaredHexForScratch >= 7)) {
  throw new Error('this tree carries no id and tools/release/content-id.json declares no usable width, so the scratch id has no width to take');
}
if (treeWidthForScratch === null) {
  console.log(`note: ident-web carries no id of its own, so the scratch id is ${declaredHexForScratch} hex - the declared default - because nothing in the tree carried a width to read`);
}
const scratchId = 'v' + '0'.repeat(treeWidthForScratch ?? declaredHexForScratch);

/* --- the page, with its two edits ------------------------------------------- */

const apiBaseScript = `<script src="./config.js"></script><script src="./catalog.js"></script>
<script>
/* The API base, installed before the app runs.
 *
 * The console calls its API with root-relative paths ("/api/auth-status"), which is right when the page and
 * the API share an origin and silently wrong when they do not: from another origin those requests land on
 * whatever is serving the tree and answer 404. This sets window.IDENT_API_BASE first, and rewrites every
 * root-relative fetch to go through it.
 *
 * Empty means "this origin", which is the supported deployment: the tree ships _worker.js, which forwards
 * /api/*, /logout, /connect, /auth/* and /c/* to the Worker, so the page and its API are one origin and the
 * session cookie is an ordinary first-party cookie. config.js sets the value; ?api=<origin> overrides it for
 * one load and is remembered, so a published tree can be pointed at a staging Worker without a rebuild.
 *
 * What a remote base cannot do today, said plainly rather than discovered later: the Worker sends no CORS
 * headers and sets its cookie SameSite=Lax, so a tree served from another origin can read nothing back and
 * cannot redeem a code. A remote base is for a Worker that allows the origin - a second deployment of this
 * same tree, or one that has learned CORS - not for pointing the zip at production from somewhere else.
 */
(function () {
  var base = '';
  try {
    var q = new URLSearchParams(location.search).get('api');
    if (q !== null) { base = q; try { localStorage.setItem('ident-api-base', q); } catch (e) {} }
    else { base = window.IDENT_API_BASE || (function () { try { return localStorage.getItem('ident-api-base') || ''; } catch (e) { return ''; } })(); }
  } catch (e) { base = window.IDENT_API_BASE || ''; }
  base = String(base || '').replace(/\\/+$/, '');
  window.IDENT_API_BASE = base;
  if (!base) return;
  var f = window.fetch;
  window.fetch = function (u, o) {
    try {
      var s = typeof u === 'string' ? u : (u && u.url) || '';
      if (s.charAt(0) === '/' && s.charAt(1) !== '/') u = base + s;
    } catch (e) {}
    return f.call(this, u, o);
  };
})();
</script>
`;

let html = page;
/* 1. the stamp. The console's meta names the console build, which is not this tree's bytes. */
const metaRe = /<meta name="build" content="[^"]*">/;
if (!metaRe.test(html)) throw new Error('the console page carries no <meta name="build"> to rewrite, so this tree could not be stamped');
html = html.replace(metaRe, `<meta name="build" content="${scratchId}">`);
/* 2. the API base, immediately before </head> so it is installed before any script in the body runs. */
if (!html.includes('</head>')) throw new Error('the console page has no </head>, so there is nowhere to install the API base before the app runs');
html = html.replace('</head>', apiBaseScript + '</head>');

/* --- the service worker ----------------------------------------------------
 * The Worker serves its own service worker (114-SW.mjs), and it cannot be reused here: it caches the
 * Worker's shell list, and its fetch handler is written for a page that is answered by a script. This one
 * is for a static host: precache the shell, serve navigations from the network and fall back to the cached
 * page, leave the API alone. The cache name carries the build id, which is the field build-id.py blanks
 * before hashing and the field web-tree-stamp.mjs reads back, so the stamp cannot drift from the bytes.
 */
const sw = `/* IDENT web: the static tree's own service worker. Generated by ident-web/build.mjs - do not edit here. */
const C = "${scratchId}";
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  const u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  /* The API is never cached and never served from a cache: a signed-in console answering from a stale copy
   * of itself is worse than an offline one. */
  if (/^\\/(api\\/|logout$|connect$|auth\\/|c\\/|hooks\\/)/.test(u.pathname)) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((res) => { const cp = res.clone(); caches.open(C).then((c) => c.put('./', cp)); return res; })
      .catch(() => caches.match('./').then((m) => m || new Response('Offline', { status: 503 }))));
    return;
  }
  e.respondWith(caches.match(r).then((m) => m || fetch(r)));
});
`;

/* --- the tree --------------------------------------------------------------- */

const files = new Map();
files.set('index.html', Buffer.from(html, 'utf8'));
files.set('manifest.webmanifest', Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8'));
files.set('sw.js', Buffer.from(sw, 'utf8'));
for (const [name, b64] of Object.entries(icons)) {
  const out = { 'icon-192': 'icon-192.png', 'icon-512': 'icon-512.png', 'icon-maskable': 'icon-maskable.png', 'icon-180': 'apple-touch-icon.png' }[name];
  if (!out) continue;
  files.set(out, Buffer.from(b64, 'base64'));
}
if (!files.has('icon-192.png') || !files.has('icon-512.png')) throw new Error('the Worker carries no icons to put in the tree');

/* The language packs, as files beside the page and an index that names them.
 *
 * The page asks its host for /i18n/index.json and fetches the one pack it needs, so a host that does not
 * serve them offers two languages and says so in a footer line - which is what the served web tree did: the
 * phone build carried 96 packs as files and the web build carried none, so the web app announced in its own
 * footer that it was missing them. Both trees now generate them from the same source, and the index is
 * generated rather than written, so a language added to i18n-all.json appears in both. */
const allPacks = JSON.parse(readFileSync(join(here, '..', 'sentrix-desk-src/src/ui/i18n-all.json'), 'utf8'));
const packCodes = Object.keys(allPacks).sort();
if (!packCodes.length) throw new Error('i18n-all.json names no languages, so the tree would ship a console with none');
for (const code of packCodes) files.set('i18n/' + code + '.json', Buffer.from(JSON.stringify(allPacks[code]), 'utf8'));
files.set('i18n/index.json', Buffer.from(JSON.stringify({ languages: packCodes }), 'utf8'));
/* The built-in template library and node reference, the same file the phone carries, so the console can
   show a stranger what the product does before it asks for a password. */
files.set('catalog.js', readFileSync(join(here, '..', 'android/sentrix/assets/catalog.js')));

/* The deploy hashes git-tracked paths, even if the checkout contains lots of build leftovers. Stage
 * those same paths, taking newly generated bytes over any checked-out copies. Hand-written paths are
 * read from the checkout and never written back. Keep the version authority beside the staged tree so
 * build-id.py reads the package, not a number supplied by an old version document.
 */
const git = (...args) => execFileSync('git', ['-C', here, ...args], { encoding: 'utf8' }).trimEnd();
const tracked = new Set(git('ls-files', '-z', '--', '.').split('\0').filter(Boolean));
const missing = [...files.keys(), 'version.json'].filter(name => !tracked.has(name));
if (missing.length) {
  /* Materialise newly generated files once so they can be added. No carriers are updated until the
   * deploy and this build agree on which files are tracked. --check leaves every file alone. */
  if (!check) for (const name of missing) {
    const dest = join(here, name);
    if (existsSync(dest)) continue;
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, files.get(name) ?? '{}\n');
  }
  throw new Error(`Generated paths are not tracked: ${missing.join(', ')}. Add them to git and rerun the build before publishing.`);
}
const versionPath = join(here, 'version.json');
let oldVersion;
try { oldVersion = JSON.parse(readFileSync(versionPath, 'utf8')); } catch { /* missing or invalid: build will regenerate it */ }
let build;
const temp = mkdtempSync(join(tmpdir(), 'ident-web-build-'));
try {
  const stage = join(temp, 'ident-web');
  const packageCopy = join(temp, 'sentrix-desk-src', 'package.json');
  mkdirSync(dirname(packageCopy), { recursive: true });
  copyFileSync(versionAuthority, packageCopy);
  const writeStage = (name, data) => {
    const dest = join(stage, name);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, data);
  };
  for (const name of tracked) {
    if (files.has(name)) writeStage(name, files.get(name));
    /* THE STAGE MUST CARRY A CARRIER, OR THE DERIVATION INVENTS A WIDTH. A fresh "{}" left this tree's only
       id-shaped token the scratch placeholder below - seven hex, a width this tree does not use - so
       build-id.py read seven from the stage and emitted a seven-hex id, and the shape check then refused its
       own derivation with "build-id.py returned an invalid identity". On 2026-12-29 that refusal was the
       whole of generated-copies-refuses.test.sh's first arm: the rule refused a clean tree, so it could not
       be the thing that catches a stale one. The real version.json is blanked WHOLE by the derivation
       (build-id.py's _normalise treats version.json as a document the stamp writes), so staging it changes
       no hash - it gives the derivation the width this tree's own carriers hold, which is the fact the id is
       supposed to follow. */
    else if (name === 'version.json') writeStage(name, existsSync(versionPath) ? readFileSync(versionPath) : '{}\n');
    else writeStage(name, readFileSync(join(here, name)));
  }
  const derive = (flag, ...args) => execFileSync('python3', [join(repo, 'tools/release/build-id.py'), 'ident', flag, ...args], { cwd: repo, encoding: 'utf8' }).trim();
  const staged = flag => derive(flag, stage, '--file-list-from', here);
  build = staged('--from-tree');
  const server = staged('--server-of');
  /* --resolved-def, the question the derivation itself asks. --current-def names the newest definition the
     tool knows, which is 6 today, and this product's id was derived under 4 - so the stamp labelled an id
     with a rule that did not produce it, and the deploy rewrote the served record back to 4. */
  const definition = derive('--resolved-def');
  /* THE WIDTH IS THE DECLARATION, NOT A SEVEN TYPED HERE. Two of these patterns were literals, so when the
     fleet moved to twelve hex (tools/release/content-id.json, 2026-12-27) this generator refused the id its
     own derivation produced: "build-id.py returned an invalid identity". fast-lints read that refusal as a
     tree it could not rebuild - generated-copies-refuses.test.sh, "the rule refuses a clean tree, so it
     cannot be the thing that catches a stale one" - and the committed tree could no longer be regenerated
     at all. Read the number from the one file that declares it. */
  const declaredHex = Number(JSON.parse(readFileSync(join(here, '..', 'tools', 'release', 'content-id.json'), 'utf8')).hex);
  if (!Number.isInteger(declaredHex) || declaredHex < 7) {
    throw new Error('tools/release/content-id.json gave no usable width, so an id cannot be checked for its shape');
  }
  const idShape = new RegExp(`^v[0-9a-f]{${treeWidthForScratch ?? declaredHex}}$`);
  /* THE RECORD IS COMPARED AFTERWARDS, AS ITS OWN VERDICT. The width this id is derived at is the tree's, and
     content-id.json is the declaration it is measured against - not an input that can refuse the derivation.
     A tree that widened silently is red in the invariant job, where that verdict belongs. */
  if (treeWidthForScratch !== null && treeWidthForScratch !== declaredHex) {
    console.log(`note: this tree's carriers hold ${treeWidthForScratch} hex and tools/release/content-id.json declares ${declaredHex}; the derivation follows the tree and the record is compared as its own verdict`);
  }
  if (!idShape.test(build) || !idShape.test(server) || !/^\d+$/.test(definition)) {
    throw new Error(`build-id.py returned an invalid identity: build ${build}, server ${server}, definition ${definition}`);
  }
  files.set('index.html', Buffer.from(html.replace(metaRe, `<meta name="build" content="${build}">`), 'utf8'));
  files.set('sw.js', Buffer.from(sw.replace(`const C = "${scratchId}";`, `const C = "${build}";`), 'utf8'));
  const version = { product: 'ident', build, version: productVersion, server, id_def: Number(definition) };
  const same = oldVersion && Object.entries(version).every(([key, value]) => oldVersion[key] === value);
  /* When the identity changes we do not attribute the new bytes to an older commit. The deploy stamps
   * source_commit and generated from the actual publishing run, after its own guard passes. */
  const versionBytes = same ? readFileSync(versionPath) : Buffer.from(JSON.stringify(version, null, 2) + '\n');
  files.set('version.json', versionBytes);
  for (const name of ['index.html', 'sw.js', 'version.json']) writeStage(name, files.get(name));
  const stamped = staged('--from-tree');
  if (stamped !== build) throw new Error(`stamping the staged tree moved its build ID from ${build} to ${stamped}`);
  /* The stage is not the tree. A staged derivation can agree with itself while the committed tree derives
   * something else, and on 2026-12-21 that is exactly what shipped: sw.js carried vca193dd, the committed
   * tree derived v453bd65, and the service worker's cache name is what decides whether a browser serves the
   * old bytes or the new ones. So the tree on disk is derived too, and the two must agree before anything
   * is written.
   */
  /* The tree on disk is NOT compared here. It used to be, and that made a page change impossible: `build`
   * is derived from the bytes this run is about to write, the tree on disk still holds the bytes from before
   * it, so the two could never agree and every edit to the console or to a language pack threw. A guard that
   * refuses the change it exists to carry is furniture. The comparison that means something runs AFTER the
   * write, below: the tree the run just wrote must derive the id it stamped into itself. */
} finally {
  rmSync(temp, { recursive: true, force: true });
}

const problems = [];
for (const [name, bytes] of files) {
  const path = join(here, name);
  if (check) {
    const have = existsSync(path) ? readFileSync(path) : null;
    if (!have) { problems.push(`${name}: missing from the tree`); continue; }
    if (Buffer.compare(have, bytes) !== 0) {
      const digest = b => createHash('sha256').update(b).digest('hex').slice(0, 12);
      problems.push(`${name}: tree ${have.length} bytes sha256 ${digest(have)}, generated ${bytes.length} bytes sha256 ${digest(bytes)} (build ${build})`);
    }
  } else {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
}
if (check) {
  /* i18n-src.json IS GENERATED, BY ANOTHER TOOL, AND IT IS VERIFIED BY RUNNING THAT TOOL. It records which keys
     the product asks for, written from the language packs rather than from these sources, so it is not in the
     generated set above and hashing it against this build would fail for the right reason - it changes when a
     pack changes, not when this build runs. Measured 2026-12-27: the ident web deploy was red on
     "i18n-src.json: neither generated nor part of the host surface" while the file was current.
     The command is named so the next person can run it, and the pass line says which generator answered: a
     generated file whose generator is unnamed is a gate that cannot fail. */
  const I18N_SRC = 'i18n-src.json';
  const I18N_CMD = 'node tools/i18n-pack-gate.mjs --all --web ident-web --write-src';
  if (existsSync(join(here, I18N_SRC))) {
    const before = readFileSync(join(here, I18N_SRC));
    /* THE TOOL'S EXIT CODE IS ABOUT THE PACKS, NOT ABOUT THIS FILE. It exits non-zero whenever a pack is short of
       keys, which is a real finding about translation coverage and none of this check's business; what this check
       needs to know is whether the file it writes is the file in the tree. So the bytes are compared whatever the
       exit code, and only a COULD-NOT-RUN from the tool itself - which says nothing was written - is reported as
       unmeasured. */
    let ran = true;
    try { execFileSync('node', I18N_CMD.split(' ').slice(1), { encoding: 'utf8', stdio: 'pipe', cwd: join(here, '..') }); }
    catch (e) {
      const said = String((e && (e.stdout || '')) + (e && (e.stderr || '')) + (e && e.message) || '');
      if (/COULD-NOT-RUN/.test(said)) {
        ran = false;
        problems.push(`${I18N_SRC}: \`${I18N_CMD}\` could not run, so whether the tree's copy is current was not measured (${said.trim().split('\n').slice(-1)[0]})`);
      }
    }
    if (ran) {
      const after = readFileSync(join(here, I18N_SRC));
      if (Buffer.compare(before, after) !== 0) problems.push(`${I18N_SRC}: the tree's copy is not what \`${I18N_CMD}\` writes - run that command and commit the result`);
      else console.log(`[ident-web] ${I18N_SRC} regenerated by \`${I18N_CMD}\` and identical`);
    }
  }
  const known = new Set([...files.keys(), I18N_SRC, 'i18n', 'build.mjs', 'README.md', 'config.js', '_worker.js', '_headers', '_routes.json', '_redirects']);
  for (const name of readdirSync(here)) {
    if (!known.has(name)) problems.push(`${name}: neither generated nor part of the host surface`);
  }
  if (problems.length) {
    console.error('[ident-web] FAIL: the committed tree differs from the build of its own sources:');
    for (const problem of problems) console.error('  - ' + problem);
    console.error('[ident-web] run: node ident-web/build.mjs');
    process.exit(1);
  }
  console.log(`[ident-web] the tree matches the console at HEAD: ${files.size} generated files, build ${build}, version ${productVersion}`);
} else {
  /* The invariant, asked of the tree that now exists rather than of the tree that was there before this run:
   * the bytes on disk must derive the id sw.js and version.json carry. A stale stamp is exactly what shipped
   * on 2026-12-21 (sw.js vca193dd over a tree deriving v453bd65), and this is where it is caught. */
  const onDisk = execFileSync('python3', [join(repo, 'tools/release/build-id.py'), 'ident', '--from-tree', here], { cwd: repo, encoding: 'utf8' }).trim();
  if (onDisk !== build) {
    throw new Error(`the tree this run wrote derives ${onDisk} while it stamped ${build}: version.json and sw.js would name an id the bytes do not have. Check that the version build-id.py reads (sentrix-desk-src/package.json) is the one this tree is stamped with.`);
  }
  console.log(`[ident-web] wrote ${files.size} generated files into ${here} (build ${build}, version ${productVersion})`);
  console.log('[ident-web] hand-written and left alone: config.js, _worker.js, _headers, README.md');
}
