#!/usr/bin/env node
/* Gate: shipped page code must not call a native dialog.
 *
 * Why, stated precisely, because the three dialogs are not one thing and saying they are loses the argument:
 *   - prompt() is not implemented in Electron, and in an Android WebView it returns null. A button wired to
 *     it does nothing on two of the three shells while looking fine in a browser. Broken everywhere that is
 *     not a browser.
 *   - confirm() and alert() ARE implemented in Electron and show a native dialog; in an Android WebView they
 *     do nothing unless the host wires onJsConfirm/onJsAlert, and ours does not. So they are broken on
 *     Android and merely the wrong surface on Electron: a consistency item, not a dead button.
 *   - In a desktop browser all three work.
 * Each finding is therefore labelled: BROKEN when the call cannot work on a shell that surface ships on, and
 * CONSISTENCY when it works today and is being replaced so every surface asks the same way. The surface's
 * platforms come from tools/dialog-surfaces.json, which carries the evidence for each entry.
 *
 * The check reads shipped page code (.js/.html) and ignores translation packs, vendor bundles and
 * node_modules. A call counts when the identifier is bare, or is reached through window/globalThis/self -
 * `dialog.confirm(` is a method on an object the page owns and is not this defect.
 *
 * Two exclusions exist because a false positive here is worse than a miss: a gate that fires on a string
 * literal teaches the next person to add an exclusion, and that exclusion then hides a real call. So the
 * two are narrow and printed, never silent:
 *   - a call inside a string literal is not a call (LUCID's code-sample pane shows "alert('It works')" to
 *     the reader as example text);
 *   - a surface that defines its own prompt/confirm/alert is not calling the browser's (SENTRIX and IDENT's
 *     console both define an alert() of their own, one of them a webhook sender). The definition's file and
 *     line are printed so the exclusion can be checked rather than trusted.
 *
 * The rule this gate exists to enforce, written here because it was broken twice in one morning:
 * before any fix, prove the file you are editing is the one that ships. Byte-compare it against the shipped
 * artifact or the built bundle; if the file is generated, name what generates it and edit that instead. A fix
 * to a snapshot is not a fix and it reads exactly like one - on 2026-12-24 two products were reported fixed
 * whose shipped pages had never had the defect, because the edits landed in a generated snapshot the build
 * deletes (eon-android-src/www, recreated from eon-tree/web/public) and in an older revision of a page main
 * had already solved in-page. A tree carrying a GENERATED-*.md is therefore not counted as fleet work: it is
 * printed by name as generated, and the generator it names is where a fix belongs.
 *
 * Before it counts anything it asks tools/checkout-completeness.mjs whether every product tree declared at
 * this revision is actually on disk. On 2026-12-24 this gate passed cleanly over a clone that was missing
 * four product trees (sentrix-desk-src, sentrix-engine, ident-web, ident-console), and the review it fed
 * reported those products as "not checked out" while the gate said zero. A narrowed checkout is not a clean
 * fleet; the gate now fails instead of counting what happens to be present.
 *
 * Usage:
 *   node tools/no-native-dialogs.mjs --surfaces lucid-web,prism,eon-web
 *   node tools/no-native-dialogs.mjs --dir <path> --dir <path>
 *   node tools/no-native-dialogs.mjs --selftest
 *
 * Exit 0 clean, 1 findings, 2 nothing to check (a surface that does not exist is reported, never passed).
 */
import { readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const multi = (k) => args.reduce((acc, a, i) => (a === '--' + k ? acc.concat(args[i + 1]) : acc), []);

/* Shipped page code, not the repository around it: a gate that fails on a test fixture or a build script
   is a gate everyone learns to ignore. tools/, tests/ and the zip-extras payload are not shipped pages. */
const SKIP_DIR = /(^|\/)(node_modules|i18n|lang|locales|vendor|dist|\.git|tools|tests?|__tests__|scripts|examples|fixtures|zip-extras)(\/|$)/i;
const SKIP_FILE = /(^|\/)((sw|service-worker)[^/]*\.js|no-native-dialogs[^/]*\.mjs)$/i;
/* AN INSTRUMENT THAT COUNTS ITS OWN STRING LITERALS IS MEASURING ITSELF. Measured 2026-12-24 12:50 on run
   51588571109: another lane keeps a copy of this gate at alhayat-room/check/no-native-dialogs.mjs, the copy
   carries the literals `alert(` in its patterns, and the count read that as two dead buttons in a product that
   has none. Recording it in the baseline as debt would have made the debt a lie. A file named for this gate is
   the gate, wherever it sits, and it is skipped by name. */

/* Strip comments so a line that documents the defect is not counted as the defect. Strings are left in
   place: a page that prints "alert(" inside a string is rare, and stripping strings reliably needs a
   parser - the cost of a false positive here is a look at one line, the cost of a false negative is a
   dead button. */
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
}

const CALL = /(?:^|[^\w$.])((?:window|globalThis|self)\s*\.\s*)?(prompt|confirm|alert)\s*\(/g;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (SKIP_DIR.test(p) || SKIP_FILE.test(p)) continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (['.js', '.html', '.htm', '.mjs'].includes(extname(p))) out.push(p);
  }
  return out;
}

/* A call inside a string is not a call: LUCID's code-sample pane shows the reader
   "alert('It works')" as example text, and counting that would send someone to fix a button that does not
   exist. Before the match, an odd number of unescaped quotes of one kind on the same line means the match
   is inside a string literal. */
function insideString(lineText) {
  for (const q of ["'", '"', '`']) {
    let n = 0;
    for (let i = 0; i < lineText.length; i++) {
      if (lineText[i] === '\\') { i++; continue; }
      if (lineText[i] === q) n++;
    }
    if (n % 2 === 1) return true;
  }
  return false;
}

function scanFile(path) {
  const src = stripComments(readFileSync(path, 'utf8'));
  const hits = [];
  let m;
  CALL.lastIndex = 0;
  while ((m = CALL.exec(src))) {
    const kind = m[2];
    const upto = src.slice(0, m.index);
    const line = upto.split('\n').length;
    const lineStart = upto.lastIndexOf('\n') + 1;
    if (insideString(upto.slice(lineStart))) continue;
    hits.push({ file: path, line, kind, native: Boolean(m[1]) || kind === 'prompt' || kind === 'confirm' });
  }
  return hits;
}

