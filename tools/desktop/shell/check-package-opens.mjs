#!/usr/bin/env node
// Every file the app opens by name at runtime must be in the package beside it.
//
// check-package-requires.mjs reads `require('./x')` and cannot see a file opened by path - loadFile,
// path.join(__dirname, 'splash.html'), a readFileSync of an icon. FERRY 0.1.6 shipped with the splash in the
// repo, in the assembled tree, and not in the electron-builder allowlist, so the app opened with its own log
// saying "opening screen: a file it needs is not in the package, so none is shown (ENOENT, splash.html not
// found in ...app.asar)". The same class of miss had already cost updatelog.cjs one version earlier. A rule
// that only knows about require() will keep finding half of them.
//
// Usage: check-package-opens.mjs <package-dir> [--lane <name>]
//   0  every file named in the package's own sources is in the package
//   1  something is missing; each name is printed with the lane that should have packed it
//   3  there is no main.js to read, so nothing was checked
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

// Only names that are files an app loads. A bare word, a flag, a MIME type, a URL or a sentence is not one.
// A name, not an extension: '.png' alone is a suffix the app appends, and reporting it is noise that teaches
// people to ignore the output.
const ASSET = /^[^./][^\s]*\.(html|htm|js|cjs|mjs|json|png|ico|svg|css|woff2?|ttf|nsh|yml|yaml)$/i;
const STRING = /['"]([^'"\n]+)['"]/g;

// Every file name the app mentions, not only the ones a single call reads. The splash is the case that
// proved this: main.js builds it with `const splashPath = path.join(__dirname, 'splash.html')` and passes the
// variable to loadFile two hundred lines later, so a rule that only followed call arguments saw nothing and
// passed a package whose opening screen was absent. Reading the names out of the source instead catches the
// file however it travels - and it is what a person means by "everything this app needs is in the box".
function askedNames(src) {
  const asked = new Set();
  // A file that lives in resources/ beside the asar is a different question from the allowlist: the engine
  // and the product page are shipped there deliberately, outside the package.
  const outside = new Set();
  for (const line of src.split('\n')) {
    if (!/resourcesPath/.test(line)) continue;
    for (const m of line.matchAll(STRING)) outside.add(m[1]);
  }
  for (const m of src.matchAll(STRING)) {
    const v = m[1];
    if (v.includes('${') || v.includes(' ') || v.includes(':') || v.startsWith('..')) continue;
    if (!ASSET.test(v)) continue;
    if (outside.has(v)) continue;
    asked.add(v);
  }
  return asked;
}

// Files the app writes rather than ships, and files it only names in a comment or a log line. Named here
// with a reason, because "it is missing" and "it was never supposed to be there" read the same in output.
const WRITTEN_AT_RUNTIME = new Set([
  'app-start.json',        // written by the shell when it starts, to record the start it came up from
  'update-dismissed.json', // written when a person dismisses an update row
  'splash-window.png',     // a screenshot the harness can ask for
  'main-window-first.png', // the same, for the first frame of the main window
  /* 'splash-runtime.html' LEFT THIS LIST ON 2026-12-28: the shell no longer writes a copy of the splash into
     userData at launch - the product's background is baked into the packaged splash.html by assemble.mjs. An older
     package still may, so the name is not refused, it is simply not expected. */
  'tray.png'               // written by the harness when it photographs the tray
]);

// A name may live in a subdirectory: 'index.html' is in renderer/, and the app reaches it through a join that
// this file cannot follow. Looking for the name anywhere in the package is the honest test of "is it in the
// box", which is the question; where it sits is the packager's business.
function existsAnywhere(dir, rel, depth = 0) {
  if (fs.existsSync(path.join(dir, rel))) return true;
  if (depth > 3) return false;
  const base = path.basename(rel);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (existsAnywhere(path.join(dir, entry.name), rel, depth + 1)) return true;
    } else if (entry.name === base) {
      return true;
    }
  }
  return false;
}

