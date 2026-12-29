#!/usr/bin/env node
/* THE MIXED PAIR IS ONE BUILD, AND NO READER MAY TYPE A WIDTH OF ITS OWN.
 *
 * Gate 52224009530, 2026-12-28: eon's page served a76bb431204e and its worker eon-va76bb43; datum-tv's page
 * v29fc16a3ff4f and its worker v29fc16a. Both pairs were one build. The reader called both "two names for one
 * build" because it sliced each side to eight characters before comparing. The red was about the width, not the
 * product, and a red about the wrong thing trains everyone to ignore the row.
 *
 * Two halves, both needed:
 *   1. THE PAIR. The two real mixed pairs must read as one build, and a pair that genuinely differs must not.
 *      This half fails if the comparison ever goes back to one width.
 *   2. THE SWEEP. Every reader in this repository that reads a content id must accept the width its product
 *      declares (tools/release/content-id.json). A reader that types a bounded width below the floor is the
 *      defect that produced this file, so it fails here by name and line rather than on a served host later.
 *
 * Exit: 0 clean, 1 a mixed pair read as two builds or a reader types a width, 3 could not measure.
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compare, sameBuild } from '../tools/release/build-name.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0;
const ok = (n, c, g) => { if (c) console.log('PASS ' + n); else { console.log(`FAIL ${n}${g ? ' - got ' + g : ''}`); fail++; } };

/* ---- 1. THE PAIR ------------------------------------------------------------------------------------------ */
const pair = (product, page, worker) => compare(product, page, worker).state;
ok('eon: a twelve-hex page and its seven-hex worker are one build', pair('eon', 'a76bb431204e', 'eon-va76bb43') === 'same', pair('eon', 'a76bb431204e', 'eon-va76bb43'));
ok('datum-tv: the same pair with the v on both sides', pair('datum-tv', 'v29fc16a3ff4f', 'v29fc16a') === 'same', pair('datum-tv', 'v29fc16a3ff4f', 'v29fc16a'));
ok('a mixed pair that really differs is still two names', pair('eon', 'a76bb431204e', 'eon-v9c1e4d2') === 'DISAGREE', pair('eon', 'a76bb431204e', 'eon-v9c1e4d2'));
ok('two twelve-hex names that differ are two names', pair('eon', 'a76bb431204e', 'eon-v9c1e4d2ff33') === 'DISAGREE');
ok('a worker naming fewer than seven hex is not an id', pair('forge', 'v89ba4b0', 'forge-vbbeb8') === 'DISAGREE');
ok('a prefix shorter than the floor is never one build', sameBuild('a76bb43', 'a76bb43') === true && sameBuild('a76bb', 'a76bb') === false);
ok('the product prefix does not decide the comparison', pair('forge', 'v05e7b7a', 'forge-v05e7b7a') === 'same');

/* ---- 2. THE SWEEP ---------------------------------------------------------------------------------------- */
const declaration = JSON.parse(readFileSync(join(ROOT, 'tools/release/content-id.json'), 'utf8'));
const floor = Number(declaration.hex || 0);
ok(`the declaration names a floor of at least twelve hex (${floor})`, floor >= 12, floor);
// A product's width is its own and may not change once it has shipped (content-id.json says so), so the
// products below the floor are correct: lucid, cortex and forge published seven before the floor moved. What
// must not happen is a width below the shortest run this fleet has ever published.
const tooNarrow = Object.entries(declaration.products || {}).filter(([, w]) => Number(w) < 7);
ok('every declared product width is at least seven', tooNarrow.length === 0, JSON.stringify(tooNarrow));

