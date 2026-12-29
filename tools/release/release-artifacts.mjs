#!/usr/bin/env node
/* A RELEASE IS NOT DONE UNTIL ITS CHANGELOG AND ITS ZIP EXIST IN THE SAME ACT AS THE RELEASE.
 *
 * Measured 2026-12-29: cortex 5.162.42 was live on the host while the newest changelog in the tree was
 * 5.162.41 and the newest complete zip was packed from the 5.162.41 tree. Two artifacts trailing one version
 * behind is how a person ends up holding a zip that describes a program they are not running, and it is the
 * same shape as a proof sentence written from memory: the thing that should be checked was written down by
 * hand, later, when someone remembered.
 *
 * So this refuses. Given a product tree and the version its package.json carries, it demands a
 * CHANGELOG-v<version>.md beside the tree's other changelogs, and a complete source zip named for that
 * version in the artifacts directory. Either one missing is not a warning: the release is not a release.
 *
 * Usage:
 *   node tools/release/release-artifacts.mjs --tree cortex/site-src --dir <artifacts> [--zip-prefix CORTEX]
 *   node tools/release/release-artifacts.mjs --self-test
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function verdict({ tree, dir, version, zipPrefix = 'CORTEX' }) {
  if (!version) return { code: 1, message: 'FAIL [release-artifacts]: the tree carries no version, so nothing can be named for it' };
  const changelog = join(tree, `CHANGELOG-v${version}.md`);
  const zipName = `${zipPrefix}-v${version}-source.zip`;
  const zip = join(dir, zipName);
  const missing = [];
  if (!existsSync(changelog)) missing.push(`no ${changelog} - the version has no entry saying what shipped`);
  if (!existsSync(zip)) {
    const near = existsSync(dir) ? readdirSync(dir).filter((f) => f.startsWith(zipPrefix + '-v') && f.endsWith('-source.zip')).sort() : [];
    missing.push(`no ${zipName}${near.length ? ` (the newest complete zip is ${near[near.length - 1]}, which is a different tree)` : ''}`);
  }
  if (missing.length) {
    return { code: 1, message: `FAIL [release-artifacts]: ${version} is not a release yet.\n  ` + missing.join('\n  ') + `\n  A version with no changelog or no zip packed from its own tree is not a release.` };
  }
  return { code: 0, message: `${version}: changelog and complete zip are both present (${zipName})` };
}

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };

function selfTest() {
  const cases = [
    ['a version with neither artifact is refused, naming both',
      { tree: '/nonexistent/tree', dir: '/nonexistent/dir', version: '9.9.9' }, 1, /no .*CHANGELOG-v9\.9\.9\.md[\s\S]*no CORTEX-v9\.9\.9-source\.zip/],
    ['a tree with no version cannot be named for one',
      { tree: '.', dir: '.', version: '' }, 1, /carries no version/],
  ];
  let bad = 0;
  for (const [label, input, want, re] of cases) {
    const got = verdict(input);
    if (got.code !== want || !re.test(got.message)) { console.log(`FAIL: ${label} -> ${got.code}: ${got.message}`); bad = 1; }
    else console.log(`PASS ${label}`);
  }
  const real = verdict({ tree: 'cortex/site-src', dir: process.env.CORTEX_ARTIFACTS || '/workspace/cortex-v5162-36', version: '5.162.43' });
  if (real.code !== 0) { console.log(`FAIL: the real 5.162.43 is refused: ${real.message}`); bad = 1; }
  else console.log('PASS a version that has both artifacts is accepted');
  console.log(`release-artifacts self-test: ${cases.length + 1} cases ran`);
  process.exit(bad);
}

if (argv.includes('--self-test')) selfTest();

const tree = opt('--tree') || 'cortex/site-src';
const dir = opt('--dir') || '';
let version = opt('--version') || '';
if (!version) {
  try { version = JSON.parse(readFileSync(join(tree, 'package.json'), 'utf8')).version || ''; } catch (e) { version = ''; }
}
const got = verdict({ tree, dir, version, zipPrefix: opt('--zip-prefix') || 'CORTEX' });
if (got.code !== 0) { console.error(got.message); process.exit(1); }
console.log(got.message);
