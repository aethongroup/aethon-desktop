// The credential preflight's own cases, including every way it must refuse.
// Run: node tools/ci/credential-preflight.test.mjs
//
// WHY. A preflight nobody has watched fail is the thing it exists to stop shipping. On 2026-12-25 a lane
// read a revoked token out of a stale snapshot and found out at its first API call; the same day, a second
// lane read "permissions.push true" on a PUBLIC repository as proof of write access and it was not - that
// block reports the ACCOUNT's role, and the account is an org admin. So the cases below include the one that
// matters most: a repository that answers 200 with push:true while the credential cannot write it, which must
// not read as a pass.
//
// The API is served from this process, and git is a shim on PATH, so every case is about the tool and not
// about the network or GitHub.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL = join(dirname(fileURLToPath(import.meta.url)), 'credential-preflight.mjs');
const REPO = 'aethongroup/orion-web';
const HIDDEN = 'aethongroup/someone-elses-private';
const GOOD = 'github_pat_test_value_one_9f2c';
const OTHER = 'github_pat_test_value_two_4b71';

let fails = 0;
function ok(cond, what) {
  if (cond) { console.log('PASS: ' + what); return; }
  fails += 1;
  console.log('FAIL: ' + what);
}

// One server, reconfigured per case.
let world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, private: true, hiddenStatus: 404 };
const server = createServer((req, res) => {
  const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.url === '/user') {
    if (world.userStatus !== 200) return send(world.userStatus, { message: 'Bad credentials' });
    return send(200, { login: world.login });
  }
  if (req.url === `/repos/${HIDDEN}`) {
    return send(world.hiddenStatus, world.hiddenStatus === 404 ? { message: 'Not Found' } : { full_name: HIDDEN, private: true, permissions: { push: false, pull: true } });
  }
  if (req.url === `/repos/${REPO}`) {
    if (world.repoStatus !== 200) return send(world.repoStatus, { message: 'Not Found' });
    return send(200, { full_name: REPO, private: world.private, permissions: { admin: world.private, maintain: world.private, push: world.push, pull: true } });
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

// git, as a shim: every call succeeds except a push, whose verdict the case sets. This keeps the write probe
// real (the tool shells out to git and reads its exit code and message) without touching a network.
const shim = mkdtempSync(join(tmpdir(), 'cred-shim-'));
writeFileSync(join(shim, 'git'), [
  '#!/bin/sh',
  'case "$*" in',
  '  *push*) if [ -n "${PROBE_MSG:-}" ]; then printf "%s\\n" "$PROBE_MSG" >&2; fi; exit "${PROBE_EXIT:-0}" ;;',
  'esac',
  'exit 0',
  '',
].join('\n'));
chmodSync(join(shim, 'git'), 0o700);

// ASYNC ON PURPOSE. The API this test talks to lives in THIS process, so a synchronous child would block the
// event loop that has to answer it and the two would wait on each other forever - which is what the first
// version of this file did: the suite hung for 90s with no output rather than failing. A run that hangs is
// killed and counted as a failure, never left to block the suite.
function run(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [TOOL, ...args], {
      env: { PATH: `${shim}:${process.env.PATH}`, PROBE_EXIT: '0', PROBE_MSG: '', ...env },
    });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { child.kill('SIGKILL'); }, 15000);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code: signal ? 124 : code, out });
    });
  });
}

const baseArgs = (p) => ['--repo', REPO, '--token-file', p, '--api-base', base, '--probe-write'];

// 1. Revoked. The shape this lane met: a file that exists and holds a dead value.
world = { userStatus: 401, login: '', repoStatus: 200, push: true, private: true, hiddenStatus: 404 };
{
  const p = tokenFile('revoked', GOOD);
  const r = await run(baseArgs(p));
  ok(r.code === 3, 'a revoked credential exits 3, not 0 and not 1');
  ok(/COULD-NOT-RUN/.test(r.out), 'a revoked credential says COULD-NOT-RUN rather than FAIL');
  ok(/401/.test(r.out), 'the refusal names the status it got (401)');
  ok(r.out.includes(p), 'the refusal names the source the value came from');
}

// 2. Valid, but somebody else. A 200 that would have published as the wrong account.
world = { userStatus: 200, login: 'someone-else', repoStatus: 200, push: true, private: true, hiddenStatus: 404 };
{
  const p = tokenFile('other-account', GOOD);
  const r = await run(baseArgs(p));
  ok(r.code === 3, 'a credential for another account exits 3');
  ok(/someone-else/.test(r.out) && /aethongroup/.test(r.out), 'the refusal names the account it found and the one it expected');
  ok(/wrong account/.test(r.out), 'the refusal says why that matters');
}

// 3. A PRIVATE repository that reports push false. A real negative, and the only one that block can give.
world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: false, private: true, hiddenStatus: 404 };
{
  const p = tokenFile('private-no-push', GOOD);
  const r = await run(baseArgs(p));
  ok(r.code === 3, 'a private repository reporting push false exits 3');
  ok(/PRIVATE repository/.test(r.out) && /permissions\.push false/.test(r.out), 'the refusal says it was the private repository and names push false');
}