if (args.includes('--selftest')) {
  /* The fixture is written, scanned and expected to fail. A gate nobody has seen fail is an assertion. */
  const d = mkdtempSync(join(tmpdir(), 'nnd-'));
  writeFileSync(join(d, 'bad.html'), `<script>
    var name = prompt('Name?');
    if (confirm('Sure?')) { alert('done'); }
    var w = window.prompt('again');
    /* a comment saying alert( is not a call */
    var dialog = { confirm: function () {} }; dialog.confirm('not native');
  </script>`);
  writeFileSync(join(d, 'good.html'), `<script>
    /* alert( inside a comment */
    var el = document.createElement('div'); el.textContent = 'ok';
  </script>`);
  const hits = walk(d).flatMap(scanFile);
  rmSync(d, { recursive: true, force: true });
  const byKind = hits.reduce((a, h) => (a[h.kind] = (a[h.kind] || 0) + 1, a), {});
  const ok = hits.length === 4 && byKind.prompt === 2 && byKind.confirm === 1 && byKind.alert === 1;
  console.log(`selftest: planted page -> ${hits.length} finding(s) ${JSON.stringify(byKind)} (expected 4: prompt 2, confirm 1, alert 1)`);
  console.log(`selftest: clean page with alert( in a comment -> 0, and dialog.confirm( not counted`);

  /* THE SEGMENT RULE, WITH A FIXTURE THAT MUST FAIL IT. A surface named by a path
     (gateproof/before/sentrix-desk-src) is the same product as the evidence file's key (sentrix-desk-src).
     Until 2026-12-24 the gate matched the name and its prefixes only, so a path-named surface printed
     UNKNOWN-SHELL for a product whose platform the file declares - measured on /tmp/gateproof/before/site.html.
     Two cases, and the second is what keeps the first honest: the same shape of path with NO declared key must
     still read UNKNOWN-SHELL, so a rule that matched every path would pass the first case and fail the second. */
  const seg = mkdtempSync(join(tmpdir(), 'nnd-seg-'));
  const declaredDir = join(seg, 'gateproof/before/sentrix-desk-src');
  const unlistedDir = join(seg, 'gateproof/before/unlisted-src');
  mkdirSync(declaredDir, { recursive: true });
  mkdirSync(unlistedDir, { recursive: true });
  for (const d of [declaredDir, unlistedDir]) writeFileSync(join(d, 'page.html'), `<script>if (confirm('Sure?')) { }</script>`);
  writeFileSync(join(seg, 'surfaces.json'), JSON.stringify({ 'sentrix-desk-src': { platform: 'not shipped' } }));
  const runGate = (surface) => {
    try {
      return execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--dir', surface,
        '--surfaces-file', join(seg, 'surfaces.json'), '--no-completeness', '--quiet'], { encoding: 'utf8' });
    } catch (e) { return String(e.stdout || ''); }
  };
  const declaredOut = runGate(declaredDir);
  const unlistedOut = runGate(unlistedDir);
  rmSync(seg, { recursive: true, force: true });
  const segDeclared = /NOT-SHIPPED/.test(declaredOut) && !/UNKNOWN-SHELL/.test(declaredOut);
  const segUnlisted = /UNKNOWN-SHELL/.test(unlistedOut) && !/NOT-SHIPPED/.test(unlistedOut);
  console.log(`selftest: path-named surface with a declared key -> ${segDeclared ? 'NOT-SHIPPED' : 'WRONG LABEL'} (must be NOT-SHIPPED; before the segment rule this read UNKNOWN-SHELL)`);
  console.log(`selftest: path-named surface with no declared key -> ${segUnlisted ? 'UNKNOWN-SHELL' : 'WRONG LABEL'} (must stay UNKNOWN-SHELL)`);
  const okSeg = segDeclared && segUnlisted;
  console.log(ok && okSeg ? 'selftest PASS' : 'selftest FAIL');
  process.exit(ok && okSeg ? 0 : 1);
}

/* A narrowed checkout must fail here, not be counted as clean. A snapshot that is not a git work tree
   cannot be checked, and says so rather than pretending. */
if (!args.includes('--no-completeness')) {
  try {
    execFileSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'checkout-completeness.mjs'), '--quiet'], { stdio: 'inherit' });
  } catch (e) {
    if (e.status === 1) { console.error('no-native-dialogs: refusing to report counts from an incomplete checkout (see above)'); process.exit(1); }
    if (!args.includes('--quiet')) console.error('no-native-dialogs: note: checkout completeness not verifiable here (not a git work tree)');
  }
}

let surfaces = multi('dir');
const named = opt('surfaces', '');
if (named) surfaces = surfaces.concat(named.split(',').map((s) => s.trim()).filter(Boolean));
/* With no surface named, the fleet is the surface: every product tree the repository declares, from the
   same list the completeness guard uses. This is what CI runs, so a product added tomorrow is covered
   without anyone remembering to add it here. */
if (!surfaces.length) {
  try {
    surfaces = execFileSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'checkout-completeness.mjs'), '--list-product-dirs'], { encoding: 'utf8' })
      .split('\n').map((x) => x.trim()).filter(Boolean);
    /* A shipped page can also sit at the top level of the repository (site.html is one), so the fleet is
       the product trees plus the page files beside them. */
    try {
      const top = execFileSync('git', ['ls-tree', '--name-only', 'HEAD'], { encoding: 'utf8' }).split('\n').filter((x) => /\.html?$/i.test(x));
      if (top.length) surfaces = surfaces.concat(top);
    } catch { /* not a work tree: the trees above are all we can name */ }
    console.log(`surfaces: ${surfaces.length} product tree(s) and top-level page(s) from the repository`);
  } catch (e) {
    console.error('need --surfaces a,b,c or --dir <path>, and the product list could not be read');
    process.exit(2);
  }
}

