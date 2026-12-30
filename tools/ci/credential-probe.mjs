#!/usr/bin/env node
// Prove precisely the named capability. Never print response bodies, credential material, or hashes.
import { appendFileSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
const MODE_ARGV = process.argv.slice(2);
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
{
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const api = 'https://api.github.com';
const spend = 'https://datum-tr.aethongroup.workers.dev/spend';
const inbox = 'https://datumhq.pages.dev/api/inbox?since=9007199254740991';
const pages = 'https://api.cloudflare.com/client/v4/accounts/958e5017e0e74e6858938ea978382ae9/pages/projects/prism';
const gh = (token) => ({ Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' });

/* A probe measures the door, so it says so: the label is the one the door admits for infrastructure, not a
   product name it would then bill a product for. */
const DOOR_LABEL = { 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop/door-measurement' };

async function ask(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { ...DOOR_LABEL, ...(init.headers || {}) }, redirect: 'error', signal: AbortSignal.timeout(12000) });
  return { status: res.status, data: init.method === 'HEAD' ? null : await res.json().catch(() => null) };
}
function expect(res, code, label, shape = () => true) {
  if (res.status !== code) {
    const e = new Error(`${label}: HTTP ${res.status}, expected ${code}`);
    e.status = res.status;
    throw e;
  }
  if (!shape(res.data)) throw new Error(`${label}: expected response shape not present`);
}
function spendReq(token) {
  // The deployed auth check precedes product validation; an empty object never books a spend row.
  return { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { 'x-spend-token': token } : {}) }, body: '{}' };
}

const probes = {
  RELEASE_TOKEN: async (req, t) => {
    const repo = 'aethongroup/bench-alhayat';
    expect(await req(`${api}/repos/${repo}`, { headers: gh(t) }), 200, 'private repo metadata', (d) => d?.private === true && d.full_name === repo);
    expect(await req(`${api}/repos/${repo}/contents`, { headers: gh(t) }), 200, 'private repo contents', (d) => Array.isArray(d) && d.length > 0);
    return 'read the private bench-alhayat tree; dispatch and write not tested';
  },
  CF_API_TOKEN: async (req, t) => {
    expect(await req(pages, { headers: gh(t) }), 200, 'PRISM Pages project', (d) => d?.success === true && d.result?.name === 'prism');
    return 'read the PRISM Pages project; deploy access not tested';
  },
  GH_DL_TOKEN: async (req, t) => {
    // A public releases GET alone could pass without exercising a credential at all.
    expect(await req(`${api}/user`, { headers: gh(t) }), 200, 'GitHub authentication', (d) => typeof d?.login === 'string' && !!d.login);
    for (const repo of ['aethon-desktop', 'redline-downloads']) {
      expect(await req(`${api}/repos/aethongroup/${repo}/releases?per_page=1`, { headers: gh(t) }), 200, `${repo} releases`, (d) => Array.isArray(d) && !!d[0]?.tag_name);
    }
    return 'authenticated and read both release repositories; deployed Worker copies not tested';
  },
  SPEND_TOKEN: async (req, t) => {
    expect(await req(spend, spendReq()), 401, 'spend without token', (d) => d?.error === 'unauthorized');
    expect(await req(spend, spendReq(t)), 400, 'spend with token and no product', (d) => d?.error === 'product_required');
    return 'worker accepted the token before rejecting the missing product; no spend row, inference or write';
  },
  PRIVATE_EVIDENCE_TOKEN: async (req, t) => {
    const repo = 'aethongroup/bench';
    expect(await req(`${api}/repos/${repo}`, { headers: gh(t) }), 200, 'private evidence repo metadata', (d) => d?.private === true && d.full_name === repo && d.permissions?.push === true);
    expect(await req(`${api}/repos/${repo}/contents`, { headers: gh(t) }), 200, 'private evidence repo contents', (d) => Array.isArray(d) && d.length > 0);
    return 'read private bench and GitHub reported push permission; evidence upload not attempted';
  },
  /* THE CREDENTIAL TWO REDLINE LANES CHECKED OUT overdrive WITH, probed against overdrive rather than
     against a repository it can still read. The registry's own row says it was refused there on
     2026-12-19 and recommends retiring it, and it was listed with no probe at all, so the whole probe job
     died with "no probe implemented for FORGE_ORG_READ_TOKEN" - one credential's missing probe stopping
     the measurement of every other one. This answers what the registry asks: can it read the tree the
     REDLINE lanes exist to build. */
  FORGE_ORG_READ_TOKEN: async (req, t) => {
    const repo = 'aethongroup/overdrive';
    expect(await req(`${api}/repos/${repo}/contents`, { headers: gh(t) }), 200, 'overdrive contents', (d) => Array.isArray(d) && d.length > 0);
    return 'read the overdrive tree, the repository the REDLINE lanes exist to build; write not tested';
  },
  INBOX_TOKEN: async (req, t) => {
    expect(await req(inbox, { method: 'HEAD' }), 401, 'inbox without token');
    expect(await req(inbox, { method: 'HEAD', headers: gh(t) }), 200, 'inbox with token');
    return 'the inbox accepted the token on a bodyless HEAD past current row IDs; no submission or deletion';
  },
};

async function measure(c, token, req = ask) {
  if (!token) return c.unprobeable_here
    ? { proven: false, status: 'unprobeable-here', result: c.unprobeable_here }
    : { proven: false, status: 'not-measured', result: 'COULD-NOT-RUN: named secret not available in this job' };
  try {
    return { proven: true, status: 'proved', result: await probes[c.name](req, token) };
  } catch (e) {
    // Only our own expect messages are safe and useful to record; never interpolate network errors.
    const msg = /: (HTTP \d+, expected \d+|expected response shape not present)$/.test(e.message) ? e.message : 'request did not return a usable response';
    /* A REFUSAL MUST BE NAMED, AND 401 IS NOT 403. Measured 2026-12-22: GH_DL_TOKEN and FORGE_ORG_READ_TOKEN
       answer 401 (the token is not accepted at all) while the PAT that could not comment on an issue answers 403
       (the token is valid and not allowed to do this). Those have different repairs - issue or place a credential
       versus widen one - and this line used to report both of them as one state, with 403 landing in
       'not-measured', which says "we could not tell" about a refusal the server had already named. */
    const status = e.status === 401 ? 'rejected' : e.status === 403 ? 'forbidden' : 'not-measured';
    return { proven: false, status, result: `COULD-NOT-PROVE: ${msg}` };
  }
}

async function selfTest() {
  function scripted(steps, check = () => {}) {
    return async (url, init) => { check(url, init); assert.ok(steps.length); return steps.shift(); };
  }
  const c = (name) => ({ name });
  const unauthorized = { status: 401, data: { error: 'unauthorized' } };
  const refused = { status: 400, data: { error: 'product_required' } };
  assert.equal((await measure(c('SPEND_TOKEN'), '', () => { throw new Error('unexpected call'); })).proven, false);
  assert.equal((await measure(c('SPEND_TOKEN'), 'fixture', scripted([unauthorized, refused], (_, init) => assert.deepEqual(JSON.parse(init.body), {})))).proven, true);
  assert.equal((await measure(c('SPEND_TOKEN'), 'fixture', scripted([refused, refused]))).proven, false);
  assert.equal((await measure(c('SPEND_TOKEN'), 'fixture', scripted([unauthorized, unauthorized]))).proven, false);
  assert.equal((await measure(c('SPEND_TOKEN'), 'fixture', scripted([unauthorized, { status: 400, data: { error: 'bad_json' } }]))).proven, false);
  assert.equal((await measure(c('PRIVATE_EVIDENCE_TOKEN'), '', scripted([]))).proven, false);
  assert.equal((await measure(c('PRIVATE_EVIDENCE_TOKEN'), 'fixture', scripted([{ status: 200, data: { private: true, full_name: 'aethongroup/bench', permissions: { push: false } } }]))).proven, false);
  const r = await measure(c('CF_API_TOKEN'), 'fixture', async () => { throw new Error('fixture secret'); });
  assert.equal(r.proven, false);
  assert.ok(!r.result.includes('fixture secret'));
  assert.equal((await measure(c('GH_DL_TOKEN'), 'fixture', scripted([unauthorized]))).status, 'rejected');
  /* A valid token that is not allowed to do this is its own state. Before this case existed, a 403 was recorded
     as 'not-measured' - the same bucket as a secret that was never given - so the two faults a reader most needs
     to tell apart were the two this probe merged. */
  assert.equal((await measure(c('GH_DL_TOKEN'), 'fixture', scripted([{ status: 403, data: {} }]))).status, 'forbidden');
  assert.equal((await measure(c('GH_DL_TOKEN'), 'fixture', scripted([{ status: 500, data: {} }]))).status, 'not-measured');
  /* A LISTED CREDENTIAL WITH NO PROBE KILLED THE WHOLE JOB, so the map and the registry are checked to
     agree here rather than at 05:16 on a runner: every credential the registry selects must have one. */
  const { credentials } = JSON.parse(readFileSync(new URL('./credential-probes.json', import.meta.url), 'utf8'));
  const unprobed = credentials.filter((c) => c.interval_days && c.kind !== 'build' && !probes[c.name]).map((c) => c.name);
  assert.deepEqual(unprobed, [], `listed with no probe: ${unprobed.join(', ')}`);
  assert.equal((await measure(c('FORGE_ORG_READ_TOKEN'), 'fixture', scripted([{ status: 404, data: {} }]))).proven, false, 'a token that cannot read overdrive was recorded as proved');
  assert.equal((await measure({ ...c('INBOX_TOKEN'), unprobeable_here: 'separate monitor' }, '', scripted([]))).status, 'unprobeable-here');
  console.log('PASS: controls, scope, exact response shape, missing secret, and safe diagnostics');
}

if ((IS_PROGRAM && SELFTEST_FLAG)) {
  await selfTest();
} else {
  const out = process.argv[2];
  if (!out) throw new Error('usage: node tools/ci/credential-probe.mjs <output-jsonl>');
  const { credentials } = JSON.parse(readFileSync(new URL('./credential-probes.json', import.meta.url), 'utf8'));
  const selected = credentials.filter((c) => c.interval_days && c.kind !== 'build');
  for (const c of selected) if (!probes[c.name]) throw new Error(`no probe implemented for ${c.name}`);
  const run = /^\d+$/.test(process.env.GITHUB_RUN_ID || '') ? process.env.GITHUB_RUN_ID : null;
  for (const c of selected) {
    const measured = await measure(c, process.env[c.name]);
    appendFileSync(out, JSON.stringify({ credential: c.name, probe: c.probe, ...measured, at: new Date().toISOString(), run }) + '\n');
    console.log(`${c.name}: ${measured.result}`);
  }
}
