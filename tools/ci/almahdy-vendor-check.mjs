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
console.log('the copy is what the gate store deploys, so what it deploys is not what the source says today');
process.exit(1);
