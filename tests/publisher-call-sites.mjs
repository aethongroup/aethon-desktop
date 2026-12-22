#!/usr/bin/env node
/* A workflow may not call the shared publisher by a path that depends on where the step happens to stand.

   Why: on 10 Dec 2026 e211847c5 routed the three desktop-release publish steps through
   tools/release/publish-release-asset.sh. Two of those steps had already cd'd into work/app/dist to name
   the files they built, so the relative path resolved to work/app/dist/tools/release/... and the Linux job
   died at "Publish the Linux assets" with exit 127 while the release it was about to publish did not exist.
   The Windows job never got that far, so the same line would have failed there too.

   A second shape of the same mistake: a workflow that checks out a branch which does not carry the tool.
   lucid-build-mac and lucid-build-win check out gate-lucid-v58-desktop, and msix has no checkout of the repo
   at all, so no relative path could reach the file on any branch. Those read it from main into /tmp/guard
   and check that what came back is the publisher before using it.

   So a call site must name the script one of two ways:
     - "$GITHUB_WORKSPACE/tools/release/publish-release-asset.sh"  (a checkout that carries it)
     - /tmp/guard/publish-release-asset.sh                          (only after fetching it from main in the
                                                                     same file, with a check that it is
                                                                     the publisher)
   and never a bare relative path.

   This freezes the past rather than pretending it away: tests/publisher-call-sites-exceptions.json lists the
   call sites that were already bare when this check was written, on 2026-12-10, in files this lane did not
   convert. The list may shrink and it may never grow. */
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { emitShaped } from '../tools/ci/findings.mjs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const DIR = '.github/workflows';
const EXC = 'tests/publisher-call-sites-exceptions.json';
const NAME = 'publish-release-asset.sh';

// $GITHUB_WORKSPACE, ${GITHUB_WORKSPACE}, and the fallback form ${GITHUB_WORKSPACE:-$(git rev-parse
// --show-toplevel)} are all anchored: the first two are the checkout root, and the fallback resolves to the
// same directory when the variable is unset. A bare relative path is the only thing this refuses.
const ANCHORED = /\$(?:\{GITHUB_WORKSPACE(?::-?[^}]*)?\}|GITHUB_WORKSPACE)\/tools\/release\/publish-release-asset\.sh/;
const TMPGUARD = /\/tmp\/guard\/publish-release-asset\.sh/;
const FETCH = /contents\/tools\/release\/publish-release-asset\.sh\?ref=main/;

function callSites(text) {
  const out = [];
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (!line.includes(NAME)) return;
    if (/^\s*#/.test(line)) return;               // a comment naming the file is not a call site
    if (line.trimStart().startsWith('#')) return;
    out.push({ line: i + 1, text: line.trim() });
  });
  return out;
}

function judge(text, file, exceptions) {
  const problems = [];
  const sites = callSites(text);
  const fetched = FETCH.test(text);
  for (const s of sites) {
    const bare = !ANCHORED.test(s.text) && !TMPGUARD.test(s.text);
    if (bare) {
      const key = `${file}\t${s.text}`;
      if (exceptions.includes(key)) continue;
      problems.push(`${file}:${s.line} calls the publisher by a path that depends on the step's directory: ${s.text}`);
      continue;
    }
    if (TMPGUARD.test(s.text) && !fetched) {
      problems.push(`${file}:${s.line} uses /tmp/guard/${NAME} but this file never fetches it from main, so the path is a file that may not be there: ${s.text}`);
    }
  }
  return { problems, sites };
}

function run(root) {
  const dir = join(root, DIR);
  const excPath = join(root, EXC);
  if (!existsSync(excPath)) { throw new Error('publisher-call-sites: no exception list at ' + excPath + ', so no frozen call site could be read'); }
  const exceptions = JSON.parse(readFileSync(excPath, 'utf8'));
  const files = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml')) : [];
  const problems = [];
  const seen = new Set();
  let total = 0;
  for (const f of files) {
    const text = readFileSync(join(dir, f), 'utf8');
    const r = judge(text, f, exceptions);
    total += r.sites.length;
    for (const s of r.sites) seen.add(`${f}\t${s.text}`);
    problems.push(...r.problems);
  }
  return { problems, total, seen, files: files.length };
}