/* A READER TYPING A WIDTH. The shape swept is a content id in a regex: a v (required or optional) immediately
 * before a hex class whose top is bounded. That is the shape that produced this file - ^v[0-9a-f]{7,8}$ in
 * i18n_restamp.mjs and cortex-site-behind.yml, v?([0-9a-f]{7,8}) here, v[0-9a-f]{7} in almahdy's manifest
 * reader - and it is narrow enough that a commit SHA, a colour and a UUID are not this shape.
 *
 * REVIEWED AND LEFT, 2026-12-28, because their width is a different id's and not a content id's:
 *   tools/sync-builds.mjs          a legacy eon cache name; the v-form alternative beside it accepts any width
 *   .github/workflows/eon-android-build.yml  the ?v= values and a meta pattern whose [^"]* already absorbs 12
 *   tools/release/like-with-like.mjs         a table that names widths as kinds (fingerprint8, fingerprint16)
 *   tools/release/build-id.py      a planted-edit token inside a self-test
 * A reader whose width is wrong for a different id is a different finding; sweeping it in here would make this
 * fixture about every hex in the repository and it would stop being read.
 *
 * THE ?v= LABEL WAS ON THAT LIST AND CAME OFF IT ON 2026-12-29, on main's order, because being a different id's
 * width was not the whole story: tools/payload-stamp-check.mjs matched ?v=([0-9a-fA-F]{8}) and computed the
 * expected label with slice(0, 8), so a twelve-hex label matched NOTHING and the file it named was neither
 * checked nor counted as a hole - an unmeasured thing reading as fine. The label width is now declared
 * (label_hex) and read, and a label of any other width is a REFUSAL naming it. Part 3 below holds that. */
const BOUNDED = /v\??\[0-9a-f\]\{(\d+)(?:,(\d+))?\}/g;
const ALLOW = new Map([
  ['tools/release/build-id.py', 'a planted-edit token inside a self-test: it is the shape the fixture feeds the normaliser to prove the audit still covers it, not a reader'],
  ['tools/release/like-with-like.mjs', 'a table that names widths as kinds (fingerprint8, fingerprint16) so a comparison can refuse unlike values; it never reads a content id'],
  ['tools/release/deploy-prism.sh', 'reads the declared width from content-id.json and keeps a seven-hex fallback for a product that has not migrated - the fallback is a width, and it is why this file is named here rather than silently passing'],
  ['tests/build-id-path-independence.mjs', "asserts the width of the one product it derives for (forge, declared 7) - a test of that product's width, not a reader of another product's id"],
  ['tools/release/stamp-build.mjs', 'a comment quoting the error text of 2026-12-27, not a live pattern'],
  ['tools/release/tree-carries-its-id.mjs', 'a comment describing the fallback it used to have, not a live pattern'],
  ['tools/release/build-name.mjs', 'this is the one comparison: its floor of seven is the shortest run the fleet has published, and it never bounds the top'],
  ['tools/release/check-worker-stamp.mjs', 'the mixed-pair cases in its own self-test, which are values, not patterns'],
  ['tests/build-name-width.mjs', 'this file: the sweep pattern itself'],
]);
const DIRS = ['tools', '.github', 'tests', 'almasa-store-src', 'almahdy-store-src'];
const EXTS = /\.(mjs|js|cjs|sh|py|yml|yaml)$/;
const SKIP = /(^|\/)(node_modules|\.git|workflows-archive|vendor|dist)(\/|$)/;

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (SKIP.test(p)) continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (EXTS.test(e)) out.push(p);
  }
  return out;
}

let scanned = 0, offenders = [];
for (const d of DIRS) {
  for (const file of walk(join(ROOT, d))) {
    scanned++;
    const rel = relative(ROOT, file);
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|#|\*|<!--)/.test(line) && !/\$\{\{/.test(line)) return; // prose, not a pattern
      BOUNDED.lastIndex = 0;
      let m;
      while ((m = BOUNDED.exec(line))) {
        const hi = Number(m[2] || m[1] || 0);
        // A floor with no ceiling ({7,}) accepts every width above it - that is the shape we want.
        if (!hi) continue;
        if (hi >= floor) continue;
        if (ALLOW.has(rel)) continue;
        offenders.push(`${rel}:${i + 1} types a width of ${m[0]}`);
      }
    });
  }
}
if (!scanned) { console.log('COULD-NOT-MEASURE: no reader files were found, so nothing was swept'); process.exit(3); }
ok(`every reader accepts the declared width (${scanned} files swept)`, offenders.length === 0, '\n  ' + offenders.join('\n  '));

