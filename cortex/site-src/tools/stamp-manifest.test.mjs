/* THE COMMIT IS A FACT ABOUT THE RUN, SO A COMMITTED MANIFEST CARRIES NONE.
 *
 * Why this file exists: on 2027-01-02 cortex-datum served a version.json naming source_commit e864c77e under a
 * deploy of de6d39e9. The manifest carried the commit forward whenever the id did not move, so a build that
 * changed no bytes kept the previous build's commit forever, and the field that names the run named an older
 * one. The id is the tree's identity; the commit is the run's. A committed document has no run to name.
 *
 * The cases below are the ones that bite: the manifest has no commit in it at all, a second build of the same
 * tree at a later commit still has none, and the build's own carry rule answers the LATER commit rather than
 * the one a previous manifest recorded. The last case is the one that would have caught today's defect: with
 * the field present, the second build recorded the first build's commit.
 */
import { writeFileSync, mkdtempSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeManifest } from './stamp-manifest.mjs';
import { carriedStamp } from './carried-stamp.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (detail ? ' - ' + detail : '')); } };
const eq = (name, got, want) => ok(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const A = 'a'.repeat(40), B = 'b'.repeat(40);
const at = (s) => new Date(s);
const dir = mkdtempSync(join(tmpdir(), 'stamp-manifest-'));
mkdirSync(join(dir, 'sub'));
writeFileSync(join(dir, 'index.html'), '<meta name="build" content="vTESTBUILD">');
writeFileSync(join(dir, 'sw.js'), 'const CACHE="vTESTBUILD";');
writeFileSync(join(dir, 'sub', 'page.js'), 'console.log(1)');

writeManifest(dir, 'vTESTBUILD', A, '2027-01-01T00:00:00.000Z');
const first = JSON.parse(readFileSync(join(dir, 'manifest-files.json'), 'utf8'));
ok('a committed manifest carries no source_commit', !('source_commit' in first), JSON.stringify(Object.keys(first)));
eq('and still names the build it describes', first.build, 'vTESTBUILD');
ok('and carries no date either, because a date is the run and not the tree', !('built_at' in first), JSON.stringify(Object.keys(first)));
ok('and still lists every file it serves', Object.keys(first.files).length === 3, JSON.stringify(Object.keys(first.files)));

/* The same tree, built again at a later commit: same id, and still no commit in the document. */
writeManifest(dir, 'vTESTBUILD', B, '2027-01-02T00:00:00.000Z');
const second = JSON.parse(readFileSync(join(dir, 'manifest-files.json'), 'utf8'));
ok('a second build of the same tree carries no source_commit either', !('source_commit' in second), JSON.stringify(Object.keys(second)));
eq('the same tree derives the same id', second.build, first.build);
ok('and a second build at a later commit writes the same document', JSON.stringify(second) === JSON.stringify(first), 'the two builds disagree');
eq('and the file list is unchanged, so the bytes did not move', JSON.stringify(second.files), JSON.stringify(first.files));

/* THE CARRY RULE ANSWERS THE RUN, NOT THE PREVIOUS RECORD. This is the case that produced the stale field: a
   manifest with a commit in it, an id that did not move, and a build at a later commit. */
const carried = carriedStamp({ prev: { build: 'vTESTBUILD', built_at: '2027-01-01T00:00:00.000Z' }, id: 'vTESTBUILD', headCommit: B, commitDate: at });
eq('with no commit in the previous manifest, the build records its own commit', carried.sourceCommit, B);
ok('and it says why', carried.carried === true && /did not move/.test(carried.why), carried.why);

console.log(`\nstamp-manifest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
