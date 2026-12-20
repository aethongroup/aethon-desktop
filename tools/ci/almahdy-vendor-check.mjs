#!/usr/bin/env node
// Is the vendored Al-Mahdi store still the commit it says it is?
//
// almahdy-store-src/ is a copy of aethongroup/almahdy, taken because that repository is private and
// its Actions are billing-blocked, so no workflow here can check it out without a repository secret.
// A copy that nothing compares against its source is a stale artifact with a date on it, so this asks
// the source where its head is and says whether the copy is behind.
//
//   node tools/ci/almahdy-vendor-check.mjs
//
// Exits 0 when the copy is the head of the source, 1 when the source has moved ahead of it (naming the
// commits it moved by), and 3 when the question could not be answered at all - no credential, or a
// source this token cannot read. 3 is not a pass: it says the freshness was not measured, in words.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROV = join(ROOT, 'almahdy-store-src', 'PROVENANCE.json');

function fail3(msg) {
  console.log(`COULD-NOT-RUN: ${msg}`);
  process.exit(3);
}

let prov;
try {
  prov = JSON.parse(readFileSync(PROV, 'utf8'));
} catch (e) {
  fail3(`almahdy-store-src/PROVENANCE.json could not be read (${e.message}), so there is no claim to check`);
}
const repo = prov.source_repository;
const pinned = prov.source_commit;
if (!repo || !pinned) fail3('PROVENANCE.json names no source_repository or source_commit');

const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
if (!token) fail3('no GH_TOKEN or GITHUB_TOKEN, so the source repository cannot be asked where its head is');

async function api(path) {
  const r = await fetch(`https://api.github.com${path}`, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'instinct-almahdy-vendor-check',
    },
  });
  if (r.status === 404 || r.status === 403) return { unreadable: r.status };
  if (!r.ok) throw new Error(`${path} answered HTTP ${r.status}`);
  return { body: await r.json() };
}

const head = await api(`/repos/${repo}/commits/main`);
if (head.unreadable) {
  fail3(`the token cannot read ${repo} (HTTP ${head.unreadable}), so whether the copy is behind is not known`);
}
const headSha = head.body.sha;

if (headSha === pinned) {
  console.log(`PASS: almahdy-store-src is ${repo}@${pinned.slice(0, 12)}, which is the head of main`);
  process.exit(0);
}

// The copy is behind. Name what it is behind by, so the fix is a decision rather than a mystery.
const cmp = await api(`/repos/${repo}/compare/${pinned}...${headSha}`);
let lines = [];
if (cmp.body) {
  const commits = (cmp.body.commits || []).slice(-10);
  lines = commits.map((c) => `  ${c.sha.slice(0, 10)} ${(c.commit?.message || '').split('\n')[0]}`);
  if ((cmp.body.ahead_by ?? 0) > commits.length) {
    lines.unshift(`  ... and ${cmp.body.ahead_by - commits.length} more`);
  }
}
console.log(`FAIL: almahdy-store-src is ${repo}@${pinned.slice(0, 12)}, and the source is at ${headSha.slice(0, 12)}`);
if (lines.length) {
  console.log('the copy is behind by:');
  console.log(lines.join('\n'));
}
// WHAT THE STORE WAS ACTUALLY TOLD TO DO. This used to end at "the copy is what the gate store
// deploys", which reads as drift between the copy and the store. It is not: the gate store is a
// workflow_dispatch job - it wipes and reseeds a fixture, so nothing should move it on every push -
// and on 2026-12-20 it served 1.0.31 while this copy sat six commits back, because a hand deploy
// moved the store and no dispatch moved the copy. A check that compares a copy to a store nobody
// told to update measures the calendar, not the product. So it asks the store when it last moved
// and says which of the two situations this is.
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || '';
const CF = process.env.CF_API_TOKEN || process.env.CLOUDFLARE_API_TOKEN || '';
const STORE = process.env.ALMAHDY_GATE_STORE || 'almahdy-store-gate';
if (!ACCOUNT || !CF) {
  console.log(`store freshness: COULD-NOT-RUN - no CF_API_TOKEN or CLOUDFLARE_ACCOUNT_ID here, so whether ${STORE} was ever told to move is not known, and this line is not a finding about the copy`);
  process.exit(1);
}
async function cf(path) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}${path}`, {
    headers: { authorization: `Bearer ${CF}`, 'user-agent': 'instinct-almahdy-vendor-check' },
  });
  if (!r.ok) return { error: `HTTP ${r.status}` };
  return { body: await r.json() };
}
const deps = await cf(`/pages/projects/${STORE}/deployments?per_page=1`);
const newest = deps.body?.result?.[0];
if (!newest) {
  console.log(`store freshness: COULD-NOT-RUN - ${STORE}'s newest deployment could not be read (${deps.error || 'no deployments answered'}), so the store's own date is not known`);
  process.exit(1);
}
const storeAt = newest.created_on || 'an unrecorded time';
const storeSha = (newest.deployment_trigger?.metadata?.commit_hash || '').slice(0, 10) || 'no commit named';
const pin = await api(`/repos/${repo}/commits/${pinned}`);
const copyAt = pin.body?.commit?.committer?.date || null;
console.log(`store freshness: ${STORE}'s newest deployment is ${storeAt} (${storeSha}); the vendored copy was taken ${copyAt || 'at an unreadable date'}`);
if (!copyAt || new Date(storeAt) < new Date(copyAt)) {
  console.log(`the store has not been refreshed since ${storeAt}, so a copy ahead of it is a store nobody told to update - not drift in the copy, and not a fault in either`);
} else {
  console.log(`the store has been refreshed since the copy was taken, so the copy and the store really do disagree: what it deploys is not what the source says today`);
}
process.exit(1);
