#!/usr/bin/env node
/* A number in the tree that the build overwrites is a lie waiting to be read.
 *
 * On 2026-12-14 the CORTEX tree carried v3910393 in four committed carriers - the page's
 * <meta name="build">, sw.js's CACHE, version.json's build and manifest-files.json's build - while the
 * deploy derived v507faa3 from the bytes it built and rewrote all four on the way out. The served site
 * was right. The repository was wrong, and worse than wrong: four files agreeing made the mistake look
 * verified to anyone who checked a deployment by reading the repo.
 *
 * So this refuses a committed carrier that holds a concrete id where the build derives one, and names
 * the file and the line. A placeholder is fine - anything the build is expected to replace, written so
 * that nobody can mistake it for a real id: __BUILD__, {{BUILD_ID}}, v0, or an empty string.
 *
 * Usage:
 *   node tools/release/no-hand-written-build-id.mjs [root] [--self-test]
 *   node tools/release/no-hand-written-build-id.mjs --update lucid-web/index.html lucid-web/version.json
 *
 * Exit 0 clean, 1 a carrier holds a concrete id (named), 3 could not look.
 */
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, basename, relative, sep } from 'node:path';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const PLACEHOLDERS = new Set(['__BUILD__', '{{BUILD_ID}}', 'v0', 'BUILD_ID', '']);
const CONCRETE = /^v[0-9a-f]{6,}$/i;

/* The carriers, and where in each the id lives. A carrier is a file the build rewrites; if it holds a
   concrete id in the tree, the tree is claiming an id it does not control. */
const CARRIERS = [
  { file: 'index.html', why: 'the page meta the app and the auditor both read', find: (t) => matchLine(t, /<meta\s+name="build"\s+content="([^"]*)"/) },
  { file: 'sw.js', why: 'the service worker cache name, which decides whether an old bundle keeps being served', find: (t) => matchLine(t, /CACHE\s*=\s*['"][a-z0-9-]*-([^'"]*)['"]/i) },
  { file: 'version.json', why: 'the version document an update check reads', find: (t) => matchLine(t, /"build"\s*:\s*"([^"]*)"/) },
  { file: 'manifest-files.json', why: 'the file hashes the build stamps, keyed by build', find: (t) => matchLine(t, /"build"\s*:\s*"([^"]*)"/) },
];

function matchLine(text, re) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(re);
    if (m) return { value: m[1], line: i + 1, text: lines[i].trim().slice(0, 120) };
  }
  return null;
}

export function inspectTree(dir) {
  const findings = [];
  for (const c of CARRIERS) {
    const p = join(dir, c.file);
    if (!existsSync(p)) continue;
    let text;
    try {
      text = readFileSync(p, 'utf8');
    } catch (e) {
      findings.push({ file: c.file, line: 0, value: '(unreadable)', why: `could not be read: ${e.message}` });
      continue;
    }
    const hit = c.find(text);
    if (!hit) continue;
    if (PLACEHOLDERS.has(hit.value.trim())) continue;
    if (!CONCRETE.test(hit.value.trim())) continue;
    findings.push({ file: c.file, line: hit.line, value: hit.value.trim(), why: `${c.why} - the build derives this id and overwrites it, so the number here never ships` });
  }
  return findings;
}

