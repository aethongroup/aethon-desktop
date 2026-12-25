#!/usr/bin/env node
// Who is this credential, and can it publish to this repository?
//
// WHY. On 2026-12-25 this lane spent a morning reading a file that existed, was 93 bytes, started
// github_pat_, was mode 600, and held a token that had been revoked on purpose hours earlier. Every cheap
// check passes on a revoked token. The only thing that tells a live credential from a stale snapshot is
// asking the API who it is - and the lane found out at its first read rather than at its push only by luck.
// The same dead token found at the push, after a build, is the failure this exists to prevent.
//
// THREE ASSERTIONS, in this order, because each one is a different way to be wrong:
//   1. GET /user answers 200 AND the login is the account we expect. A live token belonging to somebody
//      else also answers 200, and then a publish acts as the wrong identity - worse than a 401, because
//      nothing looks wrong.
//   2. GET /repos/<owner>/<name> answers, and the role it reports is printed. THAT ROLE IS THE ACCOUNT'S, NOT
//      THE TOKEN'S: on a public repository a fine-grained token with no write at all still gets 200 with
//      permissions.push true, because the account is an org admin. So this assertion establishes that the
//      repository is visible to this identity and that the identity is the right one - it does NOT establish
//      write access, and its success line may not claim it. Measured 2026-12-25, when a lane read that block
//      as proof of write access on three public repositories where the token could not write at all.
//      The answers that do mean something: 200 on a PRIVATE repository is granted; 404 anywhere is the clean
//      negative (GitHub answers 404, not 403, for a repository a token cannot see); 200 on a PUBLIC one is
//      inconclusive in both directions.
//   3. With --probe-write: a git push --dry-run of an empty commit to a scratch ref. This is the only check
//      that answers "can this credential write here" for every repository regardless of visibility, because
//      it asks the git endpoint the credential would actually use. Without it the tool says write access was
//      NOT measured and refuses - a lane that publishes may not treat a visible repository as a writable one.
//   4. Optionally, with --expect-404 owner/name: a repository that EXISTS and that this credential must not be
//      able to see answers 404. That is the cheapest proof that the credential is scoped to what you think it
//      is - GitHub answers 404, not 403, for a repository a token cannot see, so a 404 here is a scope fact
//      rather than a missing repository.
//   5. The credential's fingerprint and its source are printed, before the first network call and again on
//      success. That is the part that makes staleness visible instead of silent: a snapshot has a different
//      fingerprint from the live value, so a reader can compare two runs instead of reading a 401.
//
// NOT AN IDENTITY CHECK, and it must never become one: GET /rate_limit answers 200 for any valid token,
// including one with no repository access at all. It says the credential exists; it says nothing about who
// it is or what it can touch.
//
// This tool does NOT decide where the credential comes from. Resolving the live value at use time is the
// credential lane's work; this takes what it is given, says who it is, and refuses.
//
//   node tools/ci/credential-preflight.mjs --repo aethongroup/orion-web --token-file ~/.vault/github-pat-.../password
//   GH_TOKEN=... node tools/ci/credential-preflight.mjs --repo aethongroup/orion-web
//
// Exits 0 only when all three hold. Exits 3 - COULD-NOT-RUN, naming the source and what was measured - for
// every other outcome, including a missing file, an empty value and an unreachable API. A revoked
// credential is not a verdict about anybody's code, so it never reads as FAIL and is never retried as
// though it were transient.
import { readFileSync, writeFileSync, mkdtempSync, rmSync, chmodSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return dflt;
  const v = process.argv[i + 1];
  return v === undefined ? dflt : v;
}

const repo = arg('repo', '');
const expectLogin = arg('expect-login', 'aethongroup');
const apiBase = (arg('api-base', 'https://api.github.com')).replace(/\/+$/, '');
const tokenFile = arg('token-file', '');
const tokenEnv = arg('token-env', '');
const expect404 = arg('expect-404', '');
const probeWrite = process.argv.includes('--probe-write');
const gitUrl = arg('git-url', '');
const sourceFlag = arg('source', '');

