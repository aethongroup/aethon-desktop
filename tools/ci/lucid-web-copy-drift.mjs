#!/usr/bin/env node
/*
 * LUCID's web tree exists twice, and only one of them ships. This is the machine that notices when the copy
 * starts drifting again.
 *
 * The finding (2026-12-24): aethon-desktop/lucid-web is what lucid-web-deploy.yml deploys, and aethongroup/lucid
 * carries a second lucid-web/ that nothing deploys - no workflows at all - last committed 2026-12-14, and behind
 * in substance rather than only in date: its _worker.js differs from the shipped one by 1,439 diff lines and has
 * neither the datum-tr relay nor the x-lucid-source fix. A fix made there is a fix to a copy, which is the
 * language-door defect in a new place. Written up in tools/release/LUCID-TWO-TREES.md.
 *
 * The ruling was one tree without deleting the other, so the copy stays and this check keeps it honest:
 *
 *   1. the copy carries the header that says it is not a source (in _worker.js and index.html);
 *   2. no file in the copy has changed since the baseline was recorded - an edit there is exactly the drift
 *      this exists to catch, and it fails naming the file;
 *   3. how far behind the source the copy is, printed as a number. That is information, not a failure: the copy
 *      is behind by design until someone vendors it or removes it, and a check that reds every day for a fact
 *      nobody disputes is a check people learn to ignore.
 *
 * Blob shas are content addresses, so the same sha means the same bytes even across two repositories - which is
 * why this compares those rather than downloading every file.
 *
 *   node tools/ci/lucid-web-copy-drift.mjs                 (needs GITHUB_TOKEN/GH_TOKEN)
 *   node tools/ci/lucid-web-copy-drift.mjs --self-test      (no network, planted cases)
 */
import fs from 'node:fs';
import path from 'node:path';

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

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '..', '..');
const BASELINE = path.join(ROOT, 'tools', 'ci', 'lucid-web-copy-baseline.json');
const COPY_REPO = 'aethongroup/lucid';
const SOURCE_REPO = 'aethongroup/aethon-desktop';
const DIR = 'lucid-web';
const HEADER_MARK = 'THIS IS NOT A SOURCE';
const MUST_CARRY = [`${DIR}/_worker.js`, `${DIR}/index.html`];

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

async function tree(repo) {
  const r = await fetch(`https://api.github.com/repos/${repo}/git/trees/main?recursive=1`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }
  });
  if (!r.ok) return { ok: false, status: r.status };
  const body = await r.json();
  const files = new Map();
  for (const e of body.tree || []) if (e.type === 'blob' && e.path.startsWith(DIR + '/')) files.set(e.path, e.sha);
  return { ok: true, files, truncated: !!body.truncated };
}