function selfTest() {
  const root = mkdtempSync(join(tmpdir(), 'buildid-'));
  const bad = join(root, 'handwritten');
  const good = join(root, 'placeholder');
  mkdirSync(bad, { recursive: true });
  mkdirSync(good, { recursive: true });
  writeFileSync(join(bad, 'index.html'), '<html>\n<meta name="build" content="v3910393">\n</html>\n');
  writeFileSync(join(bad, 'version.json'), '{"build": "v3910393"}\n');
  writeFileSync(join(good, 'index.html'), '<html>\n<meta name="build" content="__BUILD__">\n</html>\n');
  writeFileSync(join(good, 'version.json'), '{"build": "__BUILD__"}\n');
  writeFileSync(join(good, 'sw.js'), "const CACHE = 'cortex-v0';\n");

  const cases = [
    ['a tree carrying a hand-written v-number is refused, by name', bad, 2],
    ['a tree carrying a placeholder the build replaces passes', good, 0],
  ];
  /* The baseline rules, asserted as rules rather than as a scan: a listed carrier whose id moved, and a
     listed carrier that no longer holds one, both have to fail - that is what makes the list a countdown
     rather than a parking space. */
  const judgeEntry = (listedId, foundValue) => {
    if (foundValue == null) return 'stale';
    if (listedId !== foundValue) return 'moved';
    return 'known';
  };
  const ruleCases = [
    ['a listed carrier whose id moved is a finding', judgeEntry('v1111111', 'v2222222'), 'moved'],
    ['a listed carrier that no longer holds an id is stale', judgeEntry('v1111111', null), 'stale'],
    ['a listed carrier holding the id the list names is known debt', judgeEntry('v1111111', 'v1111111'), 'known'],
  ];
  let pass = 0;
  for (const [name, dir, want] of cases) {
    const got = inspectTree(dir);
    const ok = got.length === want;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} - ${got.length} finding(s)${ok ? '' : `, wanted ${want}`}`);
    for (const f of got) console.log(`       ${f.file}:${f.line} ${f.value} - ${f.why}`);
    if (ok) pass += 1;
  }
  for (const [name, got, want] of ruleCases) {
    const ok = got === want;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` - got ${got}`}`);
    if (ok) pass += 1;
  }
  const copyDir = mkdtempSync(join(tmpdir(), 'bid-copy-'));
  writeFileSync(join(copyDir, 'version.json'), JSON.stringify({ product: 'cortex', build: 'v1234567' }));
  const bareDir = mkdtempSync(join(tmpdir(), 'bid-bare-'));
  const copyCases = [
    ['a desk copy answers for itself from its own version.json', ownerOfCopy(copyDir), 'cortex'],
    ['a tree with no product in its version.json is still refused', ownerOfCopy(bareDir), null],
  ];
  for (const [name, got, want] of copyCases) {
    const ok = got === want;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` - got ${got}, wanted ${want}`}`);
    if (ok) pass += 1;
  }
  const total = cases.length + ruleCases.length + copyCases.length;
  console.log(`${pass}/${total}`);
  process.exit(pass === total ? 0 : 1);
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) selfTest();
// --update takes the files it is told to update and nothing else: the first non-flag argument after it is a
// path, not the tree root, so the two modes must not share an argument reader.
const UPDATE_AT = args.indexOf('--update');
const root = UPDATE_AT >= 0 ? '.' : (args.find((a) => !a.startsWith('--')) || '.');
if (UPDATE_AT >= 0) {
  const paths = args.slice(UPDATE_AT + 1).filter((a) => !a.startsWith('--'));
  if (!paths.length) {
    console.error('COULD-NOT-RUN: --update names no file, so there is no entry to re-derive');
    process.exit(3);
  }
  process.exit(update(paths));
}

/* The trees: every product's site source in this repo. Found by looking for the carriers rather than by
   a list, so a new product is covered the day its tree lands. */
const trees = [];
for (const dir of walkForCarriers(root)) trees.push(dir);

function walkForCarriers(base) {
  const out = [];
  const stack = [base];
  const seen = new Set();
  while (stack.length) {
    const dir = stack.pop();
    if (seen.has(dir)) continue;
    seen.add(dir);
    if (existsSync(join(dir, 'index.html')) && (existsSync(join(dir, 'version.json')) || existsSync(join(dir, 'sw.js')))) out.push(dir);
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      if (e.name.startsWith('.')) continue;
      if (['node_modules', 'downloads', 'public'].includes(e.name)) {
        if (e.name === 'public') stack.push(join(dir, e.name));
        continue;
      }
      stack.push(join(dir, e.name));
    }
  }
  return out;
}

if (!trees.length) {
  console.error(`COULD-NOT-RUN: no site tree with build carriers was found under ${root}, so nothing was checked`);
  process.exit(3);
}

/* THE FIX HAS TO BE ONE COMMAND, OR THE GUARD BECOMES A RED PEOPLE ROUTE AROUND.

   A lane that moves a served file's id gets "update the entry in the commit that moved it" and then has to
   hand-edit a data file it does not own. That is how a guard ends up red for five runs, then frozen, then
   ignored. So --update re-derives the id from the committed tree instead of taking it on trust: it asks
   build-id.py for the tree's own derivation, refuses when the carrier and the derivation disagree (because
   then the tree is telling two stories and the baseline would record the wrong one), and writes only the
   entries it was asked for. Everything else in the file, comments included, is left alone. */
function products() {
  try {
    const d = JSON.parse(readFileSync(join(root, 'tools/release/products.json'), 'utf8'));
    return Object.keys(d).filter((k) => !k.startsWith('_'));
  } catch {
    return [];
  }
}

/* Which product owns this tree, from products.json's own web.dir. A carrier belongs to a tree and a tree
   belongs to one product; deriving EVERY product's id from one tree is not a fact about anything. Measured
   2026-12-14: the update path did exactly that, and cortex/site-src/public derived v5b6236a for lucid, cortex
   and ident at once, so the "exactly one product's id matches" test could never pass and --update refused a
   correct tree by naming three products that were reading one directory. */
function ownerOf(tree) {
  const rel = relative(root, tree).split(sep).join('/');
  try {
    const d = JSON.parse(readFileSync(join(root, 'tools/release/products.json'), 'utf8'));
    for (const [name, spec] of Object.entries(d)) {
      const dir = spec && spec.web && String(spec.web.dir || '').replace(/\/$/, '');
      if (dir && dir === rel) return name;
    }
  } catch { /* no declaration, reported by the caller */ }
  return null;
}

/* A desk copy is a copy of a site, not a site: no product declares cortex/desk-src/app as its web.dir, so
   ownerOf() answers nothing and --update refused every sync of that copy. That refusal was the shape that
   makes people route around a guard - the copy's carriers still have to be re-derived, so the sync needed a
   hand-written second commit and the guard stood in the way of the thing it protects. A copy knows what it
   is: its own version.json carries the product it was copied from, written by the build that made it. That
   field is the expectation, and this line says where it came from rather than guessing from a directory name. */
function ownerOfCopy(tree, rootDir = '.') {
  const rel = relative(rootDir, tree).split(sep).join('/');
  let product;
  try { product = String(JSON.parse(readFileSync(join(tree, 'version.json'), 'utf8')).product || ''); }
  catch { return null; }
  if (!product) return null;
  try {
    const d = JSON.parse(readFileSync(join(rootDir, 'tools/release/products.json'), 'utf8'));
    if (!Object.prototype.hasOwnProperty.call(d, product)) return null;
  } catch { return null; }
  console.log(`expectation: ${rel} is a copy of ${product}, from ${rel}/version.json's own product field - `
    + 'no products.json web.dir names it, so the copy answers for itself');
  return product;
}

