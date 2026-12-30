#!/usr/bin/env node
/*
 * Move a product's number, and rebuild everything that derives from it, in one command.
 *
 *   node tools/release/bump-version.mjs --product ident --to 2.2.73 [--dry-run]
 *
 * Why this exists. On 2026-12-20 the IDENT number moved to 2.2.72 to get the phone onto the page the site
 * served, and two release runs then died on the same line: the phone page under android/sentrix/assets was
 * generated from a console that had moved with the number, and nobody had regenerated it. The check that
 * caught it was right both times, and that is the problem - the trap was only ever caught after the fact, by
 * a red run, in a workflow that had already spent ten minutes. A number that three artefacts derive from
 * should move in one step that rebuilds all three and refuses to leave them disagreeing.
 *
 * The steps are declared in tools/release/products.json under the product's `bump`, so a second product is a
 * data change rather than a copy of this file: `rebuild` is the list of commands that regenerate what the
 * number reaches, and `stamp` is the web tree whose build id is derived from the tree's own bytes.
 *
 * Refusals, each with a case in --self-test:
 *   - a product with no version_from has no authority for its number, so nothing here can move it
 *   - a --to that is not above the current number (a number cannot be walked back once it ships)
 *   - a rebuild step that fails
 *   - generated copies that still disagree after the rebuild
 *
 * And a bump against a fixture vocabulary (--products pointing anywhere but this repository's own file) runs
 * none of the repo-wide steps: no web stamp, no label check, no generated-copies update. It writes the number
 * into the file the fixture names and stops there. The self-test is the reason that rule exists: on
 * 2026-12-28 it was found rewriting android/sentrix/assets/index.html, green, from a case that bumped a
 * product in a temp file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const PRODUCTS = opt('products', 'tools/release/products.json');
/* IS THIS A BUMP OF THE REPOSITORY'S OWN VOCABULARY, OR OF A FIXTURE?
 * The steps at the end of a bump are repo-wide: they restamp web trees, regenerate every generated copy and
 * read git status. On 2026-12-28 the self-test was found doing exactly that - a case bumped a product in a
 * temp products.json and the child then ran `generated-copies.mjs --update` over the real tree, rewriting the
 * build stamp in android/sentrix/assets/index.html. Nothing failed; the run was green and the tree was dirty.
 * A fixture vocabulary names files in a temp directory, so the repo-wide steps are skipped for it, by name. */
const REPO_PRODUCTS = path.resolve('tools/release/products.json');
const OWN_VOCABULARY = path.resolve(PRODUCTS) === REPO_PRODUCTS;

