// The credential preflight's own cases, including the three that must refuse.
// Run: node tools/ci/credential-preflight.test.mjs
//
// WHY. A preflight nobody has watched fail is the thing it exists to stop shipping. On 2026-12-25 a lane
// read a revoked token out of a stale snapshot and found out at its first API call. The three ways a
// credential is wrong are all here, each served by a local API so the case is about the tool and not about
// the network: revoked (401), valid but somebody else (200 with another login), and reads but cannot push
// (200 everywhere, permissions.push false). Plus the two things a preflight must never do: print the
// credential, and answer the same fingerprint for two different credentials.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL = join(dirname(fileURLToPath(import.meta.url)), 'credential-preflight.mjs');
const REPO = 'aethongroup/orion-web';
const GOOD = 'github_pat_test_value_one_9f2c';
const OTHER = 'github_pat_test_value_two_4b71';

let fails = 0;
function ok(cond, what) {
  if (cond) { console.log('PASS: ' + what); return; }
  fails += 1;
  console.log('FAIL: ' + what);
}

// One server, reconfigured per case: which status /user answers, which login it names, and whether the
// repository reports push.
let world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, hiddenStatus: 404 };
const server = createServer((req, res) => {
  const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.url === '/user') {
    if (world.userStatus !== 200) return send(world.userStatus, { message: 'Bad credentials' });
    return send(200, { login: world.login });
  }
  if (req.url === '/repos/aethongroup/someone-elses-private') {
    return send(world.hiddenStatus, world.hiddenStatus === 404 ? { message: 'Not Found' } : { full_name: 'x', permissions: { push: false, pull: true } });
  }
  if (req.url === `/repos/${REPO}`) {
    if (world.repoStatus !== 200) return send(world.repoStatus, { message: 'Not Found' });
    return send(200, { full_name: REPO, permissions: { admin: false, maintain: false, push: world.push, pull: true } });
  }
  return send(404, { message: 'no route' });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const dir = mkdtempSync(join(tmpdir(), 'cred-preflight-'));
function tokenFile(name, value) {
  const p = join(dir, name);
  writeFileSync(p, value + '\n');
  return p;
}

// ASYNC ON PURPOSE. The API this test talks to lives in THIS process, so a synchronous child would block
// the event loop that has to answer it and the two would wait on each other forever - which is exactly what
// the first version of this file did: the suite hung for 90s with no output rather than failing. A run that
// hangs is killed and counted as a failure, never left to block the suite.
function run(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [TOOL, ...args], { env: { PATH: process.env.PATH, ...env } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { child.kill('SIGKILL'); }, 10000);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code: signal ? 124 : code, out });
    });
  });
}

// 1. Revoked. The shape this lane met: a file that exists and holds a dead value.
world = { userStatus: 401, login: '', repoStatus: 200, push: true, hiddenStatus: 404 };
{
  const p = tokenFile('revoked', GOOD);
  const r = await run(['--repo', REPO, '--token-file', p, '--api-base', base]);
  ok(r.code === 3, 'a revoked credential exits 3, not 0 and not 1');
  ok(/COULD-NOT-RUN/.test(r.out), 'a revoked credential says COULD-NOT-RUN rather than FAIL');
  ok(/401/.test(r.out), 'the refusal names the status it got (401)');
  ok(r.out.includes(p), 'the refusal names the source the value came from');
}

// 2. Valid, but somebody else. A 200 that would have published as the wrong account.
world = { userStatus: 200, login: 'someone-else', repoStatus: 200, push: true, hiddenStatus: 404 };
{
  const p = tokenFile('other-account', GOOD);
  const r = await run(['--repo', REPO, '--token-file', p, '--api-base', base]);
  ok(r.code === 3, 'a credential for another account exits 3');
  ok(/someone-else/.test(r.out) && /aethongroup/.test(r.out), 'the refusal names the account it found and the one it expected');
  ok(/wrong account/.test(r.out), 'the refusal says why that matters');
}

// 3. Reads, but cannot push. The one a status-only check waves through.
world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: false, hiddenStatus: 404 };
{
  const p = tokenFile('read-only', GOOD);
  const r = await run(['--repo', REPO, '--token-file', p, '--api-base', base]);
  ok(r.code === 3, 'a credential that cannot push exits 3');
  ok(/permissions\.push is false/.test(r.out), 'the refusal names permissions.push and the value it read');
  ok(r.out.includes(REPO), 'the refusal names the repository it asked about');
}

