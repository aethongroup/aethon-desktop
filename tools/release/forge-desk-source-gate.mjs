#!/usr/bin/env node
// The things FORGE desk's language and privacy work established, checked instead of remembered.
//
//   node tools/release/forge-desk-source-gate.mjs            check forge-desk-src
//   node tools/release/forge-desk-source-gate.mjs --dir X    check another tree
//   node tools/release/forge-desk-source-gate.mjs --self-test
//
// Why this exists: that work landed as a patch that was verified by reading a diff and grepping it by
// hand, and FORGE desk has no deploy script to put a gate in front of - every FORGE workflow is
// workflow_dispatch, so nothing runs unless somebody asks. A promise kept by hand comes back the next
// time the page is edited, so it is written down here and run on every push from workflow-hygiene.
//
// What it holds:
//   1. The retired pages domain is gone. forge-publish.aethongroup.workers.dev is a worker URL, not the
//      retired pages domain, and stays.
//   2. One product name: no "Forge AI".
//   3. The language picker is built from the manifest (i18n/index.json), not a hand-typed list, so it
//      cannot offer a language the app has no dictionary for; and every code it does offer has a file.
//   4. The follow-the-phone row still works by clearing the stored key. Storing a value instead is a
//      different feature that cannot be undone from inside the app.
//   5. The privacy sentence still says what is true: the image files are not sent, the text read from
//      them is. The old wording claimed images were never sent, which was not true of the feature.
//
// One known exception is named rather than silenced: package.json gives the installer metadata an email
// at the retired domain, and the build workflows rewrite that same value in by hand. It is printed on
// every run until somebody supplies the address that replaces it, and it does not fail the run. Any
// OTHER reference to the retired domain fails.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { formatFinding } from '../ci/findings.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

/* Every finding is printed through tools/ci/findings.mjs, in the shape gate-vs-base reads:

     forge-desk-src/app/index.html:41  "Forge AI" is back; the product is named FORGE and nothing else

   The line is where the thing that is wrong sits in the file. Where the wrong thing is a sentence that is
   MISSING, there is no line to point at, so the finding prints line 0 and the module says the position is
   unknown - it does not point at the nearest line and call it the place. */
const at = (text, needle) => {
  if (!needle) return 0;
  const i = String(text).indexOf(needle);
  return i < 0 ? 0 : String(text).slice(0, i).split('\n').length;
};
const atRe = (text, m) => (m && typeof m.index === 'number') ? text.slice(0, m.index).split('\n').length : 0;

const RETIRED = 'aethongroup.pages.dev';
const WORKER = 'forge-publish.aethongroup.workers.dev';
/* The address the installer metadata carries, stated here so the next person does not have to infer it
   from the value. It is not a working mailbox: it mirrors the company's pages domain because that is
   what was there before, and nobody should read it as a support address. A real one is a separate
   change and belongs to the person who owns the mailbox, not to this check. */
const ADDRESS = 'hello@datumhq.pages.dev';

function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === '.git' || e.name === 'dist' ? [] : walk(p);
    return [p];
  });
}

