#!/usr/bin/env node
/* frames-row-build-id.mjs - which build does a frames-targets row name, and is that the build the site serves?
 *
 * The clock used to answer this by reading the tag: `want="v$(tag | sed 's/.*-v//')"`. That assumes the build id
 * IS the tag's suffix, which is true only when somebody happened to name the tag after the id. Measured
 * 2026-12-29: prism-axd.pages.dev served v7ddd5025855b while the row named prism-web-v98cb3ca, and the id of the
 * tree that was actually deployed (0d79c1660, derived with tools/release/build-id.py --from-tree
 * prism/desk-src/app) was v7ddd5025855b - the served id came from a COMMIT, and no tag in the file ever named it.
 * So a row may now name the commit whose tree the deployment was built from, and the id is derived from that
 * commit's bytes instead of guessed from a tag.
 *
 * Three answers, and they are different things:
 *   POINTED    <label> <id>   the row names a build and the deployment serves that build; dispatch the capture
 *   UNMEASURED <label>: why   the row cannot be pointed, named with what it needs; do not dispatch
 *   COULD-NOT-RUN: why        the row could not be read at all (exit 3) - not a stale row, not a green
 *
 * The tag comparison stays as the fallback for a row with no commit, because most rows were written that way and
 * a fallback that is named is honest. A row with neither a commit nor a tag is unpointed with that reason.
 *
 *   node tools/release/frames-row-build-id.mjs --row '{"label":"PRISM",...}' --served v7ddd5025855b
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const say = (s) => process.stdout.write(s + '\n');

const rowText = arg('row', '');
const served = (arg('served', '') || '').trim();
const buildIdPy = arg('build-id-py', join(dirname(new URL(import.meta.url).pathname), 'build-id.py'));

let row;
try { row = JSON.parse(rowText); } catch (e) {
  say('COULD-NOT-RUN: the row was not JSON, so nothing about it could be read: ' + e.message);
  process.exit(3);
}
const label = String(row.label || '').trim();
const commit = String(row.commit || '').trim();
const repo = String(row.repo || '').trim();
const tag = String(row.tag || '').trim();

// A ROW THAT NAMES A COMMIT MUST NAME THE REPO THE COMMIT LIVES IN. Defaulting to aethon-desktop would be right
// for most rows and wrong exactly where it matters (EON's web tree lives in aethongroup/eon), so it refuses.
if (commit && !repo) {
  say(`UNMEASURED ${label}: names commit ${commit} but no repo - refusing to assume aethon-desktop, because a commit read in the wrong repository derives an id of the wrong tree`);
  process.exit(0);
}

function deriveFromCommit() {
  const tmp = mkdtempSync(join(tmpdir(), 'frames-row-'));
  try {
    // A local path is allowed so the row's logic can be proved without a network; a GitHub owner/name is the
    // production shape. Anything else is refused rather than passed to git as an argument of unknown meaning.
    const url = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(repo) ? `https://github.com/${repo}.git` : repo;
    if (!/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(repo) && !existsSync(url)) {
      return { couldNotRun: `repo "${repo}" is neither an owner/name nor a directory that exists` };
    }
    execFileSync('git', ['init', '-q', tmp], { stdio: 'pipe' });
    try {
      execFileSync('git', ['-C', tmp, 'fetch', '--depth', '1', '--quiet', url, commit], { stdio: 'pipe', timeout: 120000 });
    } catch (e) {
      return { couldNotRun: `the commit ${commit} could not be fetched from ${repo} (${(e.stderr || e.message || '').toString().split('\n')[0].slice(0, 200)})` };
    }
    execFileSync('git', ['-C', tmp, 'checkout', '-q', 'FETCH_HEAD'], { stdio: 'pipe' });
    const product = label.toLowerCase();
    let out;
    try {
      out = execFileSync('python3', [buildIdPy, product, '--from-roots', tmp], { stdio: 'pipe', timeout: 120000 }).toString();
    } catch (e) {
      // THE TOOL REFUSED THIS TREE, AND ITS REFUSAL IS THE REASON. That is the EON shape: the commit exists in the
      // repository it names, and that tree does not contain the product's source directory, so there is nothing to
      // derive. Unpointed with that reason - not failed, and not green.
      const why = ((e.stdout || '').toString() + (e.stderr || '').toString()).split('\n').filter((l) => l.trim()).pop() || `build-id.py exited ${e.status}`;
      return { unmeasured: `commit ${commit} in ${repo} carries no tree this product can be derived from: ${why}` };
    }
    const build = (out.split('\n').find((l) => l.startsWith('build ')) || '').slice(6).trim();
    if (!build || build === 'none') {
      return { unmeasured: `commit ${commit} in ${repo} derived no build id (build-id.py printed "${build || 'nothing'}")` };
    }
    return { id: build };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

if (!served) {
  say(`COULD-NOT-RUN: the deployment at ${row.url || '(no url)'} did not say which build it is, so no row could be checked against it`);
  process.exit(3);
}

let want = '';
let how = '';
if (commit) {
  const r = deriveFromCommit();
  if (r.couldNotRun) { say(`COULD-NOT-RUN: ${label}: ${r.couldNotRun}`); process.exit(3); }
  if (r.unmeasured) { say(`UNMEASURED ${label}: ${r.unmeasured}`); process.exit(0); }
  want = r.id; how = `commit ${commit} in ${repo}`;
} else if (tag) {
  want = 'v' + tag.replace(/^.*-v/, '');
  how = `tag ${tag} (no commit on this row, so the tag is the fallback)`;
} else {
  say(`UNMEASURED ${label}: names neither a commit nor a tag, so there is no build this row could name`);
  process.exit(0);
}

if (want === served) { say(`POINTED ${label} ${want}`); process.exit(0); }
say(`UNMEASURED ${label}: the deployment serves ${served} and ${how} derives ${want} - the row is stale, so no capture was dispatched`);
process.exit(0);
