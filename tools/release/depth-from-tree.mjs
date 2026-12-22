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
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (process.argv.includes('--self-test') && IS_PROGRAM) {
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
  console.log(`SELF-TEST depth: ${cases.length + force.length - bad} of ${cases.length + force.length} cases as expected`);
  process.exit(bad === 0 ? 0 : 1);
}