function check(dir) {
  const problems = [];
  const notes = [];
  const f = (rel) => path.posix.join(dir.split(path.sep).join('/'), rel);
  const page = path.join(dir, 'app', 'index.html');
  if (!fs.existsSync(page)) {
    return { problems: [formatFinding(f('app/index.html'), 0,
      'does not exist, so nothing in the FORGE desk source was checked')], notes: [], notChecked: [] };
  }
  const html = fs.readFileSync(page, 'utf8');

  // 1. the retired domain, across every text file in the tree. No exceptions: the one that used to be
  // excused here was the installer metadata's mail domain, and it is now the company's own address.
  for (const file of walk(dir)) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    if (!text.includes(RETIRED)) continue;
    // Strip the worker URL before counting. Subtracting one count from another let a second allowed
    // URL hide a new retired one, which is the kind of arithmetic a gate must not do.
    const hits = (text.split(WORKER).join('').split(RETIRED).length - 1);
    if (hits === 0) continue;
    const rel = path.relative(dir, file).split(path.sep).join('/');
    problems.push(formatFinding(f(rel), at(text, RETIRED),
      `${hits} reference(s) to the retired domain ${RETIRED}`));
  }

  // 1b. and the address that is there instead is the one that was chosen, so a later edit to some
  // other pages address is not silently accepted as "not the retired one".
  const pkg = path.join(dir, 'package.json');
  if (fs.existsSync(pkg)) {
    const pj = fs.readFileSync(pkg, 'utf8');
    if (!pj.includes(ADDRESS)) problems.push(formatFinding(f('package.json'), 0,
      `the installer metadata no longer carries ${ADDRESS}, which is the address that was chosen to replace the retired one`));
  } else problems.push(formatFinding(f('package.json'), 0, 'is not in this tree, so the installer metadata was NOT CHECKED'));

  // 2. the product name
  const forgeAi = /Forge AI/.exec(html);
  if (forgeAi) problems.push(formatFinding(f('app/index.html'), atRe(html, forgeAi),
    '"Forge AI" is back; the product is named FORGE and nothing else'));

  // 3. the picker comes from the manifest, and every language it offers has a dictionary
  if (!html.includes('i18n/index.json')) problems.push(formatFinding(f('app/index.html'), 0,
    'the picker no longer reads i18n/index.json, so it is a hand-typed list again'));
  if (!/HAVE_PACKS/.test(html)) problems.push(formatFinding(f('app/index.html'), 0,
    'no HAVE_PACKS, so nothing tracks which languages have a dictionary behind them'));
  const man = path.join(dir, 'app', 'i18n', 'index.json');
  const notChecked = [];
  if (!fs.existsSync(man)) notChecked.push('app/i18n/index.json is not in this tree (the packs come from the packs release), so "every offered language has a dictionary" was NOT CHECKED here; the picker-from-manifest check above still ran');
  if (fs.existsSync(man)) {
    const manText = fs.readFileSync(man, 'utf8');
    let codes = [];
    try {
      const d = JSON.parse(manText);
      codes = (d.languages || d.have || []).filter((c) => typeof c === 'string');
    } catch (e) {
      problems.push(formatFinding(f('app/i18n/index.json'), 0, `does not parse: ${e.message}`));
    }
    if (!codes.length) problems.push(formatFinding(f('app/i18n/index.json'), 0,
      'lists no languages, so the picker has nothing to offer and this check proved nothing'));
    for (const c of codes) {
      if (c === 'en' || c === 'ar') continue;
      if (!fs.existsSync(path.join(dir, 'app', 'i18n', `${c}.json`))) problems.push(formatFinding(
        f('app/i18n/index.json'), at(manText, `"${c}"`), `offers ${c} but app/i18n/${c}.json does not exist`));
    }
  }

  // 4. follow the phone clears the key.
  // Scoped to the auto branch, not to the file: the page defines pickLang twice (the first is replaced
  // later), so "somewhere in this file a forge-tl key is removed" stays true after the live branch is
  // broken - which is what the self-test found here before this check was narrowed.
  const autoAt = [];
  for (let i = html.indexOf('if(c==="auto")'); i > -1; i = html.indexOf('if(c==="auto")', i + 1)) autoAt.push(i);
  const autoBranches = autoAt.map((i) => {
    const t = html.slice(i);
    const r = t.indexOf('return');
    return r > -1 ? t.slice(0, r + 6) : t.slice(0, 600);
  });
  if (!autoBranches.length) problems.push(formatFinding(f('app/index.html'), 0,
    'no "auto" (follow the phone) branch found at all, so nothing offers the phone language'));
  autoBranches.forEach((b, i) => {
    const n = i + 1;
    const line = html.slice(0, autoAt[i]).split('\n').length;
    if (!/removeItem\(\s*["']forge-tl["']\s*\)/.test(b)) problems.push(formatFinding(f('app/index.html'), line,
      `follow-the-phone branch ${n} does not clear forge-tl, so the app cannot go back to the phone language`));
    if (/setItem\(\s*["']forge-tl["']/.test(b)) problems.push(formatFinding(f('app/index.html'), line,
      `follow-the-phone branch ${n} stores a language instead of clearing the key`));
  });

  // 5. the privacy wording
  if (!html.includes('The image files themselves are not sent.')) problems.push(formatFinding(f('app/index.html'), 0,
    'the corrected privacy sentence is gone ("The image files themselves are not sent."), so the claim that images are never sent may be back'));
  const never = /never (send|sends|sent)\s+(your\s+)?(images|photos|screenshots)/i.exec(html);
  if (never) problems.push(formatFinding(f('app/index.html'), atRe(html, never),
    'the page promises images are never sent, which is not true of the feature that reads text from them'));

  return { problems, notes, notChecked };
}

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const dir = arg('dir', 'forge-desk-src');

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  // A gate that cannot see a planted defect reports a clean tree as loudly as a real one. Each case
  // below is a defect this gate exists for, planted in a copy, and must fail; the baseline must pass.
  if (!fs.existsSync(dir)) { console.error(`FAIL: ${dir} does not exist, so the self-test proved nothing`); process.exit(3); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-gate-'));
  const cases = [
    ['baseline', null, false],
    ['a retired-domain link added to the page', (d) => {
      const p = path.join(d, 'app', 'index.html');
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('</head>', `<link href="https://${RETIRED}/x.css"></head>`));
    }, true],
    ['the retired domain added next to the allowed worker URL', (d) => {
      const p = path.join(d, 'app', 'index.html');
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(WORKER, `${WORKER} ${RETIRED}`));
    }, true],
    ['"Forge AI" reintroduced', (d) => {
      const p = path.join(d, 'app', 'index.html');
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('<body', '<div>Forge AI</div><body'));
    }, true],
    ['the privacy sentence reverted to the false claim', (d) => {
      const p = path.join(d, 'app', 'index.html');
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('The image files themselves are not sent.', 'Your images are never sent anywhere.'));
    }, true],
    ['the live follow-the-phone branch stores a value instead of clearing the key', (d) => {
      const p = path.join(d, 'app', 'index.html');
      const s = fs.readFileSync(p, 'utf8');
      const at = s.lastIndexOf('if(c==="auto")');
      if (at < 0) throw new Error('no auto branch in the page to mutate');
      const head = s.slice(0, at), tail = s.slice(at);
      const hit = tail.match(/removeItem\(\s*["']forge-tl["']\s*\)/);
      if (!hit) throw new Error('the live auto branch does not clear forge-tl, so this case has nothing to plant');
      fs.writeFileSync(p, head + tail.replace(hit[0], 'setItem("forge-tl","en")'));
    }, true],
    ['the retired domain back in the installer metadata', (d) => {
      const p = path.join(d, 'package.json');
      if (!fs.existsSync(p)) throw new Error('package.json is not in this tree, so this case has nothing to plant');
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(ADDRESS, `hello@${RETIRED}`));
    }, true],
    ['a manifest language with no dictionary file', (d) => {
      // Written rather than read: this tree carries no packs at all (they come from the packs release),
      // so a case that needed a manifest already here would silently test nothing.
      const p = path.join(d, 'app', 'i18n', 'index.json');
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, JSON.stringify({ languages: ['en', 'ar', 'xx-NOPE'] }));
    }, true],
  ];
  let failed = 0;
  for (const [name, mutate, wantFail] of cases) {
    const d = path.join(tmp, name.replace(/[^a-z0-9]+/gi, '-'));
    fs.cpSync(dir, d, { recursive: true });
    try { if (mutate) mutate(d); } catch (e) {
      console.error(`FAIL self-test / ${name}: could not plant the defect: ${e.message}`);
      failed += 1; continue;
    }
    const r = check(d);
    const got = r.problems.length > 0;
    if (got !== wantFail) {
      console.error(`FAIL self-test / ${name}: expected ${wantFail ? 'a failure' : 'a pass'}, got ${got ? 'a failure' : 'a pass'}` + (got ? `\n  ${r.problems.join('\n  ')}` : ''));
      failed += 1;
    } else console.log(`ok self-test / ${name}: ${wantFail ? 'caught' : 'passes'}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  if (failed) { console.error(`FAIL: ${failed} self-test case(s) did not behave; this gate is not trustworthy`); process.exit(1); }
  console.log(`ok: the gate still catches all ${cases.length - 1} planted defects and passes the real tree`);
  process.exit(0);
}

const { problems, notes, notChecked } = check(dir);
for (const n of notes) console.log(`note: ${n}`);
console.log(`note: the installer metadata carries ${ADDRESS}. It is not a working mailbox - it mirrors the company's pages domain and is not a support address.`);
for (const n of notChecked) console.log(`NOT CHECKED: ${n}`);
if (problems.length) {
  for (const p of problems) console.log(p);
  console.error(`FAIL: FORGE desk source (${dir}): ${problems.length} finding(s)`);
  process.exit(1);
}
// The summary says only what ran. A line that claims the dictionary check while the line above says it
// was not checked is how a green run comes to mean more than it measured.
const held = [
  'retired pages domain gone (the worker URL excepted)',
  'one product name',
  'picker built from the manifest',
  notChecked.some((n) => n.includes('every offered language')) ? 'a dictionary behind every offered code: NOT CHECKED' : 'a dictionary behind every offered code',
  'follow-the-phone clears its key',
  'privacy sentence states what is actually sent',
];
console.log('ok: FORGE desk source holds - ' + held.join(', '));
