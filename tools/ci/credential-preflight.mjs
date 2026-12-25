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
//   2. GET /repos/<owner>/<name> reports permissions.push true. A credential that can read is not a
//      credential that can publish, and the difference is what a lane discovers too late.
//   3. Optionally, with --expect-404 owner/name: a repository that EXISTS and that this credential must not be
//      able to see answers 404. That is the cheapest proof that the credential is scoped to what you think it
//      is - GitHub answers 404, not 403, for a repository a token cannot see, so a 404 here is a scope fact
//      rather than a missing repository.
//   4. The credential's fingerprint and its source are printed, before the first network call and again on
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
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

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
if (push !== true) {
  couldNotRun(`${source} is ${login} and can read ${repo}, but permissions.push is ${push === undefined ? 'not reported' : String(push)} (fingerprint ${fingerprint}), so it cannot publish there`);
}

// 3. Is it scoped to what we think? A repository that exists and must be invisible has to answer 404.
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

console.log(`credential-preflight: ok - ${login} can push to ${repo} (source ${source}, fingerprint ${fingerprint})`);
process.exit(0);