/* A surface that defines its own prompt/confirm/alert is not calling the browser's. IDENT's console has
   `async function alert(env, msg)` - a webhook sender, called from its routes - and counting those as
   dialogs would send someone to fix a button that does not exist. The name is shadowed for the whole
   surface and the shadowing definition is printed, so the exclusion is visible rather than silent. */
function shadowed(files) {
  const found = {};
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const name of ['prompt', 'confirm', 'alert']) {
      const re = new RegExp(`(?:function\\s+|(?:const|let|var)\\s+)${name}\\s*[=(]`);
      const m = re.exec(src);
      if (m) found[name] = { file: f, line: src.slice(0, m.index).split('\n').length };
    }
  }
  return found;
}

let total = 0, missing = 0;
const perSurface = [];
let surfacePlatform = {};
{
  const f = opt('surfaces-file', join(dirname(fileURLToPath(import.meta.url)), 'dialog-surfaces.json'));
  try { const j = JSON.parse(readFileSync(f, 'utf8')); for (const [k, v] of Object.entries(j)) if (!k.startsWith('_')) surfacePlatform[k] = v.platform || 'unknown'; }
  catch { /* no manifest: every finding is labelled UNKNOWN-SHELL rather than guessed */ }
}
for (const s of surfaces) {
  /* A generated snapshot is not shipped page code: the build replaces it. Print it rather than counting it,
     so the exclusion is visible and names what to edit instead. */
  try {
    const gen = readdirSync(s).find((f) => /^GENERATED-.*\.md$/i.test(f));
    if (gen) { console.log(`note: ${s} is a generated snapshot (${s}/${gen}) - not counted as shipped; edit what generates it`); continue; }
  } catch { /* not a directory, or unreadable: the surface check below reports it */ }
  let st;
  try { st = statSync(s); } catch (e) { console.log(`NOT CHECKED: ${s} does not exist`); missing++; continue; }
  const files = st.isDirectory() ? walk(s) : [s];
  const sh = shadowed(files);
  const hits = files.flatMap(scanFile).filter((h) => !sh[h.kind]);
  /* A prompt cannot work outside a browser. confirm and alert cannot work on Android, and do work in
     Electron. Severity follows the shell the surface ships on, not the kind alone. */
  /* Exact name first, then the longest declared prefix: a surface named by directory (android) and one
     named by its page (android/sentrix) are the same product, and the manifest should not have to list
     both spellings. */
  let declared = surfacePlatform[s];
  if (!declared) {
    /* A surface named by a path (gateproof/before/sentrix-desk-src) is the same product as one named by its
       directory (sentrix-desk-src): match on any path segment, longest key first. */
    const parts = s.split('/');
    const key = Object.keys(surfacePlatform)
      .filter((k) => s === k || s.startsWith(k + '/') || k.startsWith(s + '/') || parts.includes(k))
      .sort((a, b) => b.length - a.length)[0];
    if (key) declared = surfacePlatform[key];
  }
  const platform = (declared || 'unknown').toLowerCase();
  for (const h of hits) {
    h.severity = platform === 'not shipped' || platform === 'not deployed' ? 'NOT-SHIPPED'
      : (h.kind === 'prompt' || platform.includes('android')) ? 'BROKEN'
      : platform === 'unknown' ? 'UNKNOWN-SHELL' : 'CONSISTENCY';
  }
  for (const [name, at] of Object.entries(sh)) console.log(`   note: ${s} defines its own ${name}() at ${at.file}:${at.line}; calls to it are not native dialogs`);
  perSurface.push([s, hits]);
  total += hits.length;
}
for (const [s, hits] of perSurface) {
  const byKind = hits.reduce((a, h) => (a[h.kind] = (a[h.kind] || 0) + 1, a), {});
  console.log(`${s}: ${hits.length} call(s) ${JSON.stringify(byKind)}`);
  for (const h of hits) console.log(`   ${h.file}:${h.line}  ${h.kind}(  [${h.severity}]`);
}
const sev = {};
for (const [, hits] of perSurface) for (const h of hits) sev[h.severity] = (sev[h.severity] || 0) + 1;
console.log(`\ntotal ${total} call(s) across ${perSurface.length} surface(s)` + (missing ? `; ${missing} surface(s) NOT CHECKED` : '') + (total ? ` - ${Object.entries(sev).map(([k, n]) => `${k} ${n}`).join(', ')}` : ''));