function couldNotRun(msg) {
  console.log(`COULD-NOT-RUN: ${msg}`);
  process.exit(3);
}

if (!repo || !/^[^/\s]+\/[^/\s]+$/.test(repo)) {
  couldNotRun(`no --repo owner/name was given (got '${repo}'), so there is no repository to ask about`);
}

// WHERE THE VALUE CAME FROM, named before anything else, because the source is half the answer when the
// value turns out to be a snapshot.
let token = '';
let source = '';
if (tokenFile) {
  source = sourceFlag || tokenFile;
  try {
    token = readFileSync(tokenFile, 'utf8').trim();
  } catch (e) {
    couldNotRun(`no credential at ${source} (${e.code || e.message}), so nothing was measured`);
  }
  if (!token) couldNotRun(`${source} is empty, so nothing was measured`);
} else {
  const envName = tokenEnv || (process.env.GH_TOKEN ? 'GH_TOKEN' : (process.env.GITHUB_TOKEN ? 'GITHUB_TOKEN' : ''));
  if (!envName) couldNotRun('no --token-file and no GH_TOKEN or GITHUB_TOKEN in the environment, so nothing was measured');
  source = sourceFlag || ('$' + envName);
  token = (process.env[envName] || '').trim();
  if (!token) couldNotRun(`${source} is empty, so nothing was measured`);
}

// The fingerprint is a hash, never the value: it is enough to tell one credential from another and to see
// that today's is not yesterday's, and it cannot be used to authenticate.
const fingerprint = createHash('sha256').update(token).digest('hex').slice(0, 12);
console.log(`credential-preflight: source ${source}, fingerprint ${fingerprint}`);

async function api(path) {
  try {
    const r = await fetch(`${apiBase}${path}`, {
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'user-agent': 'instinct-credential-preflight',
      },
    });
    let body = null;
    try { body = await r.json(); } catch { body = null; }
    return { status: r.status, body };
  } catch (e) {
    couldNotRun(`${apiBase}${path} could not be reached (${e.message}), so ${source} was not measured`);
  }
}

// 1. Who is it?
const user = await api('/user');
if (user.status !== 200) {
  couldNotRun(`GET /user refused ${source} with HTTP ${user.status} (fingerprint ${fingerprint}), so who it is was not measured - a revoked or expired credential looks exactly like this, and so does a wrong one`);
}
const login = user.body && user.body.login ? user.body.login : '';
if (!login) {
  couldNotRun(`GET /user answered 200 for ${source} (fingerprint ${fingerprint}) but named no login, so who it is was not measured`);
}
if (login !== expectLogin) {
  couldNotRun(`${source} is ${login}, not ${expectLogin} (fingerprint ${fingerprint}), so a publish through it would act as the wrong account`);
}

// 2. Can it publish there?
const rep = await api(`/repos/${repo}`);
if (rep.status === 404) {
  couldNotRun(`GET /repos/${repo} answered 404 to ${source} (identity ${login}, fingerprint ${fingerprint}). GitHub answers 404, not 403, for a repository a credential cannot see, so either the name is wrong or this credential is not scoped to it - and whether it can publish there was not measured`);
}
if (rep.status !== 200) {
  couldNotRun(`GET /repos/${repo} refused ${source} with HTTP ${rep.status} (identity ${login}, fingerprint ${fingerprint}), so whether it can publish there was not measured`);
}
const push = rep.body && rep.body.permissions ? rep.body.permissions.push : undefined;
const priv = rep.body && typeof rep.body.private === 'boolean' ? rep.body.private : undefined;
// A FALSE push ON A PRIVATE REPOSITORY IS A REAL NEGATIVE: nothing about an account's admin role makes a
// private repository answer push true to a token that cannot write it. On a public one it says nothing.
if (push === false && priv === true) {
  couldNotRun(`${source} is ${login} and the PRIVATE repository ${repo} reports permissions.push false (fingerprint ${fingerprint}), so it cannot publish there`);
}
console.log(`credential-preflight: visible - ${login} sees ${repo} as ${priv === true ? 'private' : (priv === false ? 'public' : 'an unstated visibility')}, account role reports push=${push === undefined ? 'not reported' : String(push)}. That role is the account's, not this token's: write access is measured only by --probe-write.`);

