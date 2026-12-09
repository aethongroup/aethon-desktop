#!/usr/bin/env node
/* Does the packaged payload carry the tree's build, with only the build stamp changed?

   The gate this replaces compared the package against the raw tree and went red on the stamp (run
   48320870104: index.html 25384 B against 25396 B, sw.js 2994 against 2997), because
   tools/sync-builds.mjs rewrites the worker's cache name and the shell's ?v= values on the way in. A
   comparison against the stamped payload instead would have gone green for a stamp that never happened,
   since both sides move together. Neither answers the question.

   This one holds the tree as the reference and asks two things at once:

     * the difference between the two trees is exactly the stamp and nothing else - every other byte,
       every missing file and every file the page still loads must match;
     * the stamp is really there: the package's cache name is eon-<version>-<8 hex> and is not the
       tree's own, and the ?v= values in the package are eight hex digits.

   So a stamp that silently stops is red, a copy that drops or alters a file is red, and a clean build
   is green. It carries its own planted cases, because a gate nobody has seen fail is a gate nobody
   knows the shape of.

   node tools/payload-stamp-check.mjs --tree <site tree> --package <bundled tree> --version <x.y.z>
   node tools/payload-stamp-check.mjs --self-test
*/
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CACHE_RE = /var CACHE = '([^']*)'/;

/* The ceiling, written down so it cannot be raised by accident.

   Every entry here is a difference between the tree and the package that this gate agrees to ignore.
   The list is finite on purpose: a gate whose allowance list keeps growing is a gate being taught to
   pass, and this one is worth more than that. Main's rule, 2026-12-09: four substitutions are allowed,
   and a fifth means the build changes so the stamped output IS the tree being compared.

   The fingerprint meta is the fifth line below and is not one of the four - it came with the original
   parity tool (index.html is stamped with the site's content fingerprint, and that predates this
   build). It is listed anyway, because a list that hides the difference it inherits is the same lie as
   one that grows quietly.

   If a sixth is ever needed: stop. Change the build. */
export const SUBSTITUTIONS = [
  'index.html: the fingerprint meta value (inherited from the original parity tool)',
  'index.html: the build meta value',
  'index.html and sw.js: the ?v= values',
  'sw.js: the worker cache name',
  'sw.js: the order of the precache entries (never their contents)',
];
const SUBSTITUTION_CEILING = 5;

function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, base, out);
    else out.push(path.relative(base, f));
  }
  return out.sort();
}

/* The stamp, and only the stamp. Three substitutions, each on a file where the build writes it:
   the worker's cache name in sw.js, the shell's ?v= values in index.html and sw.js, and the
   fingerprint meta the site itself stamps into index.html. Everything else is compared byte for
   byte, so an edit anywhere else in a stamped file still fails. */
export function unstamp(rel, buf) {
  let s = buf.toString('utf8');
  if (rel === 'index.html') {
    s = s.replace(/<meta name="fingerprint" content="[^"]*">/, '<meta name="fingerprint" content="*">');
    // The page states which build it is. sync-builds writes the release's own stamp here (run
    // 48321447281: tree "0.85", package "1.12.12+64e3f187"), so it is a stamp, not content.
    s = s.replace(/<meta name="build" content="[^"]*">/, '<meta name="build" content="*">');
  }
  if (rel === 'index.html' || rel === 'sw.js') {
    s = s.replace(CACHE_RE, "var CACHE = '<stamp>'");
    s = s.replace(/\?v=[0-9a-fA-F]*/g, '?v=<hash>');
  }
  if (rel === 'sw.js') {
    // The worker precaches a list the build writes in its own order (tree: ['./', 'eon.css', ...],
    // package: ['./', 'eon-open.js', ...]). Order is not content, so the list is sorted before the
    // comparison - but every entry is still compared, so a dropped or renamed file still fails.
    // The list is followed by .map(...) in the real worker, so the closing bracket is matched on its
    // own: run 48322718959 went red here because the first version of this line required "])".
    s = s.replace(/Promise\.all\(\[([^\]]*)\]/g, (m, list) => {
      const items = list.split(',').map((x) => x.trim()).filter(Boolean).sort();
      return `Promise.all([${items.join(', ')}]`;
    });
  }
  return Buffer.from(s, 'utf8');
}

/* Where two buffers first part company, in words. A gate that says only "differs" sends the reader
   back to the file to guess which token was not normalised; this prints the few characters around the
   first difference on each side. */
