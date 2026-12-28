// Asserts the shape the snapshot read path and its proof must have. Runs on a directory holding the three files.
// It is written to be able to go red: point it at the tree as it stands and it names the fault.
import {readFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';
const dir = process.argv[2];
if (!dir) { console.log('usage: node check-snapshot-shape.mjs <dir>'); process.exit(2); }
let bad = 0;
const fail = (m) => { console.log('FAIL ' + m); bad++; };
const ok = (m) => console.log('ok   ' + m);

for (const [name, path] of [['built', 'almahdy-store-src/_worker.js'], ['source', 'almahdy-store-src/worker.src.js']]) {
  const p = join(dir, path);
  if (!existsSync(p)) { fail(`${name}: ${path} is not here`); continue; }
  const s = readFileSync(p, 'utf8');
  if (s.includes('JSON.parse(o.s)')) fail(`${name}: the read path still parses o.s, which is already an object - every read throws and deletes the snapshot`);
  else ok(`${name}: the read path does not parse an object`);
  if (/CT\.snap=1;return o\.s\}/.test(s)) ok(`${name}: the read returns the snapshot object itself`);
  else fail(`${name}: the read does not return o.s`);
}

const wf = join(dir, '.github/workflows/almahdy-gate-store.yml');
if (!existsSync(wf)) fail('the gate-store workflow is not here');
else {
  const s = readFileSync(wf, 'utf8');
  const lines = s.split('\n');
  const set = lines.findIndex(l => l.trim() === 'ARM1_SEEN=1');
  const arm1 = lines.findIndex(l => l.trim() === 'wait_snap 1 90 "snapshot planted"');
  const arm3 = lines.findIndex(l => l.trim().startsWith('echo "3. the snapshot is poisoned'));
  const arm5 = lines.findIndex(l => l.trim().startsWith('echo "5. a read does not write'));
  // A guard is an ECHO of the refusal, not any line containing the sentence: a comment that quotes the
  // refusal is not a guard, and counting it made this check report 3 guards the first time it ran beside
  // one - a check that counts a sentence is fooled by prose that quotes the sentence.
  const guards = lines.map((l, i) => [i, l]).filter(([, l]) => !l.trim().startsWith('#') && l.includes('arm 1 never saw the snapshot served'));
  if (set < 0) fail('nothing records that arm 1 saw the snapshot');
  else if (!(arm1 >= 0 && set > arm1)) fail('ARM1_SEEN is not set after arm 1 ran');
  else ok('arm 1 records that it saw the snapshot');
  if (guards.length !== 2) fail(`there are ${guards.length} arm-1 guards, expected 2 (before arm 3 and before arm 5)`);
  else if (!(guards[0][0] < arm3 && guards[1][0] < arm5 && guards[0][0] > arm1)) fail('a guard is not between arm 1 and the arm it gates');
  else ok('arm 3 and arm 5 both refuse when arm 1 did not see the snapshot');
}
console.log(bad === 0 ? 'SNAPSHOT SHAPE: pass' : `SNAPSHOT SHAPE: ${bad} failed`);
process.exit(bad === 0 ? 0 : 1);
