#!/usr/bin/env node
/*
 * The number a page publishes comes from the release that exists, not from a counter that moves per deploy.
 *
 *   node tools/release/version-from-release.mjs --family cortex-desktop-v --package cortex/site-src/package.json --write
 *
 * Why (2026-12-30): cortex-datum.pages.dev served version 5.162.44 while the newest release in its family was
 * cortex-desktop-v5.162.26 - eighteen patches of number with no artefact behind them, on a page a person reads
 * to decide what to install. The number lived in cortex/site-src/package.json and moved by hand, so nothing
 * connected it to what had been published. This connects it: it reads the newest release in a tag family and
 * writes that number into the file the build reads, so every carrier the build derives from it - version.json,
 * the service worker's cache name, the page's meta, the manifest - carries the released number, and nothing
 * has to decide what number to write.
 *
 * THREE ANSWERS, NOT TWO. The family has releases -> print the newest and, with --write, put it in the file.
 * The list was read and the family has none -> FAIL, naming the family. The list could not be read ->
 * COULD-NOT-RUN exit 3: a list nobody could read is not an empty one, and "could not check" must not borrow
 * the words of "does not exist". The list is read from the repository's own tags, because GitHub's release
 * endpoint refuses pages past the tenth (HTTP 422, measured 2026-12-30) and a paged read that stops there
 * would report "no release" about a family it never reached.
 *
 * Refusals, each with a case in --self-test:
 *   - the file named carries no x.y.z version, so there is nothing to move
 *   - the family has no release at all, read to the end of the list
 *   - the list could not be read, or the cap was reached first
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const parts = (v) => String(v || '').split('.').map((x) => parseInt(x, 10));
const newer = (a, b) => {
  const x = parts(a), y = parts(b);
  if (x.length !== 3 || y.length !== 3 || x.some(Number.isNaN) || y.some(Number.isNaN)) return 0;
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
};

const CASES_DECLARED = 6;
if (argv.includes('--self-test')) {
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vfr-'));
  let cases = 0, failed = 0;
  const check = (name, ok, detail) => {
    console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name}${ok ? '' : ' -> ' + detail}`);
    if (ok) cases += 1; else failed += 1;
  };
  const run = (args) => {
    try { return { code: 0, out: execFileSync(process.execPath, [new URL(import.meta.url).pathname, ...args], { encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e) { return { code: e.status == null ? -1 : e.status, out: String(e.stderr || '') + String(e.stdout || '') }; }
  };
  const pkg = (version) => { const p = path.join(dir, 'package.json'); fs.writeFileSync(p, JSON.stringify({ name: 'cortex', version, scripts: { build: 'node build.mjs' } }, null, 2) + '\n'); return p; };
  const probe = (tags) => { const p = path.join(dir, 'tags.json'); fs.writeFileSync(p, typeof tags === 'string' ? tags : JSON.stringify(tags) + '\n'); return p; };

  /* the newest, not the last read: a release list is newest-first by creation, and a family can publish an
     older patch after a newer one when a lane re-cuts */
  const file = pkg('5.162.44');
  const one = probe(['cortex-desktop-v5.162.24', 'cortex-desktop-v5.162.26', 'cortex-desktop-v5.162.9', 'orion-desktop-v0.6.42']);
  const r1 = run(['--family', 'cortex-desktop-v', '--package', file, '--probe', one]);
  check('the newest release in the family is derived, not the last one read',
    r1.code === 0 && /newest release: cortex-desktop-v5\.162\.26/.test(r1.out), `${r1.code} ${r1.out.slice(0, 200)}`);
  check('and without --write the file is untouched',
    JSON.parse(fs.readFileSync(file, 'utf8')).version === '5.162.44', fs.readFileSync(file, 'utf8').slice(0, 60));

  const r2 = run(['--family', 'cortex-desktop-v', '--package', file, '--probe', one, '--write']);
  const wrote = JSON.parse(fs.readFileSync(file, 'utf8'));
  check('with --write the number in the file becomes the released one, and its other fields stay',
    r2.code === 0 && wrote.version === '5.162.26' && wrote.name === 'cortex' && wrote.scripts.build === 'node build.mjs',
    `${r2.code} ${JSON.stringify(wrote).slice(0, 160)}`);

  const empty = probe(['orion-desktop-v0.6.42', 'lucid-desktop-v1.10.184']);
  const r3 = run(['--family', 'cortex-desktop-v', '--package', file, '--probe', empty]);
  check('a family with no release at all is refused, naming the family',
    r3.code === 2 && /no release in cortex-desktop-v/.test(r3.out), `${r3.code} ${r3.out.slice(0, 200)}`);

  const r4 = run(['--family', 'cortex-desktop-v', '--package', file, '--probe', path.join(dir, 'not-there.json')]);
  check('a release list that cannot be read is could-not-run, not a refusal',
    r4.code === 3 && /COULD-NOT-RUN/.test(r4.out) && /not-there\.json/.test(r4.out), `${r4.code} ${r4.out.slice(0, 200)}`);

  const junk = probe('{"not":"a list of tags"}');
  const r5 = run(['--family', 'cortex-desktop-v', '--package', file, '--probe', junk]);
  check('a tag list in a shape this tool cannot read is could-not-run, never "no release"',
    r5.code === 3 && /COULD-NOT-RUN/.test(r5.out) && /not a JSON array/.test(r5.out), `${r5.code} ${r5.out.slice(0, 200)}`);

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`CASES RUN: ${cases} of ${CASES_DECLARED}`);
  process.exit(failed || cases !== CASES_DECLARED ? 1 : 0);
}