// 4. Everything holds: exit 0, and the success line names the identity, the repository and the source.
world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, hiddenStatus: 404 };
{
  const p = tokenFile('good', GOOD);
  const r = await run(['--repo', REPO, '--token-file', p, '--api-base', base]);
  ok(r.code === 0, 'a credential that is who it should be and can push exits 0');
  ok(/ok - aethongroup can push to aethongroup\/orion-web/.test(r.out), 'the success line names the identity and the repository');
  ok(r.out.includes(p), 'the success line names the source');
  // 5. The credential itself never reaches the output, on any path.
  ok(!r.out.includes(GOOD), 'the credential value is not printed, even on success');
}

// 6. The fingerprint is derived from the value: stable for one credential, different for another, and never
//    the value itself. This is what lets a reader compare today's run with yesterday's and see a snapshot.
{
  const p1 = tokenFile('fp-a', GOOD);
  const p2 = tokenFile('fp-b', OTHER);
  const a = await run(['--repo', REPO, '--token-file', p1, '--api-base', base]);
  const b = await run(['--repo', REPO, '--token-file', p1, '--api-base', base]);
  const c = await run(['--repo', REPO, '--token-file', p2, '--api-base', base]);
  const fp = (s) => (s.match(/fingerprint ([0-9a-f]{12})/) || [])[1] || '';
  ok(fp(a.out) !== '' && fp(a.out) === fp(b.out), 'the same credential prints the same fingerprint twice');
  ok(fp(a.out) !== fp(c.out), 'two different credentials print different fingerprints');
  ok(!a.out.includes(GOOD) && !c.out.includes(OTHER), 'neither fingerprint is the credential value');
}

// 6b. The scope proof, both directions. A repository that exists and must be invisible has to answer 404;
//     if it answers 200 the credential can see something the lane believed it could not, and that is a refusal.
{
  const p = tokenFile('scoped', GOOD);
  world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, hiddenStatus: 404 };
  const held = await run(['--repo', REPO, '--token-file', p, '--api-base', base, '--expect-404', 'aethongroup/someone-elses-private']);
  ok(held.code === 0 && /scoped - aethongroup\/someone-elses-private answers 404/.test(held.out),
     'a repository that answers 404 to the credential is reported as the scope proof it is');
  world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, hiddenStatus: 200 };
  const wide = await run(['--repo', REPO, '--token-file', p, '--api-base', base, '--expect-404', 'aethongroup/someone-elses-private']);
  ok(wide.code === 3 && /can see aethongroup\/someone-elses-private/.test(wide.out),
     'a credential that can see a repository it should not exits 3 and names the repository');
  world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, hiddenStatus: 500 };
  const odd = await run(['--repo', REPO, '--token-file', p, '--api-base', base, '--expect-404', 'aethongroup/someone-elses-private']);
  ok(odd.code === 3 && /only a 404 proves it/.test(odd.out),
     'any other answer to the scope question is a could-not-run, not a pass');
}

// 7. A credential that is not there at all is a could-not-run, not a crash and not a pass.
{
  const r = await run(['--repo', REPO, '--token-file', join(dir, 'absent'), '--api-base', base]);
  ok(r.code === 3, 'a missing credential file exits 3');
  ok(/COULD-NOT-RUN/.test(r.out) && /nothing was measured/.test(r.out), 'a missing credential says nothing was measured');
}

// 8. No repository named: the tool refuses rather than guessing one.
{
  const p = tokenFile('no-repo', GOOD);
  const r = await run(['--token-file', p, '--api-base', base]);
  ok(r.code === 3 && /no --repo/.test(r.out), 'a call with no --repo refuses with COULD-NOT-RUN');
}

server.close();
rmSync(dir, { recursive: true, force: true });

if (fails) { console.log(`credential-preflight: FAILED - ${fails} case(s) did not hold`); process.exit(1); }
console.log('credential-preflight: ok (every refusal named, one pass, the scope proof both ways, and the credential never printed)');