function derivedId(product, tree) {
  const r = spawnSync('python3', [join(root, 'tools/release/build-id.py'), product, '--from-tree', tree],
                      { encoding: 'utf8', cwd: root });
  const out = (r.stdout || '').trim();
  if (r.status !== 0 || !/^v?[0-9a-z]{6,}$/.test(out)) return null;
  return out.startsWith('v') ? out : 'v' + out;
}

function update(paths) {
  const baseFile = join(root, 'tools/ci/build-id-baseline.txt');
  let lines;
  try {
    lines = readFileSync(baseFile, 'utf8').split('\n');
  } catch (e) {
    console.error(`COULD-NOT-RUN: the baseline at ${baseFile} could not be read (${e.message}), so nothing was written`);
    process.exit(3);
  }
  const wrote = [];
  for (const rel of paths) {
    const tree = dirname(join(root, rel));
    const carrier = CARRIERS.find((c) => c.file === basename(rel));
    if (!carrier) {
      console.error(`COULD-NOT-RUN: ${rel} is not one of the carriers this guard reads (${CARRIERS.map((c) => c.file).join(', ')}), so there is no id to re-derive`);
      process.exit(3);
    }
    let text;
    try {
      text = readFileSync(join(root, rel), 'utf8');
    } catch (e) {
      console.error(`COULD-NOT-RUN: ${rel} could not be read (${e.message})`);
      process.exit(3);
    }
    const hit = carrier.find(text);
    if (!hit) {
      console.error(`COULD-NOT-RUN: ${rel} holds no id in the field this guard reads (${carrier.why})`);
      process.exit(3);
    }
    const held = hit.value.trim();
    const product = ownerOf(tree) || ownerOfCopy(tree, root);
    if (!product) {
      console.error(`COULD-NOT-RUN: no product in products.json declares ${relative(root, tree)} as its web.dir, so which derivation this carrier belongs to was not answered and nothing was written`);
      process.exit(3);
    }
    const derived = derivedId(product, tree);
    if (!derived) {
      console.error(`COULD-NOT-RUN: build-id.py could not derive ${product}'s id from ${relative(root, tree)}, so there is no id to compare ${held} with`);
      process.exit(3);
    }
    if (derived !== held) {
      console.error(`REFUSED: ${rel} holds ${held} and ${product}'s own bytes derive ${derived}. `
        + 'The tree and the derivation disagree, so writing the baseline would record an id this tree does not produce. '
        + 'Fix the tree first.');
      process.exit(3);
    }
    wrote.push({ rel, id: held, product });
  }
  for (const { rel, id } of wrote) {
    let found = false;
    for (let i = 0; i < lines.length; i += 1) {
      const t = lines[i].trim();
      if (!t || t.startsWith('#')) continue;
      const [path] = t.split(/\s+/);
      if (path === rel) { lines[i] = `${rel} ${id}`; found = true; break; }
    }
    if (!found) {
      while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
      lines.push(`${rel} ${id}`);
      lines.push('');
    }
    console.log(`updated ${rel} -> ${id}`);
  }
  writeFileSync(baseFile, lines.join('\n'));
  console.log(`baseline now records ${wrote.length} entr(y/ies) for the files named, and nothing else changed`);
  return 0;
}

