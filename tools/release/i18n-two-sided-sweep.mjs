#!/usr/bin/env node
/* Where a product keeps two copies of the same strings, list every place they disagree - and say which
 * disagreements are the product-name rule and which are translation conflicts nobody has decided.
 *
 * Why: LUCID ships a positional array (lucid-web/l/<locale>.js, what the app renders) built from a keyed pack
 * (lucid-web/i18n/<locale>.js, what a person edits). On 2026-12-14 the deploy gate refused sd-PK slot 73,
 * where the array still carried "پيغام لوسيد..." and the pack had been repaired to "پيغام Lucid...". One string
 * was found because a build failed on it. The class is every slot where the two sides both carry a value and
 * differ, and the gate can only ever surface them one deploy at a time.
 *
 * The split matters more than the count:
 *   product-name  the two values differ only in a product name - the array carries a transliteration where the
 *                 pack carries the Latin name. The rule says the pack is right, so the array slot takes the
 *                 pack's value.
 *   conflict      they differ in anything else. That is a translation that exists on one side and not the
 *                 other, and only a person can say which one to keep. Rebuilding from the pack would delete
 *                 the array's text with no diff anyone would read - the 2026-12-09 near-miss.
 *
 *   node tools/release/i18n-two-sided-sweep.mjs              # report, exit 0
 *   node tools/release/i18n-two-sided-sweep.mjs --gate       # exit 1 when any conflict exists
 *   node tools/release/i18n-two-sided-sweep.mjs --self-test
 *
 * Exit: 0 report (or gate with nothing found), 1 gate with a conflict, 3 nothing was read.
 */
import fs from 'node:fs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const ROOT = opt('root', '.');
const at = (rel) => (ROOT === '.' ? rel : `${ROOT}/${rel}`);
const LIST = opt('list', 'tools/release/i18n-product-transliterations.json');

/* Products that ship two copies. A product is only two-sided when both directories exist; everything else is
   named as one-sided in the output rather than silently skipped, so "no other product has this defect" is a
   measured statement and not an assumption. */
const PRODUCTS = [
  { name: 'LUCID', shipped: 'lucid-web/l', keyed: 'lucid-web/i18n', src: 'lucid-web/i18n.js', key: 'LUCID_SRC', pack: 'LUCID_PACK', map: 'LUCIDTR' },
];

/* Six products used to sit in that list - EON web, EON android, CORTEX site, CORTEX desk, PRISM, SENTRIX - each
   naming a `<dir>/l` directory that has never existed in either tree. Each printed "one side only", and six rows
   of that read as coverage of six products when one product was compared: the run's own summary, "96 packs,
   24192 slots compared: 0 conflicts", was a statement about LUCID alone wearing a fleet's clothes. The rows are
   gone; what replaces them is the census below, which looks for the pairs instead of remembering them, so a
   product that grows a second copy is named here rather than assumed absent. */
function census() {
  const pairs = [];
  const walk = (dir, depth) => {
    let names;
    try { names = fs.readdirSync(at(dir), { withFileTypes: true }); } catch (e) { return; }
    const dirs = names.filter((d) => d.isDirectory()).map((d) => d.name);
    if (dirs.includes('i18n') && dirs.includes('l')) pairs.push(dir === '.' ? '.' : dir);
    if (depth <= 0) return;
    for (const d of dirs) if (!['node_modules', '.git', 'l', 'i18n'].includes(d)) walk(dir === '.' ? d : `${dir}/${d}`, depth - 1);
  };
  walk('.', 3);
  return pairs;
}

/* A slot whose English is the product name itself: English is the correct value there, so an array that carries
   it and a pack that does not is not lost work. */