/* ---- 3. THE OTHER TWO IDENTITIES -------------------------------------------------------------------------
 * The content id was the first identity in this fleet to get a declaration. Two more were typed by hand until
 * 2026-12-29: the payload id ('p' + hex over a payload's own bytes) and the ?v= cache-buster label. Both now
 * read the same file, and both are proved here the way main asked: the reader that typed the other number must
 * REFUSE today's correct value, and the reader that reads the declaration must ACCEPT it. A check that has only
 * ever been seen passing has not been seen working. */
import { payloadWidthProblem, labelAudit } from '../tools/payload-stamp-check.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const PAYLOAD_HEX = declaration.payload_hex;
const LABEL_HEX = declaration.label_hex;
ok(`the declaration names a payload width (${PAYLOAD_HEX}) and a label width (${LABEL_HEX})`,
  Number.isInteger(PAYLOAD_HEX) && Number.isInteger(LABEL_HEX), JSON.stringify({ PAYLOAD_HEX, LABEL_HEX }));

/* today's ident payload, built by the writer that makes it, not typed here */
const identPayload = execFileSync('python3', ['-c', `
import importlib.util, os, tempfile
spec = importlib.util.spec_from_file_location('ips', 'tools/release/ident-payload-stamp.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
d = tempfile.mkdtemp(); open(os.path.join(d, 'a.js'), 'w').write('x')
print(m.payload_id(d))
`], { cwd: ROOT, encoding: 'utf8' }).trim();
const identHex = identPayload.replace(/^p/, '');
ok(`the ident writer publishes a ${PAYLOAD_HEX}-hex payload (${identPayload})`,
  /^p[0-9a-f]+$/.test(identPayload) && identHex.length === PAYLOAD_HEX, identPayload);
ok('the declaration-driven reader ACCEPTS today\'s ident payload',
  payloadWidthProblem(identPayload, 'ident') === '', payloadWidthProblem(identPayload, 'ident'));
const typedTwelve = payloadWidthProblem(identPayload, 'ident', { widthOverride: 12 });
ok('a reader that typed twelve REFUSES today\'s ident payload, naming both widths',
  typedTwelve.includes('7 hex') && typedTwelve.includes('12'), typedTwelve);
ok('a payload of the wrong width is refused by the declaration-driven reader too',
  payloadWidthProblem('p' + 'a'.repeat(PAYLOAD_HEX + 1), 'ident') !== '');

/* the label, both ways */
const labelDir = (label) => {
  const d = mkdtempSync(join(tmpdir(), 'label-'));
  const js = 'console.log(1);\n';
  writeFileSync(join(d, 'a.js'), js);
  writeFileSync(join(d, 'index.html'), `<script src="a.js?v=${label}"></script>\n`);
  writeFileSync(join(d, 'sw.js'), `Promise.all(['a.js?v=${label}']);\n`);
  return { dir: d, hash: createHash('sha256').update(js).digest('hex') };
};
const good = labelDir('');
const goodHash = good.hash.slice(0, LABEL_HEX);
rmSync(good.dir, { recursive: true, force: true });
const g = labelDir(goodHash);
const gAudit = labelAudit(g.dir, 'the tree');
ok(`a ${LABEL_HEX}-hex label that matches its file passes`, gAudit.problems.length === 0, JSON.stringify(gAudit.problems));
rmSync(g.dir, { recursive: true, force: true });
const wide = labelDir(good.hash.slice(0, LABEL_HEX + 4));
const wAudit = labelAudit(wide.dir, 'the tree');
ok('a label of another width is REFUSED by name, not skipped',
  wAudit.problems.some((p) => p.includes('?v=') && p.includes(String(LABEL_HEX))), JSON.stringify(wAudit.problems));
rmSync(wide.dir, { recursive: true, force: true });

console.log(fail ? `BUILD-NAME-WIDTH FAIL (${fail})` : 'BUILD-NAME-WIDTH PASS');
process.exit(fail ? 1 : 0);
