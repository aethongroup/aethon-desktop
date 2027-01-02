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
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(SITE, '..', '..');
const GATE = join(REPO, 'tools', 'release', 'assert-cortex-stamp.sh');
const fails = [];
const check = (ok, what, detail) => { if (!ok) fails.push(what + (detail ? ' - ' + detail : '')); console.log((ok ? 'ok   ' : 'FAIL ') + what + (detail && !ok ? ' - ' + detail : '')); };
const run = (dir) => spawnSync('bash', [GATE, dir], { encoding: 'utf8' });
const runBuilt = (dir) => spawnSync('bash', [GATE, dir, '--built'], { encoding: 'utf8' });

// A copy that is shaped like the repo: the guard reaches ../../../tools/release/build-id.py.
const tree = (mutate) => {
  const root = mkdtempSync('/tmp/stamp-gate-');
  const dir = join(root, 'cortex', 'site-src');
  mkdirSync(join(dir, 'public'), { recursive: true });
  mkdirSync(join(dir, 'tools'), { recursive: true });
  mkdirSync(join(root, 'tools', 'release'), { recursive: true });
  for (const f of ['sw.js', 'index.html', 'manifest-files.json']) {
    copyFileSync(join(SITE, 'public', f), join(dir, 'public', f));
  }
  /* version.json is WRITTEN BY THE BUILD and is not in the repository - commit mode says so in one line. A fixture
     that copied it from the working tree only worked on a machine where somebody had built, which is why it went
     green here and "no version.json" in CI. It is written here, carrying the id the copied carriers carry. */
  const carried = (readFileSync(join(dir, 'public', 'index.html'), 'utf8').match(/<meta name="build" content="([^"]+)">/) || [])[1] || 'v0d7679fa9750';
  writeFileSync(join(dir, 'public', 'version.json'), JSON.stringify({ build: carried, version: JSON.parse(readFileSync(join(SITE, 'package.json'), 'utf8')).version }, null, 2) + '\n');
  copyFileSync(join(SITE, 'package.json'), join(dir, 'package.json'));
  copyFileSync(join(SITE, 'tools', 'guard-build-stamp.mjs'), join(dir, 'tools', 'guard-build-stamp.mjs'));
  cpSync(join(REPO, 'tools', 'release'), join(root, 'tools', 'release'), { recursive: true });
  /* A TREE, NOT A FOLDER. The gate asks git for the repository root and derives the id from the git-TRACKED files
     under the served subtree, so a fixture that is not a repository measures nothing and every case below comes
     back "CANNOT MEASURE" - which is how this suite spent its first seven months passing: it never ran, and when
     it did run in CI it called a gate that had grown a --committed-carrier and a derive command. A fixture that
     cannot reach the deciding branch proves nothing. */
  const git = (a) => execSync('git -C ' + root + ' ' + a, { encoding: 'utf8' });
  git('init -q');
  git('-c user.name=t -c user.email=t@t add -A');
  git('-c user.name=t -c user.email=t@t commit -qm fixture');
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
  const r = runBuilt(dir);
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
      writeFileSync(q, readFileSync(q, 'utf8').split('vplaceholder').join('vabc1234def0'));
    }
    const html = readFileSync(join(d, 'public', 'index.html'), 'utf8');
    /* Same width as the others. A shorter id makes build-id.py refuse the tree as half-restamped ("ids of
       different widths (8, 12)") before the guard is consulted, which is a true finding but not this case. */
    writeFileSync(join(d, 'public', 'index.html'), html.replace(/<meta name="build" content="[^"]+">/, '<meta name="build" content="vdeadbeefcafe">'));
  });
  const r = runBuilt(dir);
  check(r.status === 1, 'carriers that disagree are refused', 'exit ' + r.status);
  check(/disagree/.test(r.stdout + r.stderr), 'the refusal says they disagree', (r.stdout + r.stderr).trim().split('\n').pop());
  rmSync(root, { recursive: true, force: true });
}

// 4. nothing to measure is not a pass
{
  const { root, dir } = tree((d) => rmSync(join(d, 'public', 'version.json')));
  const r = runBuilt(dir);
  check(r.status === 3, 'a tree with no version.json is unmeasurable, not fine', 'exit ' + r.status);
  rmSync(root, { recursive: true, force: true });
}