// 4. THE CASE THIS EXISTS FOR. A PUBLIC repository answers 200 with push:true to a token that cannot write it,
//    because that block reports the account's role. Only the write probe can tell the difference, and when the
//    probe is refused the tool must refuse - a visible repository is not a writable one.
world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, private: false, hiddenStatus: 404 };
{
  const p = tokenFile('public-cannot-write', GOOD);
  const r = await run(baseArgs(p), { PROBE_EXIT: '128', PROBE_MSG: 'remote: Permission to aethongroup/orion-web.git denied to aethongroup.\nfatal: unable to access the repository: 403' });
  ok(r.code === 3, 'a public repository with push:true and a refused write probe exits 3');
  ok(/REFUSED/.test(r.out), 'the refusal says the write probe was refused');
  ok(/not a writable one/.test(r.out), 'the refusal says a visible repository is not a writable one');
  ok(!/credential-preflight: ok/.test(r.out), 'that case never prints the success line');
}

// 5. The same public repository WITH the probe accepted: exit 0, and the visibility line does not claim the
//    role is the token's write access.
world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, private: false, hiddenStatus: 404 };
{
  const p = tokenFile('public-can-write', GOOD);
  const r = await run(baseArgs(p));
  ok(r.code === 0, 'a credential whose dry-run push is accepted exits 0');
  ok(/visible - aethongroup sees aethongroup\/orion-web as public, account role reports push=true/.test(r.out),
     'the visibility line says public and attributes push to the account role');
  ok(/not this token's/.test(r.out), 'the visibility line says the role is not the token\'s write access');
  ok(/writable - git push --dry-run to aethongroup\/orion-web was accepted/.test(r.out), 'the write line is the probe, and it says what it did');
  ok(/ok - aethongroup is the expected identity/.test(r.out), 'the success line names the identity it proved');
  ok(!r.out.includes(GOOD), 'the credential value is not printed, even on success');
}

// 6. No --probe-write: write access was not measured, and the tool refuses rather than implying it.
{
  const p = tokenFile('no-probe', GOOD);
  const r = await run(['--repo', REPO, '--token-file', p, '--api-base', base]);
  ok(r.code === 3, 'without --probe-write the tool exits 3');
  ok(/write access was NOT measured/.test(r.out), 'without --probe-write it says write access was not measured');
  ok(/Pass --probe-write/.test(r.out), 'the refusal names the flag that would answer it');
}

// 7. The fingerprint is derived from the value: stable for one credential, different for another, and never
//    the value itself. This is what lets a reader compare today's run with yesterday's and see a snapshot.
world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, private: true, hiddenStatus: 404 };
{
  const p1 = tokenFile('fp-a', GOOD);
  const p2 = tokenFile('fp-b', OTHER);
  const a = await run(baseArgs(p1));
  const b = await run(baseArgs(p1));
  const c = await run(baseArgs(p2));
  const fp = (s) => (s.match(/fingerprint ([0-9a-f]{12})/) || [])[1] || '';
  ok(fp(a.out) !== '' && fp(a.out) === fp(b.out), 'the same credential prints the same fingerprint twice');
  ok(fp(a.out) !== fp(c.out), 'two different credentials print different fingerprints');
  ok(!a.out.includes(GOOD) && !c.out.includes(OTHER), 'neither fingerprint is the credential value');
}

// 8. The scope proof, both directions.
{
  const p = tokenFile('scoped', GOOD);
  world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, private: true, hiddenStatus: 404 };
  const held = await run([...baseArgs(p), '--expect-404', HIDDEN]);
  ok(held.code === 0 && new RegExp(`scoped - ${HIDDEN} answers 404`).test(held.out),
     'a repository that answers 404 to the credential is reported as the scope proof it is');
  world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, private: true, hiddenStatus: 200 };
  const wide = await run([...baseArgs(p), '--expect-404', HIDDEN]);
  ok(wide.code === 3 && new RegExp(`can see ${HIDDEN}`).test(wide.out),
     'a credential that can see a repository it should not exits 3 and names the repository');
  world = { userStatus: 200, login: 'aethongroup', repoStatus: 200, push: true, private: true, hiddenStatus: 500 };
  const odd = await run([...baseArgs(p), '--expect-404', HIDDEN]);
  ok(odd.code === 3 && /only a 404 proves it/.test(odd.out),
     'any other answer to the scope question is a could-not-run, not a pass');
}

// 9. A credential that is not there at all, and a call that names no repository.
{
  const r = await run(['--repo', REPO, '--token-file', join(dir, 'absent'), '--api-base', base, '--probe-write']);
  ok(r.code === 3, 'a missing credential file exits 3');
  ok(/COULD-NOT-RUN/.test(r.out) && /nothing was measured/.test(r.out), 'a missing credential says nothing was measured');
}
{
  const p = tokenFile('no-repo', GOOD);
  const r = await run(['--token-file', p, '--api-base', base, '--probe-write']);
  ok(r.code === 3 && /no --repo/.test(r.out), 'a call with no --repo refuses with COULD-NOT-RUN');
}

server.close();
rmSync(dir, { recursive: true, force: true });
rmSync(shim, { recursive: true, force: true });

if (fails) { console.log(`credential-preflight: FAILED - ${fails} case(s) did not hold`); process.exit(1); }
console.log('credential-preflight: ok (every refusal named, the public-repo trap closed by the write probe, and the credential never printed)');