const selfTest = (IS_PROGRAM && process.argv.includes('--self-test'));
if (selfTest) {
  const root = mkdtempSync(join(tmpdir(), 'pubcalls-'));
  mkdirSync(join(root, DIR), { recursive: true });
  mkdirSync(join(root, 'tests'), { recursive: true });
  writeFileSync(join(root, EXC), JSON.stringify(['frozen.yml\tbash tools/release/publish-release-asset.sh x']));
  const cases = [
    ['anchored.yml', 'run: |\n  cd work/app/dist\n  bash "$GITHUB_WORKSPACE/tools/release/publish-release-asset.sh" "$TAG" *.exe\n', 0, 'anchored call after a cd'],
    ['relative.yml', 'run: |\n  cd work/app/dist\n  bash tools/release/publish-release-asset.sh "$TAG" *.exe\n', 1, 'bare relative call after a cd'],
    ['tmpguard.yml', 'run: |\n  bash /tmp/guard/publish-release-asset.sh "$TAG" *.dmg\n', 1, '/tmp/guard with no fetch'],
    ['tmpguard2.yml', 'run: |\n  gh api "repos/o/r/contents/tools/release/publish-release-asset.sh?ref=main" > /tmp/guard/publish-release-asset.sh\n  bash /tmp/guard/publish-release-asset.sh "$TAG" *.dmg\n', 0, '/tmp/guard after a fetch from main'],
    ['frozen.yml', 'run: |\n  bash tools/release/publish-release-asset.sh x\n', 0, 'a frozen pre-existing call site'],
    // defaulted-input-ok: this fallback is the fixture under test - a workflow body written into a temp
    // tree to prove the publisher rule accepts the anchored form. Nothing here reads the value.
    ['fallback.yml', 'run: |\n  bash "${GITHUB_WORKSPACE:-$(git rev-parse --show-toplevel)}/tools/release/publish-release-asset.sh" "$TAG" *.dmg\n', 0, 'the GITHUB_WORKSPACE fallback form'],
    ['comment.yml', 'run: |\n  # never call tools/release/publish-release-asset.sh this way\n  bash "$GITHUB_WORKSPACE/tools/release/publish-release-asset.sh" a\n', 0, 'a comment naming the file'],
  ];
  let bad = 0;
  for (const [name, body, want, why] of cases) {
    writeFileSync(join(root, DIR, name), body);
    const r = run(root);
    const got = r.problems.filter(p => p.startsWith(name + ':')).length;
    const ok = got === want;
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${why} -> ${got} problem(s), expected ${want}`);
  }
  console.log(bad === 0 ? 'self-test: 7 cases, every planted case failed where it had to' : `self-test: ${bad} case(s) wrong`);
  process.exit(bad === 0 ? 0 : 1);
}

const r = run('.');
if (!existsSync(EXC)) { console.log('FAIL: no exception list at ' + EXC + ', so the frozen call sites were not read'); process.exit(1); }
const exceptions = JSON.parse(readFileSync(EXC, 'utf8'));
const stale = exceptions.filter(e => !r.seen.has(e));
for (const p of r.problems) emitShaped(p);
if (stale.length) for (const s of stale) console.log('note: frozen entry no longer present, it can be removed: ' + s);
if (r.problems.length) {
  console.log(`FAIL: ${r.problems.length} publisher call site(s) in ${r.files} workflows`);
  process.exit(1);
}
console.log(`PASS: ${r.total} publisher call site(s) in ${r.files} workflows all name a path that does not depend on the step's directory (${exceptions.length} frozen pre-existing site(s))`);