/* A baseline is a ratchet, not a permission. Each surface may not exceed the count recorded for it, a
   surface that is not recorded may not have any, and a surface that improved is printed so the baseline
   can be tightened. Without a baseline every call fails, which is what a surface with no debt gets. */
const baselinePath = opt('baseline', '');
if (baselinePath) {
  let base = {};
  try { base = JSON.parse(readFileSync(baselinePath, 'utf8')); }
  catch (e) { console.error(`no-native-dialogs: cannot read baseline ${baselinePath}: ${e.message}`); process.exit(2); }

  /* The baseline may only shrink: a lane that adds an entry to get green is caught here, not by whoever
     reads the diff. The same file at the previous commit is the record of what was already owed. */
  const debt = (b) => {
    let n = 0;
    for (const [k, v] of Object.entries(b)) if (!k.startsWith('_') && v && typeof v === 'object') for (const x of Object.values(v)) n += Number(x) || 0;
    return n;
  };
  if (debt(base) === 0) {
    console.log('baseline: empty - the ratchet is over, this run fails on any call');
  } else {
    try {
      const prev = execFileSync('git', ['show', `HEAD~1:${baselinePath}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const before = JSON.parse(prev);
      const grown = [], born = [];
      for (const [surf, kinds] of Object.entries(base)) {
        if (surf.startsWith('_') || !kinds || typeof kinds !== 'object') continue;
        const isNew = !(surf in before);
        for (const [kind, n] of Object.entries(kinds)) {
          const was = (before[surf] && before[surf][kind]) || 0;
          /* A SURFACE APPEARING FOR THE FIRST TIME IS NOT A RAISE. The ratchet exists so a lane cannot lift a
             number to get green; a product whose pages nobody had counted before is a first record, and
             refusing it would leave that product either unrecorded or falsely counted as clean. It is printed
             with the lane that owns it, so the new debt is named rather than absorbed. */
          if (Number(n) > Number(was)) {
            if (isNew) born.push(`${surf}: ${kind} ${n} (this surface is not in the previous baseline)`);
            else grown.push(`${surf}: ${kind} ${was} -> ${n}`);
          }
        }
      }
      for (const b of born) console.log(`new surface recorded: ${b} - named in the baseline with its owner, not passed silently`);
      if (grown.length) {
        console.error('no-native-dialogs: the baseline may only shrink, and this commit grew it:');
        for (const g of grown) console.error(`  ${g}`);
        console.error('  An entry is not a way to get green. Fix the call, or explain the new debt in the diff.');
        process.exit(1);
      }
    } catch { /* no previous version of the file, or not a git work tree: nothing to compare */ }
  }
  const worse = [], better = [];
  for (const [s, hits] of perSurface) {
    const now = hits.reduce((a, h) => (a[h.kind] = (a[h.kind] || 0) + 1, a), {});
    const was = base[s] || {};
    for (const kind of ['prompt', 'confirm', 'alert']) {
      const n = now[kind] || 0, b = was[kind] || 0;
      if (n > b) worse.push(`${s}: ${kind} ${b} -> ${n}`);
      if (n < b) better.push(`${s}: ${kind} ${b} -> ${n}`);
    }
    for (const kind of Object.keys(was)) if (!(kind in now) && was[kind] > 0) better.push(`${s}: ${kind} ${was[kind]} -> 0`);
  }
  for (const b of better) console.log(`improved: ${b} - tighten the baseline`);
  if (worse.length) { console.error('regressed against the baseline:'); for (const w of worse) console.error(`  ${w}`); process.exit(1); }
  console.log(`baseline: no surface is worse than ${baselinePath}${missing ? `; ${missing} surface(s) NOT CHECKED` : ''}`);
  process.exit(missing ? 1 : 0);
}

process.exit(total || missing ? 1 : 0);
