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
 *   version.json          sentrix-desk-src/package.json             (the product's one number)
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
 * The build id is not derived here. It is build-id.py's answer for this tree, stamped into sw.js by
 * tools/release/build-id.py + stamp-build.mjs; this script reads whatever stamp is in sw.js and carries it
 * into index.html and version.json so the three carriers always name the same build.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const icons = declarationFrom(src('063-console_default.mjs'), 'var ICONS', '063-console_default.mjs', 'ICONS');

/* --- the product's number, and this tree's stamp ---------------------------- */

const productVersion = JSON.parse(readFileSync(join(repo, 'sentrix-desk-src', 'package.json'), 'utf8')).version;
if (!productVersion) throw new Error('sentrix-desk-src/package.json carries no version, so version.json has nothing true to say');

/* sw.js is where the build id lives, exactly as it does in lucid-web and the other web trees: the id is
 * the service worker's cache name. The stamp is written by the release tools, not by this script; here it
 * is only read, so a rebuild of the page cannot move the id and a stamp cannot be lost by rebuilding.
 * v0000000 is the placeholder a tree carries before its first stamp, and it is a value rather than a blank
 * so that a tree which was never stamped is visible as such instead of looking like one that was. */
const swPath = join(here, 'sw.js');
let build = 'v0000000';
if (existsSync(swPath)) {
  const m = readFileSync(swPath, 'utf8').match(/const C = "([^"]+)"/);
  if (m) build = m[1];
}
if (!/^v[0-9a-z]+$/.test(build)) throw new Error(`sw.js carries no usable build id (read ${JSON.stringify(build)})`);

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
html = html.replace(metaRe, `<meta name="build" content="${build}">`);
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
const C = "${build}";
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

/* version.json is NOT written here, on purpose. It is the stamp, and the stamp has one writer:
 * tools/release/stamp-build.mjs writes build, server, version, source_commit and the id definition into it,
 * then reads it back to prove what it wrote. A second writer of the same file is two stamps that drift, so
 * this script only checks that the file is there, parses, and agrees with the two other carriers. */
const versionPath = join(here, 'version.json');
const stampFile = existsSync(versionPath) ? JSON.parse(readFileSync(versionPath, 'utf8')) : null;
const stampProblem = !stampFile
  ? 'version.json is missing: run node tools/release/stamp-build.mjs --src ident-web --product ident'
  : stampFile.build !== build
    ? `version.json names build ${JSON.stringify(stampFile.build)} while sw.js and index.html name ${build}`
    : stampFile.version !== productVersion
      ? `version.json says version ${JSON.stringify(stampFile.version)} while sentrix-desk-src/package.json says ${productVersion}`
      : null;

/* --- write, or check -------------------------------------------------------- */

const problems = [];
if (stampProblem) problems.push('version.json: ' + stampProblem);
for (const [name, bytes] of files) {
  const path = join(here, name);
  if (check) {
    const have = existsSync(path) ? readFileSync(path) : null;
    if (!have) { problems.push(`${name}: missing from the tree`); continue; }
    if (Buffer.compare(have, bytes) !== 0) {
      const why = name === 'index.html' ? 'the page the console serves and the page in this tree disagree' : 'the bytes differ';
      problems.push(`${name}: ${why} (tree ${have.length} bytes sha256 ${createHash('sha256').update(have).digest('hex').slice(0, 12)}, build ${bytes.length} bytes sha256 ${createHash('sha256').update(bytes).digest('hex').slice(0, 12)})`);
    }
  } else {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
}
if (check) {
  /* A file in the tree that this script does not produce is not automatically wrong - config.js, _worker.js
   * and _headers are the tree's own host surface - but a stray generated-looking file is worth naming. */
  const known = new Set([...files.keys(), 'i18n', 'version.json', 'build.mjs', 'README.md', 'config.js', '_worker.js', '_headers', '_routes.json', '_redirects']);
  for (const name of readdirSync(here)) {
    if (known.has(name)) continue;
    problems.push(`${name}: in the tree but not produced by this build and not part of the host surface - say what it is or remove it`);
  }
  if (problems.length) {
    /* Two different failures wear this message, and they have different remedies. A file this script
       generates is fixed by running it; version.json is not one of those - the stamp has one writer,
       tools/release/stamp-build.mjs - so "run node ident-web/build.mjs" against a stamp problem is an
       instruction that cannot clear its own red. Measured 2026-12-13: version.json said 2.2.38 while
       sentrix-desk-src says 2.2.40, and running the build changed nothing. */
    const stamp = problems.filter((x) => /^version\.json\b/.test(x));
    const content = problems.filter((x) => !/^version\.json\b/.test(x));
    if (content.length) {
      console.log('[ident-web] FAIL: the committed tree is not what the console at HEAD produces:');
      for (const p of content) console.log('  - ' + p);
      console.log('[ident-web] run: node ident-web/build.mjs');
    }
    if (stamp.length) {
      console.log('[ident-web] FAIL: the tree carries a stamp problem, which this build does not write:');
      for (const p of stamp) console.log('  - ' + p);
      console.log('[ident-web] run: node tools/release/stamp-build.mjs --src ident-web --product ident --version-from sentrix-desk-src/package.json');
      console.log('[ident-web] the desk source is the authority for the number - the APK guard says the store build carries the product number - so the stamper is told where to read it rather than preserving whatever the tree already had');
    }
    process.exit(1);
  }
  if (stampProblem) {
    /* This branch used to print `problems` - the content list, which is empty here - so the one line that
       explained the failure was never shown, and the remedy below it said to run this script, which does not
       write version.json at all. Measured 2026-12-13: version.json said 2.2.38 while sentrix-desk-src says
       2.2.40, and following the printed instruction changed nothing. A red whose own remedy cannot clear it
       is worse than a red with no remedy. */
    console.log('[ident-web] FAIL: the tree carries a stamp problem:');
    console.log('  - ' + stampProblem);
    console.log('[ident-web] this build does not write version.json, so running it cannot fix this: the stamp has one writer, tools/release/stamp-build.mjs. Re-stamp the tree, or settle which source of the product number is the right one.');
    process.exit(1);
  }
  console.log(`[ident-web] the tree matches the console at HEAD: ${files.size} generated files, build ${build}, version ${productVersion}`);
  process.exit(0);
}
console.log(`[ident-web] wrote ${files.size} generated files into ${here} (build ${build}, version ${productVersion})`);
if (stampProblem) console.log('[ident-web] but the stamp is not right yet: ' + stampProblem);
console.log('[ident-web] hand-written and left alone: config.js, _worker.js, _headers, README.md');
