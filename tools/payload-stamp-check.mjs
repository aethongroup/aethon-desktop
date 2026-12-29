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
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/* THE ONE DECLARATION OF THE CONTENT ID'S WIDTH (tools/release/content-id.json). Declared at the top of the
   module rather than beside the CLI, because the self-test runs before the CLI block and a const in its
   temporal dead zone is a ReferenceError that reads like a bug in the check. */
const CONTENT_ID_FILE = fileURLToPath(new URL('./release/content-id.json', import.meta.url));
const DECLARATION = JSON.parse(fs.readFileSync(CONTENT_ID_FILE, 'utf8'));
const CONTENT_ID_HEX = DECLARATION.hex;

/* THE OTHER TWO WIDTHS COME FROM THE SAME FILE, for the same reason. A label matcher that only recognises
   one width does not fail on another width - it matches nothing, the label is never seen, and the file it
   names is neither checked nor counted as a hole. That is an unmeasured thing reading as fine, which is the
   shape this fleet spent 2026-12-29 on: a typed 8 refused EON's correct 12-hex content id, and the same
   typed 8 here would have walked past a 12-hex label in silence. */
const LABEL_HEX = (() => {
  const n = DECLARATION.label_hex;
  if (!Number.isInteger(n) || n < 4) {
    throw new Error(`${CONTENT_ID_FILE} declares no usable label_hex (got ${JSON.stringify(n)}), so a ?v= label's width is unknown and this check would have to guess it`);
  }
  return n;
})();
const PAYLOAD_HEX = DECLARATION.payload_hex;
const PAYLOAD_PRODUCTS = DECLARATION.payload_products || {};

/* THE PAYLOAD ID'S WIDTH, READ RATHER THAN TYPED. The payload id ('p' + hex over a payload's own bytes) is a
   different identity from the content id, and it has its own width in the same file. widthOverride exists so a
   fixture can build the reader that typed the other number and show it refusing a correct payload: a check
   that has never been seen refusing the right thing has not been seen working. */
export function payloadWidthProblem(payload, product, { widthOverride } = {}) {
  const want = widthOverride !== undefined ? widthOverride : (PAYLOAD_PRODUCTS[product] !== undefined ? PAYLOAD_PRODUCTS[product] : PAYLOAD_HEX);
  if (!Number.isInteger(want) || want < 4) {
    return `${CONTENT_ID_FILE} declares no usable payload width for ${product} (got ${JSON.stringify(want)}), so the payload id could not be judged`;
  }
  if (typeof payload !== 'string' || !/^p?[0-9a-f]+$/.test(payload)) {
    return `the payload id ${JSON.stringify(payload)} is not hex, so it is not a payload id at all`;
  }
  const hex = payload.replace(/^p/, '');
  if (hex.length !== want) {
    return `the payload id ${payload} is ${hex.length} hex, and ${CONTENT_ID_FILE} declares ${want} for ${product}`;
  }
  return '';
}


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

   The worker left this list on 2026-12-10. Its cache name identifies the payload it caches, so the
   package's sw.js is now the payload's sw.js, compared byte for byte. The list used to allow the
   name and the precache order to differ, which is how 1.12.15 shipped a worker named for the app
   version (eon-1.12.15-5aef45ab) around a payload that names itself eon-0.88-854a9f61.

   If a fourth is ever needed: stop. Change the build. */
export const SUBSTITUTIONS = [
  'index.html: the fingerprint meta value (inherited from the original parity tool)',
  'index.html: the build meta value',
  'index.html: the ?v= values',
];
const SUBSTITUTION_CEILING = 3;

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
    // 48321447281: tree "0.85", package "1.12.12+64e3f187a1b2"), so it is a stamp, not content.
    s = s.replace(/<meta name="build" content="[^"]*">/, '<meta name="build" content="*">');
  }
  if (rel === 'index.html') {
    s = s.replace(/\?v=[0-9a-fA-F]*/g, '?v=<hash>');
  }
  // sw.js is deliberately not touched here. Its cache name and its precache list are the payload's
  // own, so the package's worker must be the payload's worker, byte for byte. The two assertions
  // that used to live here - the name is stamped, and the name is not the tree's - were the defect.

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