function where(x, y) {
  const n = Math.min(x.length, y.length);
  let i = 0;
  while (i < n && x[i] === y[i]) i++;
  const ctx = (b) => JSON.stringify(b.slice(Math.max(0, i - 25), i + 25).toString('utf8'));
  if (i === n && x.length !== y.length) {
    return ` (one is ${x.length} B, the other ${y.length} B; they agree for the first ${n} B)`;
  }
  return ` at byte ${i}: tree ${ctx(x)} vs package ${ctx(y)}`;
}

export function compare(tree, pkg, version, label = 'the package') {
  const problems = [];
  const stale = [];
  const a = new Set(walk(tree));
  const b = new Set(walk(pkg));
  for (const rel of a) if (!b.has(rel)) problems.push(`missing from ${label}: ${rel}`);
  let page;
  try {
    page = fs.readFileSync(path.join(pkg, 'index.html'), 'utf8');
  } catch (e) {
    problems.push(`missing from ${label}: index.html, which decides whether a file is still loaded, could not be read (${e.code || e.message})`);
    return { problems, stale };
  }
  for (const rel of b) {
    if (a.has(rel)) continue;
    if (page.includes(rel) || page.includes(rel.split('/').pop())) {
      problems.push(`present only in ${label} and still loaded by index.html: ${rel}`);
    } else {
      stale.push(rel);
    }
  }
  for (const rel of a) {
    if (!b.has(rel)) continue;
    const x = unstamp(rel, fs.readFileSync(path.join(tree, rel)));
    const y = unstamp(rel, fs.readFileSync(path.join(pkg, rel)));
    if (!x.equals(y)) problems.push(`differs outside the build stamp: ${rel}${where(x, y)}`);
  }
  problems.push(...stampPresent(tree, pkg, version));
  return { problems, stale };
}

/* The other half: the stamp has to be there. A comparison that only removes differences cannot tell a
   stamped build from one where sync-builds did nothing at all. */