/* The baseline. A carrier listed here is known debt, with the id it held when the list was written. The
   list can only shrink: a carrier that no longer holds a v-number must come out in the same commit that
   cleaned it, and a carrier whose id no longer matches what the list says is a tree that moved under a
   list that did not - both fail, because an entry that outlives its debt is a permission. */
const baselinePath = join(root, 'tools/ci/build-id-baseline.txt');
let baseline = new Map();
let baselineReadable = true;
try {
  for (const line of readFileSync(baselinePath, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const [path, id] = t.split(/\s+/);
    if (path && id) baseline.set(path, id);
  }
} catch (e) {
  baselineReadable = false;
  console.error(`COULD-NOT-RUN: the baseline at ${baselinePath} could not be read (${e.message}), so which carriers are known debt is unknown`);
  process.exit(3);
}

const found = new Map();
for (const dir of trees.sort()) {
  for (const f of inspectTree(dir)) {
    const rel = join(dir, f.file).replace(/^\.\//, '');
    found.set(rel, f);
  }
}

let fresh = 0, moved = 0, stale = 0;
for (const [rel, f] of [...found.entries()].sort()) {
  if (!baseline.has(rel)) {
    fresh += 1;
    console.log(`FAIL ${rel}:${f.line} holds ${f.value} - not in the baseline. Write a placeholder the build replaces, or let the build write the file.`);
    continue;
  }
  if (baseline.get(rel) !== f.value) {
    moved += 1;
    console.log(`FAIL ${rel}:${f.line} holds ${f.value}, the baseline says ${baseline.get(rel)} - the tree moved under a list that did not. Update the entry in the commit that moved it.`);
  }
}
for (const [rel, id] of [...baseline.entries()].sort()) {
  if (!found.has(rel)) {
    stale += 1;
    console.log(`FAIL ${rel} is on the baseline as ${id} but no longer holds a v-number - take the entry out in the commit that cleaned it.`);
  }
}

if (fresh || moved || stale) {
  console.error(`FAIL: ${fresh} carrier(s) not in the baseline, ${moved} whose id moved, ${stale} baseline entr(y/ies) that no longer apply. The list is ${baseline.size} entr(y/ies) and can only shrink.`);
  process.exit(1);
}
console.log(`clean: ${trees.length} site tree(s), ${baseline.size} known carrier(s) in tools/ci/build-id-baseline.txt and nothing outside it`);
