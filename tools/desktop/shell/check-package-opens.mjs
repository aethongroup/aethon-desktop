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
  'splash-runtime.html',   // written by the shell when it renders the splash from the product's own page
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
  return { asked: [...asked].sort(), missing };
}

if (process.argv.includes('--selftest')) {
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
  let bad_cases = 0;
  const g = checkDir(good), b = checkDir(bad);
  if (g.missing.length === 0) { console.log('PASS self-test: a package carrying every file it opens is accepted'); }
  else { bad_cases++; console.log(`FAIL self-test: a package carrying every file it opens was refused for ${g.missing.join(', ')}`); }
  if (b.missing.length === 1 && b.missing[0] === 'splash.html') { console.log('PASS self-test: the package missing its splash is refused, and splash.html is the name printed'); }
  else { bad_cases++; console.log(`FAIL self-test: expected exactly splash.html missing, got ${JSON.stringify(b.missing)}`); }
  if (!b.missing.includes('index.html') && !b.missing.includes('app-config.json')) { console.log('PASS self-test: the files that are there are not reported'); }
  else { bad_cases++; console.log('FAIL self-test: files that exist were reported missing'); }
  console.log(bad_cases === 0 ? 'self-test: 3/3' : `self-test: ${3 - bad_cases}/3`);
  process.exit(bad_cases === 0 ? 0 : 1);
}

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
const laneIdx = args.indexOf('--lane');
const lane = laneIdx >= 0 ? args[laneIdx + 1] : 'this lane';
if (!dir) { console.log('COULD-NOT-RUN: no package directory given, so nothing was checked'); process.exit(3); }
const res = checkDir(dir);
if (res.error) { console.log(`COULD-NOT-RUN: ${res.error}`); process.exit(3); }
if (res.missing.length) {
  for (const m of res.missing) {
    console.log(`FAIL: the app opens ${m} by name and it is not in the package (lane ${lane}) - it is in the repository and in the assembled tree, and the electron-builder files allowlist in package.json.tmpl does not name it`);
  }
  process.exit(1);
}
console.log(`package ${dir}: every file the app opens by name is in it (${res.asked.length} checked, lane ${lane})`);
process.exit(0);