async function blob(repo, sha) {
  const r = await fetch(`https://api.github.com/repos/${repo}/git/blobs/${sha}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }
  });
  if (!r.ok) return null;
  const b = await r.json();
  return Buffer.from(b.content || '', b.encoding === 'base64' ? 'base64' : 'utf8').toString('utf8');
}

/* One verdict from two file maps and one baseline - pure, so the self-test can plant every case. */
export function judge(baseline, copyFiles, sourceFiles, headers) {
  const out = { fails: [], behind: 0, copyCount: copyFiles.size, sourceCount: sourceFiles.size };
  for (const f of MUST_CARRY) {
    if (!headers[f]) out.fails.push(`${f} could not be read, so whether it says it is not a source was not measured`);
    else if (!headers[f].includes(HEADER_MARK)) out.fails.push(`${f} does not carry the header that says this directory is not a source`);
  }
  for (const [f, sha] of copyFiles) {
    if (!(f in baseline.files)) out.fails.push(`${f} is new in the copy since the baseline - a file added to a copy is drift, and nothing deploys from it`);
    else if (baseline.files[f] !== sha) out.fails.push(`${f} changed in the copy since the baseline - the shipped tree is aethon-desktop/lucid-web, so a change here reaches nobody`);
  }
  for (const f of Object.keys(baseline.files)) {
    if (!copyFiles.has(f)) out.fails.push(`${f} was in the copy at the baseline and is gone now - a deletion in a directory nobody deploys is still drift`);
  }
  for (const [f, sha] of sourceFiles) {
    if (copyFiles.get(f) !== sha) out.behind += 1;
  }
  return out;
}

function selfTest() {
  const base = { files: { 'lucid-web/a.js': 'sha-a', 'lucid-web/b.js': 'sha-b' } };
  const headers = { 'lucid-web/_worker.js': 'x THIS IS NOT A SOURCE x', 'lucid-web/index.html': 'x THIS IS NOT A SOURCE x' };
  let bad = 0;
  const caseOf = (label, got, want) => {
    if (got !== want) { bad += 1; console.log(`FAIL ${label}: ${got}, wanted ${want}`); } else console.log(`ok   ${label} -> ${got}`);
  };
  const quiet = judge(base, new Map([['lucid-web/a.js', 'sha-a'], ['lucid-web/b.js', 'sha-b']]), new Map([['lucid-web/a.js', 'sha-a'], ['lucid-web/b.js', 'sha-b'], ['lucid-web/c.js', 'sha-c']]), headers);
  caseOf('a copy that has not moved is quiet (and says it is 1 file behind)', quiet.fails.length, 0);
  caseOf('... and counts the file it is behind by', quiet.behind, 1);
  const edited = judge(base, new Map([['lucid-web/a.js', 'sha-A2'], ['lucid-web/b.js', 'sha-b']]), new Map(), headers);
  caseOf('an edited file in the copy fails', edited.fails.length, 1);
  caseOf('... naming the file', /a\.js/.test(edited.fails[0]) ? 'named' : 'not named', 'named');
  const added = judge(base, new Map([['lucid-web/a.js', 'sha-a'], ['lucid-web/b.js', 'sha-b'], ['lucid-web/new.js', 'sha-n']]), new Map(), headers);
  caseOf('a file added to the copy fails', added.fails.length, 1);
  const removed = judge(base, new Map([['lucid-web/a.js', 'sha-a']]), new Map(), headers);
  caseOf('a file removed from the copy fails', removed.fails.length, 1);
  const noHeader = judge(base, new Map([['lucid-web/a.js', 'sha-a'], ['lucid-web/b.js', 'sha-b']]), new Map(),
    { 'lucid-web/_worker.js': 'nothing here', 'lucid-web/index.html': 'x THIS IS NOT A SOURCE x' });
  caseOf('a copy file without the header fails', noHeader.fails.length, 1);
  const unreadable = judge(base, new Map([['lucid-web/a.js', 'sha-a'], ['lucid-web/b.js', 'sha-b']]), new Map(), {});
  caseOf('a header that could not be read fails rather than passing', unreadable.fails.length, 2);
  console.log(bad ? `SELF-TEST FAIL: ${bad}` : 'SELF-TEST PASS: the copy is judged on its headers, its drift, and its distance behind the source');
  process.exit(bad ? 1 : 0);
}

async function main() {
  if (SELFTEST_FLAG) selfTest();
  if (!token) { console.log('COULD-NOT-RUN: no GITHUB_TOKEN or GH_TOKEN, so the two trees cannot be read'); process.exit(3); }
  const copy = await tree(COPY_REPO);
  const src = await tree(SOURCE_REPO);
  if (!copy.ok || !src.ok) { console.log(`COULD-NOT-RUN: a tree could not be read (copy ${copy.status || 'ok'}, source ${src.status || 'ok'})`); process.exit(3); }
  const headers = {};
  for (const f of MUST_CARRY) headers[f] = await blob(COPY_REPO, copy.files.get(f) || '');
  const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  const v = judge(baseline, copy.files, src.files, headers);
  console.log(`${COPY_REPO}/${DIR}: ${v.copyCount} file(s); the source has ${v.sourceCount}; the copy is ${v.behind} file(s) behind it (information, not a failure - see tools/release/LUCID-TWO-TREES.md)`);
  for (const f of v.fails) console.log('FAIL: ' + f);
  if (v.fails.length) { console.log(`FAIL: ${v.fails.length} drift finding(s) in a directory that is a copy, not a source`); process.exit(1); }
  console.log('PASS: the copy carries its header and has not moved since the baseline');
}

if (process.argv[1] && new URL(import.meta.url).pathname === path.resolve(process.argv[1])) main();