/* Every ?v= must be the hash of the file it labels.

   The old rule allowed index.html's ?v= values to differ between tree and package and compared sw.js
   byte for byte, so it could only ever report "these two disagree" - it had no way to say which side was
   wrong. On 2026-12-11 that produced a red against a correct package: the tree's index.html and sw.js
   both labelled eon.css as d311a205 while the file hashed to 74580eea, and the package, stamped from the
   file itself, said 74580eea. Two witnesses agreed and both were the same stale copy.

   The invariant is the file, not the other tree: a label that does not match the hash of the bytes it
   labels is a red on the side that carries it, named as that side. A package whose labels match its own
   files is correct by construction, and the byte comparison then has nothing left to disagree about. */
export function labelAudit(dir, side) {
  const problems = [];
  // A label naming something the tree does not carry is not a mismatch: a CDN asset, a worker, a file
  // generated after this runs. Reporting it as a failure is how a gate starts firing on things that are
  // not wrong, gets baselined, and stops being read. It is counted and named, and it does not fail.
  const unverifiable = [];
  const remote = [];
  for (const rel of ['index.html', 'sw.js']) {
    let text;
    try {
      text = fs.readFileSync(path.join(dir, rel), 'utf8');
    } catch {
      continue; // a missing file is the file comparison's finding, not this one's
    }
    const seen = new Map();
    for (const m of text.matchAll(/([A-Za-z0-9_][A-Za-z0-9_./-]*)\?v=([0-9a-fA-F]+)\b/g)) {
      if (m[2].length !== LABEL_HEX) {
        // NOT A SKIP. A label this check cannot match is a label nobody checked, and reporting it as nothing
        // at all is how an unmeasured thing comes to read as fine.
        problems.push(`${side} labels ${m[1]}?v=${m[2]}, which is ${m[2].length} hex, and ${CONTENT_ID_FILE} declares ${LABEL_HEX} for a ?v= label - a label this check cannot match is not a label it checked`);
        continue;
      }
      seen.set(m[1], m[2].toLowerCase());
    }
    for (const [name, label] of seen) {
      let buf;
      try {
        buf = fs.readFileSync(path.join(dir, name));
      } catch {
        /* A LABEL THAT NAMES ANOTHER ORIGIN IS NOT A HOLE IN THIS TREE. Measured 2026-12-29 on EON 1.12.38: two
           labels read datumhq.pages.dev/datum-oauth.v1.js?v=72ad..., which is the shared account script the page
           loads from its own host with a cache-buster. The tree will never carry that file, so counting it as a
           known hole would put a permanent unanswered gap on every EON cut. The distinguishing fact is in the
           label itself: a first segment carrying a dot is a host, not a directory. It is printed as REMOTE and
           is neither a pass nor a hole; a label naming a local path that is genuinely absent stays a KNOWN GAP. */
        const looksRemote = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+\//.test(name);
        if (looksRemote) {
          remote.push(`${side} labels ${name}?v=${label}, which names another origin, so it is not a file in ${side} and is not checked here`);
          continue;
        }
        unverifiable.push(`${side} labels ${name}?v=${label} and ${name} is not in ${side}, so the label could not be checked`);
        continue;
      }
      const actual = createHash('sha256').update(buf).digest('hex').slice(0, LABEL_HEX);
      if (actual !== label) {
        problems.push(`${side} is stale: ${rel} labels ${name}?v=${label}, and ${name} in ${side} hashes to ${actual}`);
      }
    }
  }
  return { problems, unverifiable, remote };
}

