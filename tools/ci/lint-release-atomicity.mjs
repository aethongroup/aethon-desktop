#!/usr/bin/env node
/* A release must not be public while an asset is still being written.
 *
 * `gh release create <tag> <files>` creates the release first and uploads after, so for a window the tag is public
 * with a partial asset list - FORGE's mac 1.0.39 was created public at 15:08:51Z and its dmgs were written at
 * 15:09:16 and 15:09:17, which leaves every hash anyone recorded for that tag wrong. The rule is that a lane creates
 * a draft, uploads, counts the non-empty assets against the family the tag belongs to, and only then publishes.
 *
 * This lint answers one question per workflow: does it create a release public without --draft, and if so, is it
 * allowed to? Two lists make that reproducible rather than a rediscovery every month:
 *
 *   tools/ci/release-atomicity.json
 *     live      - lanes whose public create is a declared, explained exception (a rolling pointer the updater reads
 *                 by tag, where a draft would be invisible)
 *     snapshots - versioned one-shots whose tag is written into the file; they record a release that was already
 *                 made and are never re-run, so converting them would be edits that change nothing
 *
 * Red when a workflow creates a release public and is in neither list, and red when a name in either list is stale:
 * a snapshot that now publishes a draft has been converted, and a live allowance that no longer creates anything
 * publicly is gone. A list that can only rot silently is the thing this replaces.
 *
 * usage: node tools/ci/lint-release-atomicity.mjs [--self-test]
 * exit: 0 every public create is declared | 1 an undeclared or stale entry | 3 could not run
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const HERE = new URL('.', import.meta.url).pathname;
const WF = join(HERE, '..', '..', '.github', 'workflows');
const DECL = join(HERE, 'release-atomicity.json');

export function publicCreates(text) {
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim().startsWith('gh release create')) continue;
    let cmd = lines[i].trim();
    let j = i;
    while (cmd.endsWith('\\') && j + 1 < lines.length) { j++; cmd = cmd.slice(0, -1) + ' ' + lines[j].trim(); }
    if (cmd.includes('--draft')) continue;
    out.push({ line: i + 1, cmd });
  }
  return out;
}

export function judge(files, decl) {
  const problems = [];
  const seenSnap = new Set();
  const seenLive = new Set();
  let snap = 0, live = 0, converted = 0;
  for (const { name, text } of files) {
    const creates = publicCreates(text);
    const isSnap = Object.hasOwn(decl.snapshots || {}, name);
    const isLive = Object.hasOwn(decl.live || {}, name);
    if (creates.length === 0) {
      if (isSnap) problems.push(`${name} is declared a snapshot and no longer creates a release public - it has been converted or removed, so take it out of the list`);
      if (isLive) problems.push(`${name} is declared an allowed exception and no longer creates a release public - the allowance is gone, so take it out`);
      converted++;
      continue;
    }
    if (isSnap) { snap++; seenSnap.add(name); continue; }
    if (isLive) {
      live++; seenLive.add(name);
      if (!String(decl.live[name] || '').trim()) problems.push(`${name} is in live with no sentence saying why a public create is allowed`);
      continue;
    }
    problems.push(`${name}:${creates[0].line} creates a release public without --draft and is in neither list - publish through tools/release/publish-platforms.sh after the assets are on a draft, or declare it a snapshot with a reason`);
  }
  for (const name of Object.keys(decl.snapshots || {})) if (!seenSnap.has(name) && !problems.some((p) => p.startsWith(name))) problems.push(`${name} is declared a snapshot and is not in the tree`);
  return { problems, snap, live, converted };
}

function load() {
  let decl;
  try { decl = JSON.parse(readFileSync(DECL, 'utf8')); }
  catch (e) { console.log(`COULD-NOT-RUN: ${DECL} could not be read (${e.message})`); process.exit(3); }
  let names;
  try { names = readdirSync(WF).filter((n) => n.endsWith('.yml') || n.endsWith('.yaml')); }
  catch (e) { console.log(`COULD-NOT-RUN: ${WF} could not be read (${e.message})`); process.exit(3); }
  const files = names.map((n) => ({ name: n, text: readFileSync(join(WF, n), 'utf8') }));
  return { decl, files };
}

function selfTest() {
  let bad = 0;
  const decl = { live: { 'pointer.yml': 'a rolling pointer, public on purpose' }, snapshots: { 'once.yml': 'a versioned one-shot' } };
  const mk = (name, body) => ({ name, text: body });
  const ok = judge([mk('pointer.yml', 'gh release create chan -R x/y --latest=false u.json'), mk('once.yml', 'gh release create v1.2.3 out/*')], decl);
  if (ok.problems.length) { bad++; console.log('FAIL a declared tree reported problems: ' + ok.problems.join('; ')); }
  const undeclared = judge([mk('lane.yml', 'gh release create "$TAG" out/*')], decl);
  if (!undeclared.problems.some((p) => p.includes('neither list'))) { bad++; console.log('FAIL an undeclared public create was not reported'); }
  const drafted = judge([mk('lane.yml', 'gh release create "$TAG" --draft out/*')], decl);
  if (drafted.problems.some((p) => p.includes('lane.yml'))) { bad++; console.log('FAIL a draft create was reported as a finding'); }
  const stale = judge([mk('pointer.yml', 'gh release create chan -R x/y --draft u.json')], decl);
  if (!stale.problems.some((p) => p.includes('pointer.yml'))) { bad++; console.log('FAIL a stale live allowance was not reported'); }
  const staleSnap = judge([], decl);
  if (!staleSnap.problems.some((p) => p.includes('once.yml'))) { bad++; console.log('FAIL a snapshot that is not in the tree was not reported'); }
  console.log(bad ? `self-test: ${bad} case(s) wrong` : 'self-test: every case behaved');
  return bad ? 1 : 0;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());
const { decl, files } = load();
const { problems, snap, live, converted } = judge(files, decl);
for (const p of problems) console.log(`FAIL: ${p}`);
console.log(`release atomicity: ${snap} declared snapshot(s), ${live} declared exception(s), ${converted} workflow(s) that publish no release publicly`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s). A live lane publishes through tools/release/publish-platforms.sh; a snapshot is named with its reason; an entry that no longer applies is removed in the same commit that made it obsolete.`);
  process.exit(1);
}
process.exit(0);