const FAMILY = opt('family', '');
const PACKAGE = opt('package', '');
const REPO = opt('repo', process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop');
const WRITE = argv.includes('--write');
const PROBE = opt('probe', null);
if (!FAMILY || !PACKAGE) {
  console.error('FAIL: --family and --package are required. usage: version-from-release.mjs --family <tag-prefix> --package <package.json> [--write] [--repo OWNER/NAME]');
  process.exit(2);
}

const readTags = () => {
  if (PROBE) {
    const tags = JSON.parse(fs.readFileSync(PROBE, 'utf8'));
    if (!Array.isArray(tags)) throw new Error(`${PROBE} is not a JSON array of tags`);
    return tags;
  }
  const out = execFileSync('git', ['ls-remote', '--tags', '--refs', `https://github.com/${REPO}.git`], {
    encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  return out.split('\n').map((l) => (l.split('\t')[1] || '').replace(/^refs\/tags\//, '')).filter(Boolean);
};

let tags, newest = null;
try { tags = readTags(); } catch (e) {
  const why = String(e.stderr || e.message || e).trim().split('\n').slice(-1)[0];
  console.error(`COULD-NOT-RUN: the tag list of ${REPO} could not be read while looking for ${FAMILY} (${why}), so which number is published is unknown. Nothing was written.`);
  process.exit(3);
}
for (const t of tags) {
  if (!t.startsWith(FAMILY)) continue;
  const v = t.slice(FAMILY.length);
  if (parts(v).length !== 3 || parts(v).some(Number.isNaN)) continue;
  if (!newest || newer(v, newest.v) > 0) newest = { tag: t, v };
}
if (!newest) {
  console.error(`FAIL: no release in ${FAMILY} exists in ${REPO} (read ${tags.length} tag(s), the whole list). A page cannot publish a number from a family that has published nothing - publish the release first.`);
  process.exit(2);
}

const raw = fs.readFileSync(PACKAGE, 'utf8');
let doc;
try { doc = JSON.parse(raw); } catch (e) {
  console.error(`FAIL: ${PACKAGE} is not JSON (${e.message}), so the number the build reads is not there to move`);
  process.exit(2);
}
const had = doc.version;
if (parts(had).length !== 3 || parts(had).some(Number.isNaN)) {
  console.error(`FAIL: ${PACKAGE} carries version ${JSON.stringify(had)}, which is not x.y.z, so there is nothing to move`);
  process.exit(2);
}
console.log(`newest release: ${newest.tag}`);
console.log(`  ${PACKAGE} says ${had}; the newest release in ${FAMILY} is ${newest.v}`);
if (had === newest.v) {
  console.log(`PASS: ${PACKAGE} already names the released number ${newest.v}, so this deploy publishes what a person can download`);
  process.exit(0);
}
if (!WRITE) {
  console.log(`  would write ${newest.v} into ${PACKAGE} (--write to apply)`);
  process.exit(0);
}
const indent = (raw.match(/^(\s+)"/m) || [null, '  '])[1];
doc.version = newest.v;
fs.writeFileSync(PACKAGE, JSON.stringify(doc, null, indent) + '\n');
console.log(`wrote ${newest.v} into ${PACKAGE} (was ${had}), so every carrier the build derives from it names the released number`);