/* the number as three integers, so "above" is arithmetic rather than string order */
const parts = (v) => String(v || '').split('.').map((x) => parseInt(x, 10));
const above = (a, b) => {
  const x = parts(a), y = parts(b);
  if (x.length !== 3 || y.length !== 3 || x.some(Number.isNaN) || y.some(Number.isNaN)) return null;
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

const CASES_DECLARED = 16;
if (argv.includes('--self-test')) {
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bump-'));
  let cases = 0, failed = 0;
  const check = (name, ok, detail) => {
    console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name}${ok ? '' : ' -> ' + detail}`);
    if (ok) cases += 1; else failed += 1;
  };
  const run = (args) => {
    try {
      return { code: 0, out: execFileSync(process.execPath, [new URL(import.meta.url).pathname, ...args], { encoding: 'utf8', stdio: 'pipe' }) };
    } catch (e) {
      return { code: e.status == null ? -1 : e.status, out: String(e.stderr || '') + String(e.stdout || '') };
    }
  };
  const pkg = (name, version) => { const p = path.join(dir, name + '.json'); fs.writeFileSync(p, JSON.stringify({ name, version }, null, 2) + '\n'); return p; };
  const products = (obj) => { const p = path.join(dir, 'products.json'); fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n'); return p; };

  const noAuthority = products({ p1: { version_from: null } });
  /* THE GUARD ITSELF, BOTH WAYS. The parent process runs without --products, so it is reading the
     repository's own vocabulary and the repo-wide steps are NOT skipped for it; the children above all run
     against temp vocabularies and are. If this ever reads false, the real steps stop running silently. */
  check('the repository vocabulary is recognised, so a real bump still runs the repo-wide steps',
    OWN_VOCABULARY === true, `OWN_VOCABULARY=${OWN_VOCABULARY} for ${PRODUCTS}`);

  const r1 = run(['--product', 'p1', '--to', '9.9.9', '--products', noAuthority]);
  check('a product with no version authority is refused', r1.code === 2 && /no version authority/.test(r1.out), `${r1.code} ${r1.out.slice(0, 120)}`);

  const vf = pkg('pkg-a', '1.2.3');
  const same = products({ p1: { version_from: vf, bump: { rebuild: [] } } });
  const r2 = run(['--product', 'p1', '--to', '1.2.3', '--products', same]);
  check('a --to equal to the current number is refused', r2.code === 2 && /not above/.test(r2.out), `${r2.code} ${r2.out.slice(0, 120)}`);
  const r3 = run(['--product', 'p1', '--to', '1.2.2', '--products', same]);
  check('a --to below the current number is refused', r3.code === 2 && /not above/.test(r3.out), `${r3.code} ${r3.out.slice(0, 120)}`);

  const r4 = run(['--product', 'p1', '--to', '1.2.4', '--products', same, '--dry-run']);
  check('a dry run writes nothing', r4.code === 0 && JSON.parse(fs.readFileSync(vf, 'utf8')).version === '1.2.3', `${r4.code} ${fs.readFileSync(vf, 'utf8')}`);

  /* the case that matters: a rebuild step that fails must stop the bump and say which step */
  const bad = products({ p1: { version_from: vf, bump: { rebuild: ['false'] } } });
  const r5 = run(['--product', 'p1', '--to', '1.2.4', '--products', bad]);
  check('a rebuild step that fails stops the bump and names the step', r5.code === 3 && /rebuild step failed/.test(r5.out), `${r5.code} ${r5.out.slice(0, 160)}`);

  /* a payload can be named by more than one field in the same file. alhayat-room's page stamp and service
     worker cache are built from webVersion while its package number is version: a bump that moved only the
     second left the label behind and the deploy gate refused it twice on 2026-12-20. The block names the
     fields, so the fix is data rather than another special case here. */
  const two = path.join(dir, 'two.json');
  fs.writeFileSync(two, JSON.stringify({ version: '3.1.0', webVersion: '3.1.0', versionName: '3.0.9' }, null, 2) + '\n');
  const both = products({ p2: { version_from: two, bump: { rebuild: [], fields: ['version', 'webVersion'] } } });
  const r6 = run(['--product', 'p2', '--to', '3.1.1', '--products', both]);
  const two2 = JSON.parse(fs.readFileSync(two, 'utf8'));
  check('a bump moves every field the block names, and only those',
    r6.code === 0 && two2.version === '3.1.1' && two2.webVersion === '3.1.1' && two2.versionName === '3.0.9',
    `${r6.code} ${JSON.stringify(two2)}`);

  /* a sibling INTEGER that encodes the same number - datum-tv's versionCode is 1.0.6 as 10006 - must move
     with it, or the site and the installed app disagree about which number they are on. */
  const three = path.join(dir, 'three.json');
  fs.writeFileSync(three, JSON.stringify({ version: '1.0.6', versionCode: 10006 }, null, 2) + '\n');
  const numeric = products({ p4: { version_from: three, bump: { rebuild: [], fields: ['version', 'versionCode'] } } });
  const r8 = run(['--product', 'p4', '--to', '1.0.7', '--products', numeric]);
  const three2 = JSON.parse(fs.readFileSync(three, 'utf8'));
  check('an integer that encodes the number moves with it, as an integer',
    r8.code === 0 && three2.version === '1.0.7' && three2.versionCode === 10007,
    `${r8.code} ${JSON.stringify(three2)}`);

  fs.writeFileSync(three, JSON.stringify({ version: '1.0.7', versionCode: 999 }, null, 2) + '\n');
  const r9 = run(['--product', 'p4', '--to', '1.0.8', '--products', numeric]);
  check('an integer that does not encode the current number is refused, not overwritten',
    r9.code === 2 && /does not encode/.test(r9.out), `${r9.code} ${r9.out.slice(0, 160)}`);

  const wrong = products({ p3: { version_from: two, bump: { rebuild: [], fields: ['version', 'noSuchField'] } } });
  const r7 = run(['--product', 'p3', '--to', '3.1.2', '--products', wrong]);
  check('a field the block names that the file does not carry is refused, not skipped',
    r7.code === 2 && /no "noSuchField" field/.test(r7.out), `${r7.code} ${r7.out.slice(0, 160)}`);

  /* THE TWO SHAPES THAT HAD NO WRITER. A key=value authority (nur-version.txt) and a copy the build system
     needs its own version of (a gradle file, an AndroidManifest). Both were sentences in commit messages
     before this: "the gradle copy follows" had nothing that made it follow. */
  const kv = path.join(dir, 'nur-version.txt');
  const gradle = path.join(dir, 'build.gradle');
  fs.writeFileSync(kv, "# Nur's version\nversion=1.0.20\nversion_code=10020\n");
  fs.writeFileSync(gradle, 'defaultConfig {\n  versionCode 10020\n  versionName "1.0.20"\n}\n');
  const kvp = products({ nur: { version_from: kv, bump: { rebuild: [], copies: [{ file: gradle, name: 'versionName', code: 'versionCode' }] } } });
  const r10 = run(['--product', 'nur', '--to', '1.0.21', '--products', kvp]);
  const kv2 = fs.readFileSync(kv, 'utf8');
  const g2 = fs.readFileSync(gradle, 'utf8');
  check('a key=value authority moves version and version_code together',
    r10.code === 0 && /^version=1\.0\.21$/m.test(kv2) && /^version_code=10021$/m.test(kv2), `${r10.code} ${JSON.stringify(kv2)}`);
  check('and the copy the build system needs follows it',
    /versionName "1\.0\.21"/.test(g2) && /versionCode 10021/.test(g2), JSON.stringify(g2));

  fs.writeFileSync(gradle, 'defaultConfig {\n  versionCode 10021\n  versionName "1.0.19"\n}\n');
  const r11 = run(['--product', 'nur', '--to', '1.0.22', '--products', kvp]);
  check('a copy that has already drifted from the number is refused, not overwritten',
    r11.code === 2 && /says 1\.0\.19 and nur is at 1\.0\.21/.test(r11.out), `${r11.code} ${r11.out.slice(0, 200)}`);

  /* THE ENTRY TRAVELS WITH THE NUMBER. Run 52804461581 died at "CHANGELOG.md has no entry for 2.2.102" because
     the number had been moved by a web fix and nothing moved with it. The section is written here, as a TODO,
     and the prose is written at the cut from the diff. */
  const clDir = fs.mkdtempSync(path.join(dir, 'cl-'));
  const clAuth = path.join(clDir, 'package.json');
  fs.writeFileSync(clAuth, JSON.stringify({ name: 'p', version: '3.0.0' }, null, 2) + '\n');
  const clFile = path.join(clDir, 'CHANGELOG.md');
  fs.writeFileSync(clFile, '# Changelog\n\n## 3.0.0 - 2026-12-01\n- the previous entry // السابق\n');
  const clProducts = products({ p: { version_from: clAuth, bump: { rebuild: [] } } });
  const r14 = run(['--product', 'p', '--to', '3.0.1', '--products', clProducts]);
  const clAfter = fs.readFileSync(clFile, 'utf8');
  check('a changelog beside the authority gets a section for the new number, in the same run',
    r14.code === 0 && /^## 3\.0\.1 - \d{4}-\d{2}-\d{2}$/m.test(clAfter) && /- TODO what changed, in English \/\/ TODO بالعربي/.test(clAfter),
    `${r14.code} ${JSON.stringify(clAfter.slice(0, 200))}`);
  check('and the new section is above the one it replaces, because the newest entry is the one a release reads',
    clAfter.indexOf('## 3.0.1') < clAfter.indexOf('## 3.0.0'), 'order');

  const declaredMissing = products({ p: { version_from: clAuth, bump: { rebuild: [], changelog: path.join(clDir, 'NOPE.md') } } });
  const r16 = run(['--product', 'p', '--to', '3.0.2', '--products', declaredMissing]);
  check('a changelog the bump block declares and the tree does not have is refused, not skipped',
    r16.code === 2 && /declares its changelog at .*NOPE\.md and it is not there/.test(r16.out), `${r16.code} ${r16.out.slice(0, 200)}`);

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`CASES RUN: ${cases} of ${CASES_DECLARED}`);
  process.exit(failed || cases !== CASES_DECLARED ? 1 : 0);
}

const PRODUCT = opt('product', '');
const TO = opt('to', '');
const DRY = argv.includes('--dry-run');
if (!PRODUCT || !TO) { console.error('FAIL: --product and --to are required. usage: bump-version.mjs --product <name> --to <x.y.z> [--dry-run]'); process.exit(2); }
if (parts(TO).length !== 3 || parts(TO).some(Number.isNaN)) { console.error(`FAIL: --to must be x.y.z, got "${TO}"`); process.exit(2); }

let all;
try { all = JSON.parse(fs.readFileSync(PRODUCTS, 'utf8')); } catch (e) { console.error(`FAIL: ${PRODUCTS} could not be read: ${e.message}`); process.exit(2); }
const entry = all[PRODUCT];
if (!entry || typeof entry !== 'object') { console.error(`FAIL: ${PRODUCT} is not in ${PRODUCTS}, so what its number reaches is not written down anywhere`); process.exit(2); }
const FROM = entry.version_from;
if (!FROM) {
  console.error(`FAIL: ${PRODUCT} has no version authority: no version_from in ${PRODUCTS}. The number lives in one file, and until that file is named here nothing can move it - add "version_from": "<the package.json that owns the number>".`);
  process.exit(2);
}
/* The authority is either JSON or the two-line key=value form; read it by its shape, the same way the
 * writer below decides how to move it. */
const authRaw = fs.readFileSync(FROM, 'utf8');
const current = /^\s*\{/.test(authRaw)
  ? JSON.parse(authRaw).version
  : (authRaw.match(/^version=(.*)$/m) || [null, ''])[1].trim();
const isAbove = above(TO, current);
if (isAbove === null) { console.error(`FAIL: ${FROM} carries "${current}", which is not x.y.z, so "above" cannot be decided`); process.exit(2); }
if (!isAbove) { console.error(`FAIL: ${TO} is not above ${current}. A number cannot be walked back once it ships.`); process.exit(2); }

const bump = entry.bump || {};
const steps = Array.isArray(bump.rebuild) ? bump.rebuild.slice() : [];
console.log(`${PRODUCT}: ${current} -> ${TO}${DRY ? ' (dry run, nothing is written)' : ''}`);
console.log(`  number lives in ${FROM}`);
console.log(`  fields that name it: ${(Array.isArray(bump.fields) && bump.fields.length ? bump.fields : ['version']).join(', ')}`);
console.log(`  rebuild steps: ${steps.length ? steps.join(' | ') : 'none declared'}`);

if (DRY) {
  console.log(`  would write ${TO} into ${FROM} (${(Array.isArray(bump.fields) && bump.fields.length ? bump.fields : ['version']).join(', ')}), then run the rebuild steps, stamp ${bump.stamp || '(no web tree declared)'}, and refuse if generated copies disagree`);
  process.exit(0);
}

const FIELDS = Array.isArray(bump.fields) && bump.fields.length ? bump.fields.slice() : ['version'];
const src = fs.readFileSync(FROM, 'utf8');
let next = src;
const enc = (v) => { const [a, b, c] = parts(v); return a * 10000 + b * 100 + c; };

/* A NUMBER THAT IS NOT IN JSON. nur-version.txt is the shape half this fleet uses for a number that belongs
 * to the product rather than to one platform's build system - "version=1.0.20" and "version_code=10020" - and
 * this tool refused it with "carries no version field this tool can rewrite", so NUR could not be declared at
 * all: it had an authority and no writer. The same two-line form now moves, with version_code derived from
 * the number the same way a gradle versionCode is, so the two can never disagree.
 * Detected by shape, not by extension: a file whose first non-blank character is not "{" is key=value. */
const isKv = !/^\s*\{/.test(src);
if (isKv) {
  const vRe = /^version=.*$/m;
  const cRe = /^version_code=.*$/m;
  if (!vRe.test(next)) {
    console.error(`FAIL: ${FROM} is not JSON and carries no "version=" line, and ${PRODUCTS} says the number lives in it. A field named here and missing there is a number this tool would silently leave behind.`);
    process.exit(2);
  }
  next = next.replace(vRe, `version=${TO}`);
  if (cRe.test(next)) next = next.replace(cRe, `version_code=${enc(TO)}`);
}
for (const f of (isKv ? [] : FIELDS)) {
  const strRe = new RegExp('("' + f + '"\\s*:\\s*")[^"]*(")');
  const numRe = new RegExp('("' + f + '"\\s*:\\s*)(-?[0-9]+)');
  if (numRe.test(next) && !strRe.test(next)) {
    const had = Number(next.match(numRe)[2]);
    if (had !== enc(current)) {
      console.error(`FAIL: ${FROM} carries ${f} = ${had}, which does not encode the current number ${current} (${enc(current)}), so this tool cannot know how to move it. Move it by hand with the number, or drop it from the field list if it is not the same number.`);
      process.exit(2);
    }
    next = next.replace(numRe, `$1${enc(TO)}`);
    continue;
  }
  if (!strRe.test(next)) {
    console.error(`FAIL: ${FROM} carries no "${f}" field, and ${PRODUCTS} says the number lives in it. Fix the field list in the bump block, not the number: a field named here and missing there is a number this tool would silently leave behind.`);
    process.exit(2);
  }
  next = next.replace(strRe, `$1${TO}$2`);
}
if (next === src) { console.error(`FAIL: ${FROM} carries no "version" field this tool can rewrite, so nothing was changed`); process.exit(2); }
fs.writeFileSync(FROM, next);
console.log(`  wrote ${TO} into ${FROM} (${isKv ? 'version, version_code' : FIELDS.join(', ')})`);

/* THE ENTRY TRAVELS WITH THE NUMBER, IN THE SAME COMMIT. Measured 2026-12-30: the IDENT number moved to 2.2.102
 * inside a web fix at 14:34 and nothing moved with it, so the next cut died at its sixth step with
 * "CHANGELOG.md has no entry for 2.2.102. Add one before releasing." - a number nobody had written notes for,
 * found twenty minutes into a build.
 * The fix is NOT to refuse the move. An entry written before the change is composed from intent, which is how a
 * changelog acquires a sentence nobody can check against the work; the prose belongs at the cut, when the diff
 * exists. So the SECTION is written here, with the number, and release-notes.js refuses it while it is still a
 * TODO, as does tools/release/cut-release.sh - two refusals on one condition, on the two paths a person and a
 * workflow each take, so a placeholder cannot ship as prose.
 * A product with no CHANGELOG beside its authority has nothing to keep in step. A product that DECLARES one and
 * does not have it is a declaration this tool must not skip in silence. */
const CHANGELOG = bump.changelog === undefined ? path.join(path.dirname(FROM), 'CHANGELOG.md') : bump.changelog;
if (bump.changelog === null || CHANGELOG === '') {
  console.log('  changelog: none declared for this product, so no entry travels with the number');
} else if (!fs.existsSync(CHANGELOG)) {
  if (bump.changelog !== undefined) {
    console.error(`FAIL: ${PRODUCT} declares its changelog at ${CHANGELOG} and it is not there, so the number would move and its entry would not`);
    process.exit(2);
  }
  console.log(`  changelog: no CHANGELOG.md beside ${FROM}, so no entry travels with the number`);
} else {
  const clText = fs.readFileSync(CHANGELOG, 'utf8');
  if (new RegExp('^##\\s+' + TO.replace(/\./g, '\\.') + '(\\s|$)', 'm').test(clText)) {
    console.log(`  changelog: ${CHANGELOG} already carries a section for ${TO}, left as it is`);
  } else {
    const day = new Date().toISOString().slice(0, 10);
    const section = `## ${TO} - ${day}\n- TODO what changed, in English // TODO بالعربي\n\n`;
    const at = clText.search(/^##\s/m);
    fs.writeFileSync(CHANGELOG, at < 0 ? clText.replace(/\s*$/, '\n\n') + section : clText.slice(0, at) + section + clText.slice(at));
    console.log(`  changelog: wrote the ${TO} section into ${CHANGELOG} as a TODO, to be written from the diff at the cut`);
  }
}

/* AND THE COPIES THAT DERIVE FROM IT, WHICH HAD NO WRITER EITHER. "the gradle copy follows" was a sentence in
 * a commit message: nur-android-src/app/build.gradle and forge-android-src/AndroidManifest.xml each carry
 * their own copy because the build system needs one, and nothing moved them when the number did. Measured
 * 2026-12-25: NUR's APK packages a web build the site has moved past, FORGE's build refused with "the site
 * serves version 1.0.59 and this APK would be 1.0.58", ORION's gradle said 0.6.37 against a page serving
 * 0.6.38 - three products, one missing step.
 * A copy is declared, not discovered: { file, name, code } with the two labels that file uses. The copy must
 * ALREADY say the current number - a copy that disagrees is a drift this tool refuses to paper over, because
 * silently overwriting it would hide the very thing it exists to catch. */
const COPIES = Array.isArray(bump.copies) ? bump.copies.slice() : [];
for (const c of COPIES) {
  if (!c || !c.file) { console.error('FAIL: a copy in the bump block has no file, so nothing can follow the number'); process.exit(2); }
  if (!fs.existsSync(c.file)) {
    console.error(`FAIL: ${PRODUCT} declares a copy at ${c.file} and it is not there, so the number would move and that copy would not`);
    process.exit(2);
  }
  const body = fs.readFileSync(c.file, 'utf8');
  const nameRe = new RegExp('(' + (c.name || 'versionName') + '\\s+")([^"]*)(")');
  const codeRe = new RegExp('(' + (c.code || 'versionCode') + '\\s+)([0-9]+)');
  const mN = body.match(nameRe);
  const mC = body.match(codeRe);
  if (!mN) {
    console.error(`FAIL: ${c.file} carries no ${c.name || 'versionName'} this tool can rewrite, and ${PRODUCTS} declares it as a copy of the number. Fix the declaration, not the file.`);
    process.exit(2);
  }
  if (mN[2] !== current) {
    console.error(`FAIL: ${c.file} says ${mN[2]} and ${PRODUCT} is at ${current}: the copy has already drifted from the number, so moving both now would hide which one was wrong. Reconcile it by hand once, then let this tool keep them together.`);
    process.exit(2);
  }
  if (mC && Number(mC[2]) !== enc(current)) {
    console.error(`FAIL: ${c.file} carries ${c.code || 'versionCode'} = ${mC[2]}, which does not encode ${current} (${enc(current)}), so this tool cannot know how to move it.`);
    process.exit(2);
  }
  let moved = body.replace(nameRe, `$1${TO}$3`);
  if (mC) moved = moved.replace(codeRe, `$1${enc(TO)}`);
  fs.writeFileSync(c.file, moved);
  console.log(`  wrote ${TO} / ${enc(TO)} into ${c.file} (${c.name || 'versionName'}, ${c.code || 'versionCode'})`);
}

const shell = (cmd) => execFileSync('bash', ['-lc', cmd], { stdio: 'inherit' });
for (const cmd of steps) {
  try { shell(cmd); } catch (e) {
    console.error(`FAIL: rebuild step failed, so the number moved and the artefacts did not: ${cmd}`);
    console.error(`      Fix that step, or move the number back with a commit - a half-moved number is worse than an old one.`);
    process.exit(3);
  }
}
if (bump.stamp && !OWN_VOCABULARY) {
  console.log(`  stamp ${bump.stamp}: skipped - ${PRODUCTS} is not this repository's vocabulary, so this bump does not touch the tree`);
} else if (bump.stamp) {
  try { shell(`node tools/release/stamp-build.mjs --src ${bump.stamp} --version-from ${FROM}`); } catch (e) {
    console.error(`FAIL: the web tree ${bump.stamp} could not be stamped against ${FROM}`); process.exit(3);
  }
}
/* THE LABEL IS PART OF THE NUMBER. On 2026-12-21 the Al-Mahdi number moved to 1.0.46 and the page was rebuilt
   without a label, so the tree said 1.0.46 and "b": "DEV" - and the gate store, one workflow later, refused the
   build: "carries no build label ('DEV'), so this gate cannot know which build it is publishing". A bump that
   leaves DEV behind is a cut nobody finished, so a product that declares where its label lives gets that checked
   as part of bumping, not at the gate that happens to read it. */
const LC = OWN_VOCABULARY ? entry.label_check : null;
if (entry.label_check && !OWN_VOCABULARY) {
  console.log('  label check: skipped - this bump is against a fixture vocabulary, so no tree of this repository was touched');
}
if (LC) {
  const a = ['tools/release/label-not-dev.mjs', '--version-file', LC.version_file];
  if (LC.sw) a.push('--sw', LC.sw);
  if (LC.page) a.push('--page', LC.page);
  try { execFileSync('node', a, { stdio: 'inherit' }); } catch (e) {
    console.error(`FAIL: ${PRODUCT} moved to ${TO} and its tree still carries DEV where a deploy reads it. The label is part of the number: rebuild or restamp with ${TO} before this bump counts as done.`);
    process.exit(3);
  }
}
if (!OWN_VOCABULARY) {
  /* The generated copies are this repository's, and a fixture bump is not this repository's bump. Running the
   * update here is what dirtied android/sentrix/assets/index.html from a self-test run. */
  console.log(`  generated copies: skipped - ${PRODUCTS} is a fixture, so nothing outside it was written`);
} else {
  try { shell('node tools/release/generated-copies.mjs --update'); } catch (e) { console.error('FAIL: generated-copies --update refused; the copies were not regenerated'); process.exit(3); }
  try { shell('node tools/release/generated-copies.mjs'); } catch (e) {
    console.error('FAIL: generated copies still disagree after the rebuild, so this bump is not finished. The stale copies are named above.');
    process.exit(3);
  }
}

/* what moved, so the commit that follows is the whole change and not a guess */
if (!OWN_VOCABULARY) {
  console.log(`${PRODUCT} ${TO}: number moved inside ${PRODUCTS}. No tree of this repository was read or written, because that file is a fixture rather than this repository's vocabulary.`);
  process.exit(0);
}
try {
  const changed = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' })
    .split('\n').map((l) => l.slice(3)).filter(Boolean);
  console.log(`  ${changed.length} path(s) changed:`);
  for (const c of changed.slice(0, 40)) console.log(`    ${c}`);
} catch {}
console.log(`${PRODUCT} ${TO}: number, web stamp and every generated copy now agree. Commit them together.`);
