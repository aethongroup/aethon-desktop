#!/usr/bin/env node
/**
 * A workflow that downloads the setup kit has to say what it expects.
 *
 * Fifty-odd workflows extract a downloaded kit and build with it. Most of them fetch it by release
 * asset id and never check the bytes, so a download that is truncated, replaced or served by the wrong
 * release becomes a build that is quietly not the build it claims to be. That is latent until it is
 * not, and the answer is one rule rather than fifty edits: any workflow that names one of the kit asset
 * ids must also carry a verification - a sha256 compared against asset-baseline.json, or a literal pin
 * with the comparison next to it.
 *
 * This is a lint, not a fixer. It never edits anything.
 *
 *   node tools/ci/lint-kit-downloads.mjs            fail if any workflow downloads a kit unverified
 *   node tools/ci/lint-kit-downloads.mjs --list     list every workflow and its verdict, exit 0
 *
 * exit: 0 every kit download is verified (or there are none)
 *       1 at least one workflow downloads a kit and does not verify it, and each is named
 *       3 the workflows directory could not be read - nothing was checked, which is not a pass
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { emitShaped } from './findings.mjs';

// The kit assets, by the id the authenticated API serves them under. One id per kit generation, so a
// workflow pinned to an older kit is still caught.
const KIT_ASSET_IDS = [
  '839052604', // kit.tgz, setup-kit-v2
  '855070575', // kit-v4.tgz, setup-kit-v4
  '855079840', // kit-v6.tgz, setup-kit-v6
  '864299504', // aethon-setup-kit-v3.tgz, setup-kit-bytes-v3
];

// What counts as verification, in the shapes the converted workflows actually use.
const VERIFY_PATTERNS = [
  /asset-baseline\.json/,
  /KIT_SHA\s*=/,
  /sha256sum[^\n]*\n?[^\n]*!=\s*"?\$?\{?KIT_SHA/i,
  /matches the pin/,
  /fetch-kit\.sh/,
];

const args = process.argv.slice(2);
const LIST = args.includes('--list');

// The self-test: a lint nobody has seen reject anything is a lint nobody knows works. It builds two
// trees in a temporary directory - one that downloads a kit and checks it, one that downloads and does
// not - and requires the second to fail and the first to pass.
if (args.includes('--self-test')) {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const self = new URL(import.meta.url).pathname;
  const cases = [
    { name: 'unverified download', body: 'run: curl https://api.github.com/repos/o/r/releases/assets/839052604 -o kit.tgz && tar -xzf kit.tgz', want: 1 },
    { name: 'verified against the baseline', body: 'run: curl .../releases/assets/839052604 -o kit.tgz && node -e "check(asset-baseline.json)"', want: 0 },
    { name: 'verified by a pin', body: 'run: curl .../releases/assets/855070575 -o kit.tgz && KIT_SHA=abc && [ "$(sha256sum kit.tgz)" = "$KIT_SHA" ]', want: 0 },
    { name: 'no kit at all', body: 'run: echo hello', want: 0 },
  ];
  let bad = 0;
  for (const c of cases) {
    const dir = mkdtempSync(join(tmpdir(), 'kitlint-'));
    mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
    writeFileSync(join(dir, '.github', 'workflows', 'case.yml'), `name: case\non: workflow_dispatch\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - name: s\n        ${c.body}\n`);
    let got = 0;
    try { execFileSync(process.execPath, [self], { cwd: dir, stdio: 'pipe' }); got = 0; }
    catch (e) { got = e.status; }
    rmSync(dir, { recursive: true, force: true });
    const ok = got === c.want;
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}: expected exit ${c.want}, got ${got}`);
  }
  console.log(bad === 0 ? 'self-test: every case behaved' : `self-test: ${bad} case(s) did not behave`);
  process.exit(bad === 0 ? 0 : 1);
}
const DIR = join(process.cwd(), '.github', 'workflows');

let files;
try {
  files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f)).sort();
} catch (e) {
  console.error(`COULD-NOT-RUN: ${DIR} could not be read (${e.message}), so no workflow was checked`);
  process.exit(3);
}

const rows = [];
for (const f of files) {
  let body;
  try { body = readFileSync(join(DIR, f), 'utf8'); }
  catch (e) { console.error(`COULD-NOT-RUN: ${f} could not be read (${e.message})`); process.exit(3); }

  const ids = KIT_ASSET_IDS.filter((id) => body.includes('releases/assets/' + id));
  if (!ids.length) continue;
  const verified = VERIFY_PATTERNS.some((re) => re.test(body));
  // The line of the first asset id, so the finding names a place a person can open. A finding without one
  // is a finding gate-vs-base cannot attribute and a reader has to hunt for.
  const lines = body.split('\n');
  let line = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (KIT_ASSET_IDS.some((id) => lines[i].includes('releases/assets/' + id))) { line = i + 1; break; }
  }
  rows.push({ f, ids, verified, line });
}

const bad = rows.filter((r) => !r.verified);

if (LIST) {
  for (const r of rows) console.log(`${r.verified ? 'ok   ' : 'UNVERIFIED'} ${r.f}  (${r.ids.join(', ')})`);
  console.log(`${rows.length} workflow(s) download a kit; ${bad.length} unverified`);
  process.exit(0);
}

if (!rows.length) {
  console.log('PASS: no workflow downloads a kit by asset id');
  process.exit(0);
}
if (!bad.length) {
  console.log(`PASS: all ${rows.length} workflow(s) that download a kit also verify it`);
  process.exit(0);
}

// The finding shape gate-vs-base reads: `path:line  objection`. These used to go out as an indented list
// under a FAIL line, which the attributor could not parse, so a defect this gate found could never be called
// pre-existing - and lint-finding-shape was red for the same reason.
for (const r of bad) {
  emitShaped(`${r.f}:${r.line}  downloads kit asset ${r.ids.join(', ')} and never checks the bytes it extracted`);
}
console.error(`FAIL: ${bad.length} of ${rows.length} workflow(s) download a kit and never check the bytes`);
console.error('');
console.error('Each of these extracts a downloaded kit and builds with it. Verify the bytes against');
console.error('tools/release/asset-baseline.json - or fetch it with tools/release/fetch-kit.sh, which');
console.error('takes the sha256 pin and refuses anything that is not it.');
process.exit(1);