// 4b. THE FOURTH CARRIER, COMPARED. A tree whose page, cache name and manifest agree with each other and whose
// version.json names a different build is the exact shape commit mode cannot see: three carriers agree, the
// repository does not hold the fourth, and a deploy that called commit mode shipped it. Measured 2027-01-02:
// tools/release/deploy-cortex.sh called commit mode in a deploy whose previous step had just run node build.mjs,
// so version.json was sitting there with a build id nothing compared.
{
  const { root, dir } = tree((d) => {
    const v = JSON.parse(readFileSync(join(d, 'public', 'version.json'), 'utf8'));
    /* Same width as a real id: a different width is refused earlier, by the id derivation, and would be testing
       a different refusal than the one this case is for. */
    v.build = 'v0badc0de1234';
    writeFileSync(join(d, 'public', 'version.json'), JSON.stringify(v, null, 2) + '\n');
  });
  /* THE PROPERTY IS "COMMIT MODE DOES NOT COMPARE version.json", and the way to prove it without depending on what
     the fixture's own id happens to derive to: run the SAME tree twice, once with version.json naming the id its
     carriers carry and once with a different id of the same width. Commit mode must give the same answer both
     times, because it never reads the file; the built check must not. */
  const agreed = tree();
  const committedAgreed = run(agreed.dir);
  const committed = run(dir);
  check(committedAgreed.status === committed.status,
    'commit mode answers the same whether version.json agrees or disagrees - which is why a deploy must not use it',
    'agreed exit ' + committedAgreed.status + ', disagreed exit ' + committed.status);
  rmSync(agreed.root, { recursive: true, force: true });
  const built = runBuilt(dir);
  check(built.status === 1, 'the built check refuses a version.json that names another build', 'exit ' + built.status);
  check(/disagree|version\.json/.test(built.stdout + built.stderr), 'and the refusal says what is wrong', (built.stdout + built.stderr).trim().split('\n').pop());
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
  const VJ = join(site, 'public', 'version.json');
  /* A clone has no version.json - it is written by the build. Absent before and absent after is the pass. */
  const vBefore = existsSync(VJ) ? readFileSync(VJ, 'utf8') : '';
  // one committed file changed: the tree is no longer its commit
  writeFileSync(join(site, 'src', 'apps', 'files.js'), readFileSync(join(site, 'src', 'apps', 'files.js'), 'utf8') + '\n// dirty\n');
  const r = spawnSync('node', ['build.mjs'], { cwd: site, encoding: 'utf8' });
  const vAfter = existsSync(VJ) ? readFileSync(VJ, 'utf8') : '';
  check(r.status !== 0, 'a build in a tree that is not its commit fails', 'exit ' + r.status);
  check(!/vplaceholder/.test(vAfter), 'the failed build did not leave a placeholder in version.json', vAfter.slice(0, 80) || '(absent)');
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
  const mismatch = spawnSync('bash', [GENERIC, '--dir', root, '--id-file', 'public/version.json', '--built', '--derive', 'echo vabc1234'], { encoding: 'utf8' });
  check(mismatch.status === 1, 'an id its bytes do not derive is refused', 'exit ' + mismatch.status);
  check(/derive vabc1234/.test(mismatch.stdout + mismatch.stderr), 'the refusal names both ids', (mismatch.stdout + mismatch.stderr).trim().split('\n').pop());
  const silent = spawnSync('bash', [GENERIC, '--dir', root, '--id-file', 'public/version.json', '--built', '--derive', 'true'], { encoding: 'utf8' });
  check(silent.status === 3, 'a derive command that prints nothing is unmeasurable', 'exit ' + silent.status);
  const match = spawnSync('bash', [GENERIC, '--dir', root, '--id-file', 'public/version.json', '--built', '--derive', 'echo vdeadbeef'], { encoding: 'utf8' });
  check(match.status === 0, 'a tree whose id derives from its bytes passes', 'exit ' + match.status);
  rmSync(root, { recursive: true, force: true });
}

// 6b. THE DEPLOY CALLS THE BUILT CHECK. The case above proves the gate can see the fourth carrier; this proves the
// deploy asks it to. Measured 2027-01-02: tools/release/deploy-cortex.sh called commit mode in a deploy whose
// previous step had just run node build.mjs, so version.json sat there with a build id nothing compared. A deploy
// that drops the flag again is a red here rather than a quiet gap there.
{
  const deploy = readFileSync(join(REPO, 'tools', 'release', 'deploy-cortex.sh'), 'utf8');
  /* Only the invocations, not the prose: this file discusses the gate in comments, and a case that counted a
     comment would fail on its own explanation. */
  const calls = deploy.split('\n').filter((l) => !/^\s*#/.test(l)).map((l) => (l.match(/assert-cortex-stamp\.sh"?\s+[^\n]*/) || [])[0]).filter(Boolean);
  check(calls.length > 0, 'the CORTEX deploy calls the stamp gate at all', calls.length + ' call(s)');
  check(calls.every((c) => /--built/.test(c)), 'and every call asks for the built check, so version.json is compared', calls.join(' | ').slice(0, 200));
}

// 7. THE CONTRACT ITSELF, BY NAME. The suite above calls the gate the way the gate works TODAY; this case is what
// fails first if the gate moves again. It reads the flags the gate's own argument parser accepts and compares them
// with the list declared here, so an argument added to the gate is a failing case in this suite rather than the
// whole suite quietly calling an old shape - which is exactly how it spent seven months green while the gate grew
// --committed-carrier and a derive command.
{
  const ACCEPTED = ['--dir', '--id-file', '--field', '--placeholder', '--guard', '--derive', '--built', '--committed-carrier'];
  const parser = readFileSync(join(REPO, 'tools', 'release', 'assert-stamp.sh'), 'utf8');
  const declared = [...new Set([...parser.matchAll(/^\s+(--[a-z-]+)\)/gm)].map((m) => m[1]))].sort();
  check(JSON.stringify(declared) === JSON.stringify([...ACCEPTED].sort()),
    'the gate accepts exactly the flags this suite knows',
    'gate: ' + declared.join(' ') + ' / suite: ' + [...ACCEPTED].sort().join(' '));
  const wrapper = readFileSync(GATE, 'utf8');
  const passed = [...new Set([...wrapper.matchAll(/^\s+(--[a-z-]+)\s/gm)].map((m) => m[1]))].sort();
  const unknown = passed.filter((f) => !ACCEPTED.includes(f));
  check(unknown.length === 0, 'the CORTEX wrapper only passes flags the gate accepts', unknown.join(' '));
  const carriers = [...wrapper.matchAll(/--committed-carrier\s+(\S+)/g)].map((m) => m[1]);
  const gone = carriers.filter((c) => !existsSync(join(SITE, c)));
  check(carriers.length > 0 && gone.length === 0,
    'every carrier the wrapper names is in the tree it checks',
    carriers.length === 0 ? 'the wrapper names none' : gone.join(' '));
}

console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
process.exit(fails.length ? 1 : 0);