// 3. Can it actually write? A git push --dry-run against the endpoint the credential would use. Nothing is
//    created: --dry-run negotiates and is refused or accepted, and no ref is updated.
if (!probeWrite) {
  couldNotRun(`${source} is ${login} and ${repo} is visible to it (fingerprint ${fingerprint}), but write access was NOT measured - a 200 with push=true on a public repository says nothing about this token. Pass --probe-write, which is the only check that answers it.`);
}
{
  const dir = mkdtempSync(join(tmpdir(), 'credential-preflight-'));
  const askpass = join(dir, 'askpass.sh');
  // The token goes into a 0600 file for git's askpass, never into a URL and never into argv: a credential in
  // a remote URL is how one of these leaked before, and `ps` reads argv.
  writeFileSync(join(dir, 'value'), token + '\n', { mode: 0o600 });
  writeFileSync(askpass, '#!/bin/sh\ncase "$1" in Username*) echo x-access-token ;; *) cat ' + JSON.stringify(join(dir, 'value')) + ' ;; esac\n');
  chmodSync(askpass, 0o700);
  const env = { ...process.env, GIT_ASKPASS: askpass, GIT_TERMINAL_PROMPT: '0', HOME: dir };
  const run = (args) => spawnSync('git', args, { cwd: dir, env, encoding: 'utf8' });
  const url = gitUrl || `https://github.com/${repo}.git`;
  try {
    run(['init', '-q']);
    run(['-c', 'user.email=ci@aethongroup.example', '-c', 'user.name=credential-preflight', 'commit', '-q', '--allow-empty', '-m', 'credential-preflight probe']);
    const push = run(['-c', 'credential.helper=', 'push', '--dry-run', url, 'HEAD:refs/heads/credential-preflight-probe']);
    const said = ((push.stdout || '') + (push.stderr || '')).trim().split('\n').filter(Boolean);
    const last = said.length ? said[said.length - 1] : `git exited ${push.status}`;
    if (push.status !== 0) {
      if (/denied|403|not authorized|write access|permission/i.test(said.join(' '))) {
        couldNotRun(`the write probe was REFUSED for ${source} on ${repo} (identity ${login}, fingerprint ${fingerprint}): ${last}. A visible repository is not a writable one.`);
      }
      couldNotRun(`the write probe could not run against ${repo} (git exited ${push.status}, fingerprint ${fingerprint}): ${last} - so write access was not measured`);
    }
    console.log(`credential-preflight: writable - git push --dry-run to ${repo} was accepted for ${login} (scratch ref, nothing created)`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// 4. Is it scoped to what we think? A repository that exists and must be invisible has to answer 404.
if (expect404) {
  const hidden = await api(`/repos/${expect404}`);
  if (hidden.status === 200) {
    couldNotRun(`${source} is ${login} and can see ${expect404}, which it was expected NOT to see (fingerprint ${fingerprint}), so its scope is wider than this lane believes`);
  }
  if (hidden.status !== 404) {
    couldNotRun(`GET /repos/${expect404} answered HTTP ${hidden.status} to ${source} (identity ${login}, fingerprint ${fingerprint}), so whether it is scoped away from that repository was not measured - only a 404 proves it`);
  }
  console.log(`credential-preflight: scoped - ${expect404} answers 404 to ${login}, as expected`);
}

console.log(`credential-preflight: ok - ${login} is the expected identity, ${repo} is visible to it, and a dry-run push was accepted (source ${source}, fingerprint ${fingerprint})`);
process.exit(0);