const BRAND_SRC = new Set(['Code Canvas', 'Code Canvas AI', 'LUCID', 'LUCID AI', 'PRISM', 'CORTEX', 'DATUM', 'EON', 'IDENT', 'FORGE']);
const isBrand = (src) => BRAND_SRC.has(String(src).trim());
const LATIN = ['Code Canvas AI', 'Code Canvas', 'LUCID AI', 'LUCID', 'PRISM', 'CORTEX', 'DATUM', 'EON', 'IDENT', 'FORGE', 'NUR', 'FERRY', 'STASH', 'REDLINE', 'ORION', 'ASTRA', 'BENCH', 'Kelmo'];
const loadList = () => {
  /* Resolved against the repo, never against --root: the self-test points --root at a fixture tree, and looking
     for the list under it found nothing, so the fixture's transliterated name was classified as a conflict. */
  const p = LIST.startsWith('/') ? LIST : LIST;
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8')).entries || [];
};
const SPELLINGS = loadList() || [];

/* Pairs that exist in this tree and have no reader. Kept as data for the same reason the transliteration list is:
   the reason a pair is retired is a sentence someone wrote down, and the next person who finds two copies of the
   strings deserves to read it rather than infer it. Resolved against --root, so a fixture tree - which has no
   such file - is compared in full and the self-test still exercises the comparison. */
const RETIRED_FILE = 'tools/release/i18n-two-sided-retired.json';
const RETIRED = (() => {
  const p = at(RETIRED_FILE);
  if (!fs.existsSync(p)) return [];
  return JSON.parse(fs.readFileSync(p, 'utf8')).retired || [];
})();
const retiredFor = (shipped) => RETIRED.find((r) => r.shipped === shipped);

/* Both sides reduced to the same shape: every product name, Latin or transliterated, becomes one marker. If the
   two markers-equal strings are identical, the only thing the sides disagree about is the name. */
const normalize = (v) => {
  let s = String(v);
  for (const sp of SPELLINGS) s = s.split(sp.spelling).join('\u00a7');
  for (const n of LATIN) s = s.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '\u00a7');
  return s.replace(/\s+/g, ' ').trim();
};

