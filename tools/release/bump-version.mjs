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
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const PRODUCTS = opt('products', 'tools/release/products.json');

/* the number as three integers, so "above" is arithmetic rather than string order */
const parts = (v) => String(v || '').split('.').map((x) => parseInt(x, 10));
const above = (a, b) => {
  const x = parts(a), y = parts(b);
  if (x.length !== 3 || y.length !== 3 || x.some(Number.isNaN) || y.some(Number.isNaN)) return null;
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

const CASES_DECLARED = 9;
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
const current = JSON.parse(fs.readFileSync(FROM, 'utf8')).version;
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
for (const f of FIELDS) {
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
console.log(`  wrote ${TO} into ${FROM} (${FIELDS.join(', ')})`);

const shell = (cmd) => execFileSync('bash', ['-lc', cmd], { stdio: 'inherit' });
for (const cmd of steps) {
  try { shell(cmd); } catch (e) {
    console.error(`FAIL: rebuild step failed, so the number moved and the artefacts did not: ${cmd}`);
    console.error(`      Fix that step, or move the number back with a commit - a half-moved number is worse than an old one.`);
    process.exit(3);
  }
}
if (bump.stamp) {
  try { shell(`node tools/release/stamp-build.mjs --src ${bump.stamp} --version-from ${FROM}`); } catch (e) {
    console.error(`FAIL: the web tree ${bump.stamp} could not be stamped against ${FROM}`); process.exit(3);
  }
}
/* THE LABEL IS PART OF THE NUMBER. On 2026-12-21 the Al-Mahdi number moved to 1.0.46 and the page was rebuilt
   without a label, so the tree said 1.0.46 and "b": "DEV" - and the gate store, one workflow later, refused the
   build: "carries no build label ('DEV'), so this gate cannot know which build it is publishing". A bump that
   leaves DEV behind is a cut nobody finished, so a product that declares where its label lives gets that checked
   as part of bumping, not at the gate that happens to read it. */
const LC = entry.label_check;
if (LC) {
  const a = ['tools/release/label-not-dev.mjs', '--version-file', LC.version_file];
  if (LC.sw) a.push('--sw', LC.sw);
  if (LC.page) a.push('--page', LC.page);
  try { execFileSync('node', a, { stdio: 'inherit' }); } catch (e) {
    console.error(`FAIL: ${PRODUCT} moved to ${TO} and its tree still carries DEV where a deploy reads it. The label is part of the number: rebuild or restamp with ${TO} before this bump counts as done.`);
    process.exit(3);
  }
}
try { shell('node tools/release/generated-copies.mjs --update'); } catch (e) { console.error('FAIL: generated-copies --update refused; the copies were not regenerated'); process.exit(3); }
try { shell('node tools/release/generated-copies.mjs'); } catch (e) {
  console.error('FAIL: generated copies still disagree after the rebuild, so this bump is not finished. The stale copies are named above.');
  process.exit(3);
}

/* what moved, so the commit that follows is the whole change and not a guess */
try {
  const changed = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' })
    .split('\n').map((l) => l.slice(3)).filter(Boolean);
  console.log(`  ${changed.length} path(s) changed:`);
  for (const c of changed.slice(0, 40)) console.log(`    ${c}`);
} catch {}
console.log(`${PRODUCT} ${TO}: number, web stamp and every generated copy now agree. Commit them together.`);
