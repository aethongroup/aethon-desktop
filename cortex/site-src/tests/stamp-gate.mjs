// A deploy must not publish a tree that cannot name itself.
//
// The defect this exists for: on 2026-12-11 cortex-datum served version.json with build
// "vplaceholder". build.mjs writes that placeholder into four carriers, derives the id from the
// settled tree, and only then replaces it - a build that dies in between leaves a tree whose carriers
// all say "vplaceholder". They agree with each other, so the deploy's agreement check compared two
// placeholders, found them equal, and went green. A check that reads a placeholder reports a pass.
//
//   node tests/stamp-gate.mjs
//
// Four cases, because a gate that only ever passes is not evidence: a real tree passes; a placeholder
// tree is refused; carriers that disagree are refused; a tree with no version.json is refused as
// unmeasurable rather than as fine.
import { spawnSync, execSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(SITE, '..', '..');
const GATE = join(REPO, 'tools', 'release', 'assert-cortex-stamp.sh');
const fails = [];
const check = (ok, what, detail) => { if (!ok) fails.push(what + (detail ? ' - ' + detail : '')); console.log((ok ? 'ok   ' : 'FAIL ') + what + (detail && !ok ? ' - ' + detail : '')); };
const run = (dir) => spawnSync('bash', [GATE, dir], { encoding: 'utf8' });

// A copy that is shaped like the repo: the guard reaches ../../../tools/release/build-id.py.
const tree = (mutate) => {
  const root = mkdtempSync('/tmp/stamp-gate-');
  const dir = join(root, 'cortex', 'site-src');
  mkdirSync(join(dir, 'public'), { recursive: true });
  mkdirSync(join(dir, 'tools'), { recursive: true });
  mkdirSync(join(root, 'tools', 'release'), { recursive: true });
  for (const f of ['version.json', 'sw.js', 'index.html', 'manifest-files.json']) {
    copyFileSync(join(SITE, 'public', f), join(dir, 'public', f));
  }
  copyFileSync(join(SITE, 'package.json'), join(dir, 'package.json'));
  copyFileSync(join(SITE, 'tools', 'guard-build-stamp.mjs'), join(dir, 'tools', 'guard-build-stamp.mjs'));
  cpSync(join(REPO, 'tools', 'release'), join(root, 'tools', 'release'), { recursive: true });
  if (mutate) mutate(dir);
  return { root, dir };
};

// 1. the real tree
{
  const r = run(SITE);
  check(r.status === 0, 'the committed tree passes the gate', (r.stdout + r.stderr).trim().split('\n').pop());
}

// 2. a placeholder tree - the state that shipped
{
  const { root, dir } = tree((d) => {
    const v = JSON.parse(readFileSync(join(d, 'public', 'version.json'), 'utf8'));
    const id = v.build;
    v.build = 'vplaceholder';
    writeFileSync(join(d, 'public', 'version.json'), JSON.stringify(v, null, 2) + '\n');
    for (const f of ['sw.js', 'index.html']) {
      writeFileSync(join(d, 'public', f), readFileSync(join(d, 'public', f), 'utf8').split(id).join('vplaceholder'));
    }
    const m = JSON.parse(readFileSync(join(d, 'public', 'manifest-files.json'), 'utf8'));
    m.build = 'vplaceholder';
    writeFileSync(join(d, 'public', 'manifest-files.json'), JSON.stringify(m, null, 2) + '\n');
  });
  const r = run(dir);
  check(r.status === 1, 'a placeholder tree is refused', 'exit ' + r.status);
  check(/vplaceholder/.test(r.stdout + r.stderr), 'the refusal names the placeholder', (r.stdout + r.stderr).trim().split('\n')[0]);
  rmSync(root, { recursive: true, force: true });
}

// 3. carriers that disagree
{
  const { root, dir } = tree((d) => {
    // A tree that names itself, then one carrier moves: the disagreement case, not the placeholder case.
    for (const f of ['version.json', 'sw.js', 'index.html', 'manifest-files.json']) {
      const q = join(d, 'public', f);
      writeFileSync(q, readFileSync(q, 'utf8').split('vplaceholder').join('vabc1234'));
    }
    const html = readFileSync(join(d, 'public', 'index.html'), 'utf8');
    writeFileSync(join(d, 'public', 'index.html'), html.replace(/<meta name="build" content="[^"]+">/, '<meta name="build" content="vdeadbeef">'));
  });
  const r = run(dir);
  check(r.status === 1, 'carriers that disagree are refused', 'exit ' + r.status);
  check(/disagree/.test(r.stdout + r.stderr), 'the refusal says they disagree', (r.stdout + r.stderr).trim().split('\n').pop());
  rmSync(root, { recursive: true, force: true });
}

// 4. nothing to measure is not a pass
{
  const { root, dir } = tree((d) => rmSync(join(d, 'public', 'version.json')));
  const r = run(dir);
  check(r.status === 3, 'a tree with no version.json is unmeasurable, not fine', 'exit ' + r.status);
  rmSync(root, { recursive: true, force: true });
}

// 5. a build that dies does not leave the placeholder behind.
// The real failure path: a tree that is not its commit. build.mjs writes the placeholders, then
// deriveStamp refuses the dirty tree - the exact state that was committed on 2026-12-11.
{
  const root = mkdtempSync('/tmp/stamp-gate-build-');
  const site = join(root, 'cortex', 'site-src');
  cpSync(SITE, site, { recursive: true, filter: (src) => !src.includes('/node_modules') && !src.includes('/.git') });
  mkdirSync(join(root, 'tools'), { recursive: true });
  cpSync(join(REPO, 'tools', 'release'), join(root, 'tools', 'release'), { recursive: true });
  execSync('ln -s ' + join(SITE, 'node_modules') + ' ' + join(site, 'node_modules'));
  const git = (a) => execSync('git -C ' + site + ' ' + a, { encoding: 'utf8' });
  git('init -q');
  git('-c user.name=t -c user.email=t@t add -A');
  git('-c user.name=t -c user.email=t@t commit -qm base');
  const vBefore = readFileSync(join(site, 'public', 'version.json'), 'utf8');
  // one committed file changed: the tree is no longer its commit
  writeFileSync(join(site, 'src', 'apps', 'files.js'), readFileSync(join(site, 'src', 'apps', 'files.js'), 'utf8') + '\n// dirty\n');
  const r = spawnSync('node', ['build.mjs'], { cwd: site, encoding: 'utf8' });
  const vAfter = readFileSync(join(site, 'public', 'version.json'), 'utf8');
  check(r.status !== 0, 'a build in a tree that is not its commit fails', 'exit ' + r.status);
  check(!/vplaceholder/.test(vAfter), 'the failed build did not leave a placeholder in version.json', vAfter.slice(0, 80));
  check(vAfter === vBefore, 'the failed build left the carriers as it found them');
  rmSync(root, { recursive: true, force: true });
}

// 6. the portable gate itself: an id that its own bytes do not derive is refused, and a derive
// command that prints nothing is unmeasurable rather than fine. Run without a guard, so the only
// thing being measured is the id against the tree.
{
  const root = mkdtempSync('/tmp/stamp-gate-generic-');
  const dir = join(root, 'public');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'version.json'), JSON.stringify({ build: 'vdeadbeef' }, null, 2));
  const GENERIC = join(REPO, 'tools', 'release', 'assert-stamp.sh');
  const mismatch = spawnSync('bash', [GENERIC, '--dir', root, '--id-file', 'public/version.json', '--derive', 'echo vabc1234'], { encoding: 'utf8' });
  check(mismatch.status === 1, 'an id its bytes do not derive is refused', 'exit ' + mismatch.status);
  check(/derive vabc1234/.test(mismatch.stdout + mismatch.stderr), 'the refusal names both ids', (mismatch.stdout + mismatch.stderr).trim().split('\n').pop());
  const silent = spawnSync('bash', [GENERIC, '--dir', root, '--id-file', 'public/version.json', '--derive', 'true'], { encoding: 'utf8' });
  check(silent.status === 3, 'a derive command that prints nothing is unmeasurable', 'exit ' + silent.status);
  const match = spawnSync('bash', [GENERIC, '--dir', root, '--id-file', 'public/version.json', '--derive', 'echo vdeadbeef'], { encoding: 'utf8' });
  check(match.status === 0, 'a tree whose id derives from its bytes passes', 'exit ' + match.status);
  rmSync(root, { recursive: true, force: true });
}

console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
process.exit(fails.length ? 1 : 0);