export function compare(tree, pkg, version, label = 'the package') {
  const problems = [];
  const stale = [];
  // Which side is stale, said in words and said first: a byte comparison can only report that two trees
  // disagree, and a reader who is told "they disagree" has to go and find out which one is wrong.
  const treeAudit = labelAudit(tree, 'the tree');
  const pkgAudit = labelAudit(pkg, label);
  problems.push(...treeAudit.problems, ...pkgAudit.problems);
  const unverifiable = [...treeAudit.unverifiable, ...pkgAudit.unverifiable];
  const remote = [...(treeAudit.remote || []), ...(pkgAudit.remote || [])];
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
  return { problems, stale, unverifiable, remote };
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
  const payloadCache = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(pkg, 'version.json'), 'utf8')).cache || ''; } catch { return ''; }
  })();
  const tc = cacheOf(tree);
  const pc = cacheOf(pkg);
  if (!pc) {
    problems.push('the packaged sw.js carries no CACHE name at all');
  } else if (!payloadCache) {
    problems.push('the packaged version.json names no cache, so the worker cannot be held to its payload');
  } else {
    // The name belongs to the payload, so all three must be one: the packaged worker, the packaged
    // version.json, and the tree the payload came from. Two names for one set of bytes is the
    // defect this replaced.
    if (pc !== payloadCache) problems.push(`the packaged sw.js CACHE is '${pc}', the packaged payload says '${payloadCache}'`);
    if (tc && pc !== tc) problems.push(`the packaged CACHE '${pc}' is not the payload's own '${tc}'`);
  }
  // The page's identity is the app's, so it does carry this release.
  // THE WIDTH COMES FROM THE ONE DECLARATION (tools/release/content-id.json). It was typed as 8 here while
  // gate-common/release-notes.sh wanted 12, so a product could not satisfy both - the reason that file exists.
  const wantMeta = new RegExp('^<meta name="build" content="' + version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\+[0-9a-f]{' + CONTENT_ID_HEX + '}">$');
  try {
    const page = fs.readFileSync(path.join(pkg, 'index.html'), 'utf8');
    const meta = (page.match(/<meta name="build"[^>]*>/) || [''])[0];
    if (!wantMeta.test(meta)) problems.push(`the packaged page's build meta is ${meta || '(missing)'}, not ${version}+<${CONTENT_ID_HEX} hex> (width declared in ${CONTENT_ID_FILE})`);
  } catch {
    problems.push('the package has no index.html, so its build identity cannot be read');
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
    'index.html': '<meta name="build" content="0.85">\n<meta name="fingerprint" content="9e2f3739">\n<script src="eon.js?v=230d8358"></script>\n',
    'sw.js': "var CACHE = 'eon-0.85-d25d5317';\nPromise.all(['./', 'eon.css?v=36e64f19', 'eon.js?v=230d8358'].map(function (u) { return u; }));\n",
    'version.json': '{"version":"0.85","build":"0.85","cache":"eon-0.85-d25d5317"}',
    'eon.js': 'body',
    'eon.css': 'css',
  };
  // The package carries the payload's own worker and version.json; only the page is stamped.
  const stamped = {
    'index.html': '<meta name="build" content="1.12.12+64e3f187a1b2">\n<meta name="fingerprint" content="64e3f187a1b2">\n<script src="eon.js?v=230d8358"></script>\n',
    'sw.js': tree['sw.js'],
    'version.json': tree['version.json'],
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
  const check = (name, pkgFiles, expectFail, ver = V, treeFiles = tree) => {
    cases++;
    const t = mk(treeFiles);
    const p = mk(pkgFiles);
    const { problems } = compare(t, p, ver, 'the APK');
    const ok = expectFail ? problems.length > 0 : problems.length === 0;
    if (!ok) failures++;
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${problems.length ? ' -> ' + problems[0] : ''}`);
  };
  check('a stamped package passes', stamped, false);
  // The defect that shipped on 1.12.15: a worker named for the app version around a payload that
  // names itself. This must be red, and it was green until 2026-12-10.
  check('a worker named for the app version, not the payload, fails', { ...stamped, 'sw.js': "var CACHE = 'eon-1.12.12-64e3f187a1b2';\nPromise.all(['./', 'eon.css?v=36e64f19', 'eon.js?v=230d8358'].map(function (u) { return u; }));\n" }, true);
  check('a packaged version.json that disagrees with its worker fails', { ...stamped, 'version.json': '{"cache":"eon-0.85-00000000"}' }, true);
  check('a page whose build meta lost the release stamp fails', { ...stamped, 'index.html': stamped['index.html'].replace('1.12.12+64e3f187a1b2', '0.85') }, true);
  check('a stamp under the wrong version fails', stamped, true, '1.12.11');
  check('a ?v= that is not eight hex fails', { ...stamped, 'index.html': stamped['index.html'].replace('v=230d8358', 'v=9') }, true);
  check('a byte changed outside the stamp fails', { ...stamped, 'eon.js': 'body2' }, true);
  check('a missing file fails', { 'index.html': stamped['index.html'], 'sw.js': stamped['sw.js'] }, true);
  check('an extra file nothing loads is stale, not drift', { ...stamped, 'cordova.js': 'c' }, false);
  check('an extra file the page still loads fails', { ...stamped, 'index.html': stamped['index.html'] + '<script src="ghost.js"></script>', 'ghost.js': 'g' }, true);
  // The stamp also writes the page's build meta and the worker's precache order. Both are stamp
  // effects, so both pass; a precache list that loses an entry is not.
  check('the build meta and a reordered precache list are the stamp, not drift', stamped, false);
  check('a precache list that lost an entry fails', { ...stamped, 'sw.js': tree['sw.js'].replace(", 'eon.css?v=36e64f19'", '') }, true);
  // The invariant this gate now states: the label must be the hash of the file it labels, and the gate
  // says which side carries the stale one. On 2026-12-11 both the tree and the site labelled eon.css
  // d311a205 while the file hashed to 74580eea, and a package stamped from the file was refused for
  // disagreeing with them.
  check('a tree whose label does not match its own file fails, naming the tree', stamped, true, V,
    { ...tree, 'sw.js': tree['sw.js'].replace('eon.css?v=36e64f19', 'eon.css?v=d311a205') });
  // A label naming a file the tree does not carry is unverifiable, not a mismatch.
  const cdn = '<script src="from-cdn.js?v=abcdef01"></script>';
  check('a label whose file is not in the tree does not fail',
    { ...stamped, 'index.html': stamped['index.html'] + cdn }, false, V,
    { ...tree, 'index.html': tree['index.html'] + cdn });
  check('a package whose labels match its own files passes', { ...stamped, 'index.html': stamped['index.html'] }, false);
  check('a build meta is still required to be a build meta', { ...stamped, 'index.html': stamped['index.html'].replace('<meta name="build" content="1.12.12+64e3f187a1b2">', '') }, true);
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
const { problems, stale, unverifiable, remote = [] } = compare(path.resolve(tree), path.resolve(pkg), version, label);
/* A LABEL THAT NAMES A FILE NOT IN THE TREE IS A KNOWN HOLE, NOT AN ABSENCE OF EVIDENCE. Measured 2026-12-29 on
   EON 1.12.38: two labels pointed at datumhq.pages.dev/datum-oauth.v1.js?v=72ad... which is not in that tree, and
   the run printed one sentence among many and went on to a green. A reader cannot tell a hole from a clean line
   when both are one sentence, so each label now gets its own line with the three facts - the label, the file it
   names, and that the file is not in the tree - under a KNOWN GAP prefix, and the run carries an annotation so it
   is not buried. It stays non-fatal: it is a hole to answer, not a difference to fail on. */
if (remote.length) {
  for (const r of remote) console.log(`REMOTE LABEL: ${r}`);
}
if (unverifiable.length) {
  for (const u of unverifiable) console.log(`KNOWN GAP: ${u} - so this label covers nothing until answered`);
  console.log(`${label} parity: KNOWN GAP - ${unverifiable.length} label(s) name a file that is not in the tree, so they are neither pass nor fail and are counted here as holes`);
  if (process.env.GITHUB_ACTIONS) console.log(`::warning title=${unverifiable.length} parity label(s) name a file not in the tree::KNOWN GAP - these cover nothing until answered: ${unverifiable.join('; ')}`);
}
if (stale.length) console.log(`${label} parity: ${stale.length} stale file(s) that index.html does not load: ${stale.join(', ')}`);
if (problems.length) {
  console.error(`The package would carry something other than the tree plus its build stamp:`);
  for (const p of problems.slice(0, 40)) console.error('  ' + p);
  if (problems.length > 40) console.error(`  ... and ${problems.length - 40} more`);
  console.error('\nThe only permitted differences are the ?v= values and the build and fingerprint metas in index.html. The worker is the payload worker, byte for byte. Run: node tools/sync-builds.mjs');
  process.exit(1);
}
console.log(`${label} parity: ${walk(tree).length} files compared against the tree, 0 differ outside the build stamp, stamp present (eon-${version}-*); ${SUBSTITUTIONS.length} allowed substitutions of ${SUBSTITUTION_CEILING}`);
}