export function stampPresent(tree, pkg, version) {
  const problems = [];
  const cacheOf = (d) => {
    try {
      const m = fs.readFileSync(path.join(d, 'sw.js'), 'utf8').match(CACHE_RE);
      return m ? m[1] : null;
    } catch {
      return null;
    }
  };
  const want = new RegExp('^eon-' + version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-[0-9a-f]{8}$');
  const tc = cacheOf(tree);
  const pc = cacheOf(pkg);
  if (!pc) {
    problems.push('the packaged sw.js carries no CACHE name at all, so the build stamp never reached the worker');
  } else {
    if (!want.test(pc)) problems.push(`the packaged sw.js CACHE is '${pc}', not eon-${version}-<8 hex>: the build stamp did not reach the worker`);
    if (tc && pc === tc) problems.push(`the packaged CACHE '${pc}' is the tree's own, so nothing was stamped`);
  }
  for (const rel of ['index.html', 'sw.js']) {
    let s;
    try {
      s = fs.readFileSync(path.join(pkg, rel), 'utf8');
    } catch {
      continue;
    }
    const vs = [...s.matchAll(/\?v=([^"'&)\s]*)/g)].map((m) => m[1]);
    if (!vs.length) problems.push(`${rel} in the package carries no ?v= value, so the shell's cache-busting was not stamped`);
    const bad = vs.filter((v) => !/^[0-9a-f]{8}$/.test(v));
    if (bad.length) problems.push(`${rel} in the package carries ?v= values that are not eight hex digits: ${bad.slice(0, 3).join(', ')}`);
  }
  return problems;
}

const flag = (name) => {
  const i = process.argv.indexOf(name);
  if (i < 0) return null;
  const v = process.argv[i + 1];
  if (!v || v.startsWith('--')) throw new Error(`${name} needs a value`);
  return v;
};

if (process.argv.includes('--self-test')) {
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync('/tmp'), 'psc-'));
  const mk = (files) => {
    const d = path.join(tmp, 'd' + Math.random());
    for (const [rel, body] of Object.entries(files)) {
      const p = path.join(d, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, body);
    }
    return d;
  };
  const V = '1.12.12';
  const tree = {
    'index.html': '<meta name="build" content="0.85">\n<meta name="fingerprint" content="9e2f3739">\n<script src="eon.js?v=11111111"></script>\n',
    'sw.js': "var CACHE = 'eon-0.85-d25d5317';\nPromise.all(['./', 'eon.css?v=11111111', 'eon.js?v=11111111'].map(function (u) { return u; }));\n",
    'eon.js': 'body',
    'eon.css': 'css',
  };
  const stamped = {
    'index.html': '<meta name="build" content="1.12.12+64e3f187">\n<meta name="fingerprint" content="64e3f187">\n<script src="eon.js?v=22222222"></script>\n',
    'sw.js': "var CACHE = 'eon-1.12.12-64e3f187';\nPromise.all(['./', 'eon.js?v=22222222', 'eon.css?v=22222222'].map(function (u) { return u; }));\n",
    'eon.js': 'body',
    'eon.css': 'css',
  };
  let failures = 0;
  let cases = 0;
  console.log(`allowed substitutions: ${SUBSTITUTIONS.length} of a ceiling of ${SUBSTITUTION_CEILING}`);
  for (const x of SUBSTITUTIONS) console.log(`  - ${x}`);
  if (SUBSTITUTIONS.length > SUBSTITUTION_CEILING) {
    failures++;
    console.log(`  FAIL  the allowed-substitution list has grown to ${SUBSTITUTIONS.length}; a new difference means changing the build, not widening this gate`);
  }
  const check = (name, pkgFiles, expectFail, ver = V) => {
    cases++;
    const t = mk(tree);
    const p = mk(pkgFiles);
    const { problems } = compare(t, p, ver, 'the APK');
    const ok = expectFail ? problems.length > 0 : problems.length === 0;
    if (!ok) failures++;
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${problems.length ? ' -> ' + problems[0] : ''}`);
  };
  check('a stamped package passes', stamped, false);
  check('a package the stamp never reached fails', { ...stamped, 'sw.js': tree['sw.js'] }, true);
  check('a stamp under the wrong version fails', stamped, true, '1.12.11');
  check('a ?v= that is not eight hex fails', { ...stamped, 'index.html': stamped['index.html'].replace('v=22222222', 'v=9') }, true);
  check('a byte changed outside the stamp fails', { ...stamped, 'eon.js': 'body2' }, true);
  check('a missing file fails', { 'index.html': stamped['index.html'], 'sw.js': stamped['sw.js'] }, true);
  check('an extra file nothing loads is stale, not drift', { ...stamped, 'cordova.js': 'c' }, false);
  check('an extra file the page still loads fails', { ...stamped, 'index.html': stamped['index.html'] + '<script src="ghost.js"></script>', 'ghost.js': 'g' }, true);
  // The stamp also writes the page's build meta and the worker's precache order. Both are stamp
  // effects, so both pass; a precache list that loses an entry is not.
  check('the build meta and a reordered precache list are the stamp, not drift', stamped, false);
  check('a precache list that lost an entry fails', { ...stamped, 'sw.js': stamped['sw.js'].replace(", 'eon.css?v=22222222'", '') }, true);
  check('a build meta is still required to be a build meta', { ...stamped, 'index.html': stamped['index.html'].replace('<meta name="build" content="1.12.12+64e3f187">', '') }, true);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(failures === 0 ? `self-test: ${cases} cases, 0 failed` : `self-test: ${failures} of ${cases} case(s) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

/* The CLI only runs when this file is the program, so a test can import unstamp and compare without
   the module exiting on a usage message. */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

const tree = isMain ? flag('--tree') : null;
const pkg = isMain ? flag('--package') : null;
const version = isMain ? flag('--version') : null;
if (!isMain) {
  // imported for its functions; nothing to do
} else if (!tree || !pkg || !version) {
  console.error('usage: payload-stamp-check.mjs --tree <dir> --package <dir> --version <x.y.z> | --self-test');
  process.exit(2);
}
if (isMain) {
const label = flag('--label') || 'the package';
const { problems, stale } = compare(path.resolve(tree), path.resolve(pkg), version, label);
if (stale.length) console.log(`${label} parity: ${stale.length} stale file(s) that index.html does not load: ${stale.join(', ')}`);
if (problems.length) {
  console.error(`The package would carry something other than the tree plus its build stamp:`);
  for (const p of problems.slice(0, 40)) console.error('  ' + p);
  if (problems.length > 40) console.error(`  ... and ${problems.length - 40} more`);
  console.error('\nThe only permitted differences are the worker cache name, the ?v= values and the fingerprint meta. Run: node tools/sync-builds.mjs');
  process.exit(1);
}
console.log(`${label} parity: ${walk(tree).length} files compared against the tree, 0 differ outside the build stamp, stamp present (eon-${version}-*); ${SUBSTITUTIONS.length} allowed substitutions of ${SUBSTITUTION_CEILING}`);
}