const load = (file, code) => {
  const ctx = { window: {}, document: { documentElement: { lang: code || 'en' } }, localStorage: { getItem: () => null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
  return ctx.window;
};

function sweep() {
  const report = [];
  let slotsCompared = 0, packsCompared = 0;
  for (const p of PRODUCTS) {
    const retired = retiredFor(p.shipped);
    if (retired) { report.push({ product: p.name, sided: 'retired', why: retired.why, packs: 0, name: [], conflict: [] }); continue; }
    const hasShipped = fs.existsSync(at(p.shipped));
    const hasKeyed = fs.existsSync(at(p.keyed));
    if (!hasShipped || !hasKeyed) { report.push({ product: p.name, sided: hasShipped || hasKeyed ? 'one side only' : 'neither side present', packs: 0, name: [], conflict: [] }); continue; }
    if (!p.src) { report.push({ product: p.name, sided: 'two sides, no source list to align them by', packs: 0, name: [], conflict: [] }); continue; }
    if (!fs.existsSync(at(p.src))) { report.push({ product: p.name, sided: 'two sides, source list missing', packs: 0, name: [], conflict: [] }); continue; }
    const SRC = load(at(p.src)).LUCID_SRC || [];
    if (!SRC.length) { report.push({ product: p.name, sided: 'two sides, source list empty', packs: 0, name: [], conflict: [] }); continue; }
    const name = [], conflict = [], arrayOnly = [];
    const files = fs.readdirSync(at(p.shipped)).filter((f) => f.endsWith('.js')).sort();
    for (const f of files) {
      const code = f.replace(/\.js$/, '');
      const keyedFile = `${at(p.keyed)}/${code}.js`;
      if (!fs.existsSync(keyedFile)) { conflict.push({ code, slot: null, src: '(whole pack)', have: '', want: '', note: 'no keyed pack for this shipped pack' }); continue; }
      let have, obj;
      try { have = load(`${at(p.shipped)}/${f}`, code).LUCID_PACK || []; obj = (load(keyedFile, code).LUCIDTR || {})[code] || {}; } catch { conflict.push({ code, slot: null, src: '(whole pack)', have: '', want: '', note: 'one side does not parse' }); continue; }
      packsCompared++;
      if (have.length !== SRC.length) conflict.push({ code, slot: null, src: '(whole pack)', have: `${have.length} slots`, want: `${SRC.length} slots`, note: 'length differs, so no slot can be compared' });
      const want = SRC.map((k) => String(obj[k] || ''));
      for (let i = 0; i < Math.min(have.length, want.length); i++) {
        const a = String(have[i] == null ? '' : have[i]).trim();
        const o = String(want[i] == null ? '' : want[i]).trim();
        slotsCompared++;
        /* The most dangerous shape is not a disagreement: it is a slot where the array carries a translation and
           the pack has nothing, because rebuilding from the pack deletes it silently. On 2026-12-09 that was
           four real translations in four languages. Counted separately for that reason. */
        if (a && !o) { if (!isBrand(SRC[i])) arrayOnly.push({ code, slot: i, src: String(SRC[i]).slice(0, 46), have: a.slice(0, 60), want: '' }); continue; }
        if (!a || !o || a === o) continue;
        const row = { code, slot: i, src: String(SRC[i]).slice(0, 46), have: a.slice(0, 60), want: o.slice(0, 60) };
        (normalize(a) === normalize(o) ? name : conflict).push(row);
      }
    }
    report.push({ product: p.name, sided: 'two sides', packs: packsCompared, slots: slotsCompared, name, conflict, arrayOnly });
  }
  return report;
}

function selfTest() {
  const base = `/tmp/two-sided-selftest-${process.pid}`;
  const run = (args) => spawnSync(process.execPath, [process.argv[1], ...args], { encoding: 'utf8' });
  let bad = 0;
  const st = (n, ok, why) => { if (ok) console.log(`PASS self-test case: ${n}`); else { bad++; console.log(`SELF-TEST FAIL ${n}: ${why}`); } };
  try {
    const dir = `${base}/lucid-web`;
    fs.mkdirSync(`${dir}/i18n`, { recursive: true });
    fs.mkdirSync(`${dir}/l`, { recursive: true });
    fs.writeFileSync(`${dir}/i18n.js`, 'window.LUCID_SRC=' + JSON.stringify(['Message LUCID', 'Delete', 'Saved', 'Copy']) + ';');
    fs.writeFileSync(`${dir}/i18n/xx.js`, 'window.LUCIDTR=window.LUCIDTR||{};window.LUCIDTR["xx"]=' + JSON.stringify({ 'Message LUCID': 'پيغام LUCID', 'Delete': 'حذف', 'Saved': 'محفوظ' }) + ';');
    fs.writeFileSync(`${dir}/l/xx.js`, 'window.LUCID_PACK=' + JSON.stringify(['پيغام لوسيد', 'إزالة', 'محفوظ', 'نقل']) + ';');
    const r = run(['--root', base, '--list', 'tools/release/i18n-product-transliterations.json']);
    const out = r.stdout;
    st('a name-only disagreement is counted as the product-name rule, not a conflict',
      r.status === 0 && /product-name\s+1/.test(out) && /conflict\s+1/.test(out), `exit ${r.status}: ${out.slice(-300)}`);
    const g = run(['--root', base, '--gate']);
    st('a translation only the array has is counted as array-only, the shape a rebuild deletes', /array-only\s+1/.test(out), `exit ${r.status}: ${out.slice(-300)}`);
    st('--gate exits 1 while a conflict exists', g.status === 1 && /would delete work on one side/.test(g.stdout), `exit ${g.status}`);
    fs.rmSync(`${dir}/l`, { recursive: true, force: true });
    fs.rmSync(`${dir}/i18n`, { recursive: true, force: true });
    const empty = run(['--root', base]);
    st('nothing to read exits 3 rather than passing', empty.status === 3 && /COULD-NOT-RUN/.test(empty.stdout), `exit ${empty.status}`);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
  if (bad) { console.log(`SELF-TEST FAIL: ${bad} case(s) did not hold`); return 1; }
  console.log('self-test passed: 4 cases - a name-only disagreement is classified as product-name, a real one as conflict, a translation only the array has is counted as array-only, and nothing to read exits 3');
  return 0;
}
if (argv.includes('--self-test')) process.exit(selfTest());

const report = sweep();
let totalPacks = 0, totalSlots = 0, totalName = 0, totalConflict = 0, totalArrayOnly = 0;
for (const r of report) {
  console.log(`${r.product}: ${r.sided}` + (r.why ? ` - ${r.why}` : '') + (r.packs ? `, ${r.packs} pack(s) compared, ${r.slots} slot(s)` : ''));
  if (!r.packs) continue;
  totalPacks += r.packs; totalSlots += r.slots; totalName += r.name.length; totalConflict += r.conflict.length; totalArrayOnly += (r.arrayOnly || []).length;
  console.log(`  product-name ${String(r.name.length).padStart(3)}   conflict ${String(r.conflict.length).padStart(3)}   array-only ${String((r.arrayOnly || []).length).padStart(3)}`);
  for (const a of (r.arrayOnly || []).slice(0, 10)) console.log(`    array-only    ${a.code} slot ${a.slot} ${JSON.stringify(a.src)}: array ${JSON.stringify(a.have)} and the pack has nothing`);
  for (const n of r.name.slice(0, 10)) console.log(`    product-name  ${n.code} slot ${n.slot} ${JSON.stringify(n.src)}: array ${JSON.stringify(n.have)} vs pack ${JSON.stringify(n.want)}`);
  for (const c of r.conflict.slice(0, 10)) console.log(`    conflict      ${c.code} slot ${c.slot} ${JSON.stringify(c.src)}: array ${JSON.stringify(c.have)} vs pack ${JSON.stringify(c.want)}${c.note ? ' (' + c.note + ')' : ''}`);
  if (r.conflict.length > 10) console.log(`    ... ${r.conflict.length - 10} more conflict(s) in ${r.name}`);
}
/* Every pair retired is a state this tool can name, not a measurement that failed: the pairs are there, they
   have no reader, and saying so is the whole job. Nothing retired but nothing read is still COULD-NOT-RUN. */
if (!totalPacks && RETIRED.length && report.every((r) => r.packs || r.sided === 'retired')) {
  console.log(`RETIRED: ${RETIRED.length} pair(s) exist and none has a reader, so there is nothing to compare. The arrays stay as a record of an approach that was abandoned; they are not a shipped surface and a disagreement between them and their packs is not a defect.`);
  process.exit(0);
}
if (!totalPacks) { console.log('COULD-NOT-RUN: no product with two copies of its strings was read, so nothing was compared. A skip is not a pass.'); process.exit(3); }
/* A pair the tree carries and this tool has no loader for is named, and the gate refuses to vouch for it: an
   unlisted second copy is exactly the case that made the six phantom rows look like coverage. */
const compared = report.filter((r) => r.packs).map((r) => r.product);
const registered = new Set(PRODUCTS.map((p) => p.shipped.replace(/\/l$/, '')));
const retiredDirs = new Set(RETIRED.map((r) => r.shipped.replace(/\/l$/, '')));
const unregistered = census().filter((d) => !registered.has(d) && !retiredDirs.has(d));
for (const d of unregistered) console.log(`${d}: has a keyed pack and a positional array, and no loader in this tool - NOT compared`);
if (unregistered.length && argv.includes('--gate')) {
  console.log(`REFUSED: ${unregistered.length} two-sided product(s) this tool cannot read, so "no conflict" would be a claim about nothing.`);
  process.exit(3);
}
console.log(`\n${totalPacks} pack(s), ${totalSlots} slot(s) compared across ${compared.join(', ')}: ${totalName} product-name disagreement(s), ${totalConflict} conflict(s) that need a person, ${totalArrayOnly} array-only value(s) a rebuild would delete.`);
/* Both buckets stop a rebuild. A conflict is two different values; an array-only slot is a translation the pack
   has nothing for, and rebuilding from the pack deletes it with no diff anyone would read. */
if (argv.includes('--gate') && (totalConflict || totalArrayOnly)) {
  console.log(`REFUSED: ${totalConflict} conflict(s) and ${totalArrayOnly} array-only value(s) - rebuilding from the pack would delete work on one side.`);
  process.exit(1);
}
process.exit(0);
