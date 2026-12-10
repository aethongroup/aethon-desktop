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

const RETIRED = 'aethongroup.pages.dev';
const WORKER = 'forge-publish.aethongroup.workers.dev';
const KNOWN = [{
  file: 'package.json', text: 'hello@aethongroup.pages.dev', count: 2,
  note: 'author email and linux maintainer in the installer metadata use the retired domain as a mail domain; the build workflows write the same value in by hand. Waiting on the address that replaces it.',
}];

function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === '.git' || e.name === 'dist' ? [] : walk(p);
    return [p];
  });
}

function check(dir) {
  const problems = [];
  const knownLeft = [];
  const page = path.join(dir, 'app', 'index.html');
  if (!fs.existsSync(page)) return { problems: [`${page} does not exist, so nothing below was checked`], knownLeft, notChecked: [] };
  const html = fs.readFileSync(page, 'utf8');

  // 1. the retired domain, across every text file in the tree
  for (const f of walk(dir)) {
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
    if (!text.includes(RETIRED)) continue;
    // Strip the worker URL before counting. Subtracting one count from another let a second allowed
    // URL hide a new retired one, which is the kind of arithmetic a gate must not do.
    let bad = (text.split(WORKER).join('').split(RETIRED).length - 1);
    if (bad === 0) continue;
    const rel = path.relative(dir, f).split(path.sep).join('/');
    const k = KNOWN.find((x) => x.file === rel);
    if (k) {
      const n = text.split(k.text).length - 1;
      if (n > 0) { knownLeft.push(`${rel}: ${n} x ${k.text} - ${k.note}`); bad -= Math.min(n, k.count); }
    }
    if (bad > 0) problems.push(`${rel}: ${bad} reference(s) to the retired domain ${RETIRED}`);
  }

  // 2. the product name
  if (/Forge AI/.test(html)) problems.push('app/index.html: "Forge AI" is back; the product is named FORGE and nothing else');

  // 3. the picker comes from the manifest, and every language it offers has a dictionary
  if (!html.includes('i18n/index.json')) problems.push('app/index.html: the picker no longer reads i18n/index.json, so it is a hand-typed list again');
  if (!/HAVE_PACKS/.test(html)) problems.push('app/index.html: no HAVE_PACKS, so nothing tracks which languages have a dictionary behind them');
  const man = path.join(dir, 'app', 'i18n', 'index.json');
  const notChecked = [];
  if (!fs.existsSync(man)) notChecked.push('app/i18n/index.json is not in this tree (the packs come from the packs release), so "every offered language has a dictionary" was NOT CHECKED here; the picker-from-manifest check above still ran');
  if (fs.existsSync(man)) {
    let codes = [];
    try {
      const d = JSON.parse(fs.readFileSync(man, 'utf8'));
      codes = (d.languages || d.have || []).filter((c) => typeof c === 'string');
    } catch (e) { problems.push(`app/i18n/index.json does not parse: ${e.message}`); }
    if (!codes.length) problems.push('app/i18n/index.json lists no languages, so the picker has nothing to offer and this check proved nothing');
    for (const c of codes) {
      if (c === 'en' || c === 'ar') continue;
      if (!fs.existsSync(path.join(dir, 'app', 'i18n', `${c}.json`))) problems.push(`app/i18n/index.json offers ${c} but app/i18n/${c}.json does not exist`);
    }
  }

  // 4. follow the phone clears the key.
  // Scoped to the auto branch, not to the file: the page defines pickLang twice (the first is replaced
  // later), so "somewhere in this file a forge-tl key is removed" stays true after the live branch is
  // broken - which is what the self-test found here before this check was narrowed.
  const autoBranches = html.split('if(c==="auto")').slice(1).map((t) => {
    const i = t.indexOf('return');
    return i > -1 ? t.slice(0, i + 6) : t.slice(0, 600);
  });
  if (!autoBranches.length) problems.push('app/index.html: no "auto" (follow the phone) branch found at all, so nothing offers the phone language');
  autoBranches.forEach((b, i) => {
    const n = i + 1;
    if (!/removeItem\(\s*["']forge-tl["']\s*\)/.test(b)) problems.push(`app/index.html: follow-the-phone branch ${n} does not clear forge-tl, so the app cannot go back to the phone language`);
    if (/setItem\(\s*["']forge-tl["']/.test(b)) problems.push(`app/index.html: follow-the-phone branch ${n} stores a language instead of clearing the key`);
  });

  // 5. the privacy wording
  if (!html.includes('The image files themselves are not sent.')) problems.push('app/index.html: the corrected privacy sentence is gone ("The image files themselves are not sent."), so the claim that images are never sent may be back');
  if (/never (send|sends|sent)\s+(your\s+)?(images|photos|screenshots)/i.test(html)) problems.push('app/index.html: the page promises images are never sent, which is not true of the feature that reads text from them');

  return { problems, knownLeft, notChecked };
}

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const dir = arg('dir', 'forge-desk-src');

if (process.argv.includes('--self-test')) {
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

const { problems, knownLeft, notChecked } = check(dir);
for (const k of knownLeft) console.log(`known exception: ${k}`);
for (const n of notChecked) console.log(`NOT CHECKED: ${n}`);
if (problems.length) {
  console.error(`FAIL: FORGE desk source (${dir})\n  ${problems.join('\n  ')}`);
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
