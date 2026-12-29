// How deep a generation reads is a property of the tree it is writing into, not of its caller.
//
// The caller-supplied flag is a default, not a requirement. On 2026-12-21 the deploy job regenerated a
// tree whose duplicate report was a FULL read, without passing DATUM_FULL_RELEASE_LIST, and published
// the previous day's report beside a fresh feed: every log line true, the file a person reads a day old.
// A regeneration that must remember a flag will forget again the day a third caller appears, so the
// tree is asked instead. A push's output directory starts empty and nothing is forced there.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
const MODE_ARGV = process.argv.slice(2);
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
/* THE REFUSAL BELONGS TO THE PROGRAM, NOT TO EVERY IMPORTER. Added 2026-12-29 without this check, and
   derive-downloads.mjs imports depthFromTreeDir: the feed generator was handed --out, this block read it
   as an argument to itself, and the decide job died in "Generate the feed without touching a single
   download link" with a sentence about a flag the generator had passed to itself. Measured: run
   52530111636, step 12, exit 2 - a correct command refused by a module that was only being imported.
   IS_PROGRAM is declared here, above the guard and above the self-test that needs the same answer. */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (IS_PROGRAM) {
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

/** true = the tree holds a full read, false = a windowed one, null = nothing to go on. */
export function depthFromTreeDir(dir) {
  try {
    const p = join(dir, 'duplicate-names.json');
    if (!existsSync(p)) return null;
    const doc = JSON.parse(readFileSync(p, 'utf8'));
    if (doc && doc.full_read === true) return true;
    if (doc && doc.full_read === false) return false;
    return null;
  } catch {
    return null;
  }
}

/* THE TABLE MUST COVER THE FEED IT SHIPS. depthFromTreeDir reads the tree being REPLACED, and the writer
 * builds into a fresh downloads/, so it answers null on every writer run and the writer was windowed every
 * time. Measured 2026-12-28: duplicate-names.json served 2026-12-27T11:15:54.005Z beside a versions.json at
 * 2026-12-28T04:16:40.610Z - one day apart - and the duplicate report carried forward a table that could not
 * name datum-tv-release.apk, which had entered the installer class in between. The verdict then compared a
 * fresh release list against a table from yesterday and redded on the name it could not find, every
 * generation, until the next daily full read. So the served table is asked too, and a table older than the
 * feed it would ship beside forces the full read. Costs the twelve requests a full read is priced at. */
export function tableCoversFeed(tableGenerated, feedGenerated) {
  const t = Date.parse(String(tableGenerated || ''));
  const f = Date.parse(String(feedGenerated || ''));
  if (!Number.isFinite(t)) return 'missing';  // no served table, or one that names no stamp
  if (!Number.isFinite(f)) return 'unknown';  // no previous feed to hold it against
  return t >= f ? 'covered' : 'behind';
}

/** A full read is required unless the served table can be shown to cover the feed this run ships beside. */
export function fullReadRequiredForCoverage(coverage) {
  return coverage !== 'covered';
}

/** The depth this run must use: a caller asking for a full read always gets one; the tree can only add. */
export function effectiveFullRead(callerAsked, treeDepth) {
  return callerAsked === true || treeDepth === true;
}

/* ONLY WHEN THIS FILE IS THE PROGRAM. The guard used to be `process.argv.includes('--self-test')`,
   which is true for every importer as well: derive-downloads.mjs imports depthFromTreeDir, so
   `node tools/release/derive-downloads.mjs --self-test` printed these eight cases and exited 0 inside
   the import, and none of that file's own cases ran. Measured 2026-12-22 while adding a fixture that
   had to be seen failing - the run reported "8 of 8 cases as expected" and never reached the caller's
   header line. Two workflows run that command, so the generator's own proof was vacuous. */
if (SELFTEST_FLAG && IS_PROGRAM) {
  const { mkdtempSync, writeFileSync, mkdirSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const root = mkdtempSync(join(tmpdir(), 'depth-'));
  const mk = (name, body) => {
    const d = join(root, name);
    mkdirSync(d, { recursive: true });
    if (body !== null) writeFileSync(join(d, 'duplicate-names.json'), JSON.stringify(body));
    return d;
  };
  const full = mk('full', { generated: '2026-12-21T04:34:09.894Z', full_read: true });
  const windowed = mk('windowed', { generated: '2026-12-21T05:42:59.967Z', full_read: false });
  const empty = mk('empty', null);
  const cases = [
    ['a tree holding a full read', full, true],
    ['a tree holding a windowed read', windowed, false],
    ['an empty tree', empty, null],
    ['a directory that does not exist', join(root, 'nope'), null],
  ];
  let bad = 0;
  for (const [name, dir, want] of cases) {
    const got = depthFromTreeDir(dir);
    const ok = got === want;
    if (!ok) bad++;
    console.log(`SELF-TEST depth: ${name} -> ${got} ${ok ? 'as expected' : 'WRONG, expected ' + want}`);
  }
  const cover = [
    ['a table generated with the previous feed', '2026-12-28T04:16:40.610Z', '2026-12-28T04:16:40.610Z', 'covered', false],
    ['a table NEWER than the previous feed', '2026-12-28T05:00:00.000Z', '2026-12-28T04:16:40.610Z', 'covered', false],
    ['a table behind the previous feed', '2026-12-27T11:15:54.005Z', '2026-12-28T04:16:40.610Z', 'behind', true],
    ['no served table at all', '', '2026-12-28T04:16:40.610Z', 'missing', true],
    ['a table and no previous feed', '2026-12-27T11:15:54.005Z', '', 'unknown', true],
  ];
  for (const [name, table, feed, wantCover, wantFull] of cover) {
    const gotCover = tableCoversFeed(table, feed);
    const gotFull = fullReadRequiredForCoverage(gotCover);
    const ok = gotCover === wantCover && gotFull === wantFull;
    if (!ok) bad++;
    console.log(`SELF-TEST depth: ${name} -> ${gotCover}, full read ${gotFull} ${ok ? 'as expected' : 'WRONG, expected ' + wantCover + '/' + wantFull}`);
  }
  const force = [
    ['caller asked, empty tree', true, null, true],
    ['caller silent, tree full', false, true, true],
    ['caller silent, tree windowed', false, false, false],
    ['caller silent, nothing known', false, null, false],
  ];
  for (const [name, asked, tree, want] of force) {
    const got = effectiveFullRead(asked, tree);
    const ok = got === want;
    if (!ok) bad++;
    console.log(`SELF-TEST depth: ${name} -> full read ${got} ${ok ? 'as expected' : 'WRONG, expected ' + want}`);
  }
  console.log(`SELF-TEST depth: ${cases.length + cover.length + force.length - bad} of ${cases.length + cover.length + force.length} cases as expected`);
  process.exit(bad === 0 ? 0 : 1);
}