// The page is the second half of this question and it was the half nobody asked. A packaged FERRY opens the
// engine's origin, which serves resources/page, and that page names its own scripts: dial.js and phases.js
// arrived in the tree with the phase/Radar look and nothing would have noticed them missing from the package,
// because main.js never mentions them. A file the page loads by name is opened by name exactly as much as the
// splash is, and it fails the same way: the page throws on a 404 and the window paints nothing.
const PAGE_REF = /<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"/g;

function pageRefs(html) {
  const refs = [];
  for (const m of html.matchAll(PAGE_REF)) {
    const v = m[1];
    if (!v || /^[a-z]+:|^\/\//i.test(v)) continue; // a URL is not a file in the box
    /* The page names its own scripts with a cache-busting query - eon.js?v=daa601a6 - and the file beside it
       is eon.js. Comparing the whole string asked the package for a file called "eon.js?v=daa601a6", so every
       asset on every product whose page is stamped this way was reported missing while it sat right there:
       EON's 1.12.23 Windows build failed on all five of its shell files for this reason alone, and the
       packaging was correct. The query and the fragment are not part of a filename. */
    refs.push(v.replace(/^\.\//, '').split(/[?#]/)[0]);
  }
  return refs;
}

function checkPage(dir) {
  const candidates = ['page/index.html', 'renderer/index.html'];
  let found = null;
  for (const rel of candidates) {
    const abs = path.join(dir, rel);
    if (fs.existsSync(abs)) { found = abs; break; }
  }
  if (!found) return { asked: [], missing: [] };
  const refs = pageRefs(fs.readFileSync(found, 'utf8'));
  const pageDir = path.dirname(found);
  const missing = refs.filter((rel) => !fs.existsSync(path.join(pageDir, rel)));
  return { asked: refs, missing };
}

function checkDir(dir) {
  const main = path.join(dir, 'main.js');
  if (!fs.existsSync(main)) return { error: `cannot check: no main.js in ${dir}, so what the package opens is unknown` };
  const src = fs.readFileSync(main, 'utf8');
  const lines = src.split('\n');
  const asked = askedNames(src);
  const missing = [];
  for (const rel of asked) {
    if (WRITTEN_AT_RUNTIME.has(rel)) continue;
    if (existsAnywhere(dir, rel)) continue;
    // A file opened inside a try/catch cannot stop the app, the same rule the requires check uses.
    const line = lines.find((l) => l.includes(`'${rel}'`) || l.includes(`"${rel}"`)) || '';
    if (/\btry\b/.test(line) && /\bcatch\b/.test(line)) continue;
    missing.push(rel);
  }
  const page = checkPage(dir);
  return { asked: [...asked].sort(), missing, page };
}

if ((IS_PROGRAM && process.argv.includes('--selftest'))) {
  const os = await import('node:os');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pkgopen-'));
  const good = path.join(base, 'good'), bad = path.join(base, 'bad');
  for (const d of [good, bad]) {
    fs.mkdirSync(path.join(d, 'renderer'), { recursive: true });
    fs.writeFileSync(path.join(d, 'main.js'), [
      "const p = require('path');",
      "win.loadFile(p.join(__dirname, 'renderer', 'index.html'));",
      "splash.loadFile(p.join(__dirname, 'splash.html'));",
      "const cfg = JSON.parse(fs.readFileSync(p.join(__dirname, 'app-config.json'), 'utf8'));",
      "const eng = require(p.join(process.resourcesPath, 'ferry', 'engine', 'ferry-server.js'));",
      "const start = p.join(__dirname, 'app-start.json');",
      "const u = 'https://example.com/page.html';",
      ""
    ].join('\n'));
    fs.writeFileSync(path.join(d, 'renderer', 'index.html'), '');
    fs.writeFileSync(path.join(d, 'app-config.json'), '{}');
    fs.writeFileSync(path.join(d, 'icon.png'), '');
  }
  fs.writeFileSync(path.join(good, 'splash.html'), '');
  // The page's own scripts: dial.js and phases.js are the case that arrived with the phase/Radar look.
  for (const d of [good, bad]) {
    fs.mkdirSync(path.join(d, 'page'), { recursive: true });
    /* Written the way the stamped products write theirs: every asset carries ?v=<hash>, and the files beside it
       are plain-named. This fixture is the shape that red the EON 1.12.23 build, so it cannot pass again by the
       query being ignored. */
    fs.writeFileSync(path.join(d, 'page', 'index.html'),
      '<link rel="stylesheet" href="ferry.css?v=83d49240"><script src="dial.js?v=d1fe4772"></script><script src="phases.js?v=5d49fc55"></script>');
    fs.writeFileSync(path.join(d, 'page', 'ferry.css'), '');
    fs.writeFileSync(path.join(d, 'page', 'dial.js'), '');
  }
  fs.writeFileSync(path.join(good, 'page', 'phases.js'), '');
  let bad_cases = 0;
  const g = checkDir(good), b = checkDir(bad);
  if (g.missing.length === 0) { console.log('PASS self-test: a package carrying every file it opens is accepted'); }
  else { bad_cases++; console.log(`FAIL self-test: a package carrying every file it opens was refused for ${g.missing.join(', ')}`); }
  if (b.missing.length === 1 && b.missing[0] === 'splash.html') { console.log('PASS self-test: the package missing its splash is refused, and splash.html is the name printed'); }
  else { bad_cases++; console.log(`FAIL self-test: expected exactly splash.html missing, got ${JSON.stringify(b.missing)}`); }
  if (!b.missing.includes('index.html') && !b.missing.includes('app-config.json')) { console.log('PASS self-test: the files that are there are not reported'); }
  else { bad_cases++; console.log('FAIL self-test: files that exist were reported missing'); }
  if (b.page.missing.length === 1 && b.page.missing[0] === 'phases.js') { console.log('PASS self-test: a page missing the script it loads is refused, and phases.js is the name printed'); }
  else { bad_cases++; console.log(`FAIL self-test: expected exactly phases.js missing from the page, got ${JSON.stringify(b.page.missing)}`); }
  if (g.page.missing.length === 0) { console.log('PASS self-test: a page carrying every file it loads is accepted'); }
  else { bad_cases++; console.log(`FAIL self-test: a page carrying every file it loads was refused for ${g.page.missing.join(', ')}`); }
  /* A name with a query in it is not a file, and the failure has to print the file: 'phases.js', never
     'phases.js?v=5d49fc55', because the second sends someone looking for a file that cannot exist. */
  if (!b.page.missing.some((m) => m.includes('?'))) { console.log('PASS self-test: a name the page loads with a cache-busting query is reported as the file, not the URL'); }
  else { bad_cases++; console.log(`FAIL self-test: the missing name carries a query: ${JSON.stringify(b.page.missing)}`); }
  console.log(bad_cases === 0 ? 'self-test: 6/6' : `self-test: ${6 - bad_cases}/6`);
  process.exit(bad_cases === 0 ? 0 : 1);
}

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
const laneIdx = args.indexOf('--lane');
const lane = laneIdx >= 0 ? args[laneIdx + 1] : 'this lane';
if (!dir) { console.log('COULD-NOT-RUN: no package directory given, so nothing was checked'); process.exit(3); }
const res = checkDir(dir);
if (res.error) { console.log(`COULD-NOT-RUN: ${res.error}`); process.exit(3); }
// Two separate questions, two separate reports. The page loop was first written inside the app's `if`, so a
// package whose app files were all present reported nothing about a page missing a script and exited 0 - the
// check ran, the name was in it, and the answer was still "fine". A miss on either side is a failure.
for (const m of res.missing) {
  console.log(`FAIL: the app opens ${m} by name and it is not in the package (lane ${lane}) - it is in the repository and in the assembled tree, and the electron-builder files allowlist in package.json.tmpl does not name it`);
}
for (const m of res.page.missing) {
  console.log(`FAIL: the page loads ${m} by name and it is not beside it in the package (lane ${lane}) - the page ships as resources/page, so the file has to be in the page directory the build copies, not only in the repository`);
}
if (res.missing.length || res.page.missing.length) process.exit(1);
console.log(`package ${dir}: every file the app and its page open by name are in it (${res.asked.length} the app, ${res.page.asked.length} the page, lane ${lane})`);
process.exit(0);
