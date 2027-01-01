/* WHICH COMMIT, AND WHICH CLOCK, A BUILD THAT DID NOT CHANGE THE BYTES KEEPS.
 *
 * The site build writes two facts about its own provenance into version.json: the commit the web bytes
 * came from, and the date of that commit. Both are read by other things - every desk leg hands the commit
 * to desk-identity --commit, and the publish gate refuses a release whose legs disagree about it - so both
 * have to be facts about the bytes rather than about the checkout that happened to build them.
 *
 * The id is a hash of the built tree, so an id that did not move means the bytes did not move, and the
 * commit that produced them is the one the previous build recorded. That is the carry.
 *
 * THE CLOCK HAS A TRAP THE COMMIT DOES NOT. The date is derived from the commit (`git log -1 %cI`), and a
 * shallow clone cannot see a commit four hundred back. On 2027-01-01 that is exactly what happened: the
 * carry kept 689f0f536c correctly, the deploy rebuilt in a shallow checkout, the date lookup failed, and
 * the published stamp said builtAt 1970-01-01T00:00:00.000Z. A missing measurement written as the epoch is
 * the same defect as a count that prints zero when it could not read - it looks like an answer.
 *
 * So: the date is derived when the commit is here, remembered when it is not, and REFUSED when neither.
 * A build that cannot say when its bytes were built does not get to say 1970.
 *
 * Usage as a module: carriedStamp({ prev, id, headCommit, commitDate })
 * Usage as a test:   node carried-stamp.mjs --self-test
 */
import { execFileSync } from 'node:child_process';

const isCommit = (v) => /^[0-9a-f]{40}$/.test(String(v || ''));
const isStamp = (v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(String(v || ''));

export function carriedStamp({ prev, id, headCommit, commitDate }) {
  const same = Boolean(prev) && prev.build === id;
  if (!same) {
    const at = commitDate(headCommit);
    return { carried: false, sourceCommit: headCommit, builtAt: at, why: `a new id (${id}), so the tree that built it is this checkout` };
  }
  const sourceCommit = isCommit(prev.source_commit) ? prev.source_commit : headCommit;
  const derived = commitDate(sourceCommit);
  if (isStamp(derived)) {
    return { carried: true, sourceCommit, builtAt: derived, why: `the id did not move (${id}), and the commit these bytes came from is in this checkout` };
  }
  if (isStamp(prev.built_at)) {
    return { carried: true, sourceCommit, builtAt: prev.built_at, why: `the id did not move (${id}) and ${sourceCommit.slice(0, 8)} is not in this checkout, so the date is the one the previous build recorded` };
  }
  return { carried: true, sourceCommit, builtAt: '', why: `the id did not move (${id}), ${sourceCommit.slice(0, 8)} is not in this checkout, and no previous build recorded when its bytes were built` };
}

/* THE TWO CLOCKS ARE THE TWO CASES THAT JUST HAPPENED, measured against real git rather than a stub: a
 * checkout that holds the commit (the date is derived), and a shallow clone that does not (the date is the
 * one already recorded). The stub-free cases are the ones that matter, because the defect was a real
 * shallow clone and not a wrong branch in a mock. */
if (process.argv.includes('--self-test')) {
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  let pass = 0; const failures = [];
  const case_ = (name, got, want, wantWhy) => {
    const ok = got.builtAt === want && got.sourceCommit === wantWhy.sourceCommit;
    if (ok) { pass++; console.log(`PASS: ${name}`); } else { failures.push(name); console.log(`FAIL: ${name}\n  got  ${JSON.stringify(got)}\n  want builtAt=${want} sourceCommit=${wantWhy.sourceCommit}`); }
  };
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
  const realCommitDate = (cwd) => (sha) => { try { return new Date(git(cwd, 'log', '-1', '--format=%cI', sha)).toISOString(); } catch { return ''; } };

  // A repository with two commits, so there is an older commit a shallow clone will not hold.
  const repo = mkdtempSync(join(tmpdir(), 'carried-'));
  git(repo, 'init', '-q');
  git(repo, 'config', 'user.email', 'ci@aethongroup.com'); git(repo, 'config', 'user.name', 'ci');
  writeFileSync(join(repo, 'a.txt'), 'one\n'); git(repo, 'add', 'a.txt');
  git(repo, 'commit', '-q', '-m', 'one');
  const old = git(repo, 'rev-parse', 'HEAD');
  writeFileSync(join(repo, 'a.txt'), 'two\n'); git(repo, 'add', 'a.txt');
  git(repo, 'commit', '-q', '-m', 'two');
  const head = git(repo, 'rev-parse', 'HEAD');
  const oldDate = new Date(git(repo, 'log', '-1', '--format=%cI', old)).toISOString();

  // 1. a new id: the checkout is the tree, and the clock is the head commit's.
  case_('a new id takes this checkout and this checkout\'s date',
    carriedStamp({ prev: { build: 'vold' }, id: 'vnew', headCommit: head, commitDate: realCommitDate(repo) }),
    new Date(git(repo, 'log', '-1', '--format=%cI', head)).toISOString(), { sourceCommit: head });

  // 2. the id did not move and the commit is here: the date is derived from it, not remembered.
  case_('the id did not move and the commit is here: the date is derived',
    carriedStamp({ prev: { build: 'vsame', source_commit: old, built_at: '1999-01-01T00:00:00.000Z' }, id: 'vsame', headCommit: head, commitDate: realCommitDate(repo) }),
    oldDate, { sourceCommit: old });

  // 3. THE CASE THAT HAPPENED: a shallow clone that does not hold the carried commit. The date must be the
  //    one the previous build recorded, not the epoch and not this checkout's own date.
  const shallow = mkdtempSync(join(tmpdir(), 'carried-shallow-'));
  git(tmpdir(), 'clone', '-q', '--depth', '1', 'file://' + repo, shallow);
  const shallowHasOld = (() => { try { git(shallow, 'cat-file', '-e', old + '^{commit}'); return true; } catch { return false; } })();
  if (shallowHasOld) { failures.push('the shallow clone unexpectedly holds the older commit, so the case cannot be measured'); console.log('FAIL: the shallow clone holds the older commit'); }
  case_('the id did not move and the commit is NOT here: the date is the one already recorded',
    carriedStamp({ prev: { build: 'vsame', source_commit: old, built_at: oldDate }, id: 'vsame', headCommit: git(shallow, 'rev-parse', 'HEAD'), commitDate: realCommitDate(shallow) }),
    oldDate, { sourceCommit: old });

  // 4. and with nothing recorded either, it refuses rather than writing the epoch.
  case_('the id did not move, the commit is not here and no date was recorded: no date, not 1970',
    carriedStamp({ prev: { build: 'vsame', source_commit: old }, id: 'vsame', headCommit: git(shallow, 'rev-parse', 'HEAD'), commitDate: realCommitDate(shallow) }),
    '', { sourceCommit: old });

  // 5. a previous record that names no commit falls back to this checkout rather than carrying nonsense.
  case_('a previous record that names no commit takes this checkout',
    carriedStamp({ prev: { build: 'vsame', source_commit: 'not-a-sha', built_at: oldDate }, id: 'vsame', headCommit: head, commitDate: realCommitDate(repo) }),
    new Date(git(repo, 'log', '-1', '--format=%cI', head)).toISOString(), { sourceCommit: head });

  rmSync(repo, { recursive: true, force: true }); rmSync(shallow, { recursive: true, force: true });
  if (failures.length) { console.error(`carried-stamp self-test: ${failures.length} failed of ${pass + failures.length}`); process.exit(1); }
  console.log(`carried-stamp self-test: ${pass} passed`);
}
