#!/usr/bin/env node
/* Read the release lists this repository's checks need, by cursor, and write them as one document.
 *
 * The read itself is tools/release/release-lists.mjs - the generator's own, lifted out unchanged - so a second
 * caller cannot grow a second opinion about what the lists say. This file only names the repos, calls it, and
 * writes the result where the check reads it.
 *
 *   node tools/release/release-lists-read.mjs --out /tmp/releases.json aethongroup/aethon-desktop ...
 *
 * Exit 0 when every list was read to its end. Exit 3 is COULD-NOT-RUN: no token, or the API refused the read as
 * rate limited - a budget answer, not a fact about the releases. Any other failure throws, because a partial list
 * written to a file is the thing this exists to prevent.
 */
import { writeFileSync } from 'node:fs';
import { readReleaseList } from './release-lists.mjs';

const argv = process.argv.slice(2);
let out = '';
const repos = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--out') { out = argv[++i] || ''; continue; }
  repos.push(argv[i]);
}
if (!out) { console.error('COULD-NOT-RUN: no --out path, so the lists would be read and thrown away'); process.exit(3); }
if (!repos.length) { console.error('COULD-NOT-RUN: no repository named, so no list was read'); process.exit(3); }

const token = String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
const all = [];
for (const repo of repos) {
  let rels;
  try {
    rels = await readReleaseList(repo, { token });
  } catch (e) {
    if (e && e.couldNotRun) { console.error(e.message); process.exit(3); }
    console.error(`COULD-NOT-RUN: the release list for ${repo} could not be read: ${e && e.message ? e.message : e}`);
    process.exit(3);
  }
  console.log(`release list for ${repo}: ${rels.length} release(s), read to the end`);
  for (const r of rels) all.push({ ...r, repo });
}
if (!all.length) {
  console.error('COULD-NOT-RUN: every list came back empty, which is not a list that was read');
  process.exit(3);
}
writeFileSync(out, JSON.stringify({ repos, read_at: new Date().toISOString(), releases: all }, null, 1) + '\n');
console.log(`wrote ${all.length} release(s) from ${repos.length} repo(s) to ${out}`);
