#!/usr/bin/env node
/* What an import from another branch would revert.
 *
 * Why: on 2026-12-13 a file was imported from a branch that had forked before a fix, and the import put the
 * older line back. Nothing failed, the commit message said "undo this when it merges", and the thing that got
 * lost was a guard nobody remembered was in the file - it was found a day later by another lane noticing a
 * count move. This is the mechanical version of that memory: for every path recorded in imported-paths.json,
 * diff it against the ref it came from and report every line that exists here and not there.
 *
 *   node tools/release/import-revert-check.mjs
 *   node tools/release/import-revert-check.mjs --path tools/release/x.mjs --from <sha>
 *   node tools/release/import-revert-check.mjs --selftest
 *
 * Endings: 0 nothing at risk, 1 at least one line exists here and not in the source, 3 nothing could be checked.
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
const git = (...a) => { const r = spawnSync('git', a, { encoding: 'utf8' }); return r.status === 0 ? r.stdout : null; };
const lines = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean);

function atRisk(current, source) {
  const src = new Set(lines(source));
  const keep = [];
  const seen = new Set();
  for (const l of lines(current)) {
    if (src.has(l)) continue;
    if (seen.has(l)) continue;   // one report per distinct line, so a repeated blank-ish line is not noise
    seen.add(l); keep.push(l);
  }
  return keep;
}

function sourceOf(path, entry) {
  /* A blob is the bytes that were actually taken. A ref is a moving thing, so when the record names a blob the
     comparison is against the bytes and not against another claim about them. */
  if (entry.from_blob) {
    const r = spawnSync('git', ['cat-file', '-p', entry.from_blob], { encoding: 'utf8' });
    return r.status === 0 ? r.stdout : null;
  }
  return git('show', entry.from_sha + ':' + path);
}
function checkOne(path, entry) {
  const from = entry.from_blob ? 'blob ' + entry.from_blob.slice(0, 12) : entry.from_sha;
  const source = sourceOf(path, entry);
  if (source === null) return { path, from, error: 'the recorded source could not be read' };
  let current;
  try { current = fs.readFileSync(path, 'utf8'); } catch (e) { return { path, from, error: 'this tree does not carry it: ' + e.message }; }
  return { path, from, at_risk: atRisk(current, source) };
}

function selftest() {
  const bad = [];
  const src = 'a\nb\nc\n';
  const cur = 'a\nb\nc\nTHE GUARD\n';
  const r = atRisk(cur, src);
  if (r.length !== 1 || r[0] !== 'THE GUARD') bad.push('a line present here and absent in the source must be reported once, got ' + JSON.stringify(r));
  if (atRisk(src, src).length !== 0) bad.push('an identical file must report nothing at risk');
  if (atRisk('a\nb\n', 'a\nb\nc\n').length !== 0) bad.push('a line the source has and this tree does not is not a revert risk and must not be reported');
  if (atRisk('a\nx\na\n', 'a\n').filter((l) => l === 'x').length !== 1) bad.push('a repeated line must be reported once, not once per occurrence');
  if (bad.length) { bad.forEach((b) => console.error('self-test FAILED: ' + b)); return 1; }
  console.log('self-test passed: a line here and not in the source is reported once, an identical file reports nothing, a line only in the source is not a risk, and a repeated line is not counted twice');
  return 0;
}

if (argv.includes('--selftest')) process.exit(selftest());
const one = arg('path'), from = arg('from');
let entries;
if (one && from) entries = [{ path: one, from_ref: '(given)', from_sha: from }];
else if (one && arg('blob')) entries = [{ path: one, from_ref: '(given)', from_blob: arg('blob') }];
else {
  const rec = JSON.parse(fs.readFileSync(new URL('./imported-paths.json', import.meta.url), 'utf8'));
  entries = rec.entries;
}
if (!entries.length) { console.log('COULD-NOT-RUN: no imported path is recorded, so nothing was checked'); process.exit(3); }
let risk = 0, unchecked = 0;
for (const e of entries) {
  if (!e.from_blob && !e.from_sha) { console.log('CANNOT-CHECK ' + e.path + ': neither a blob nor a sha is recorded (came from ' + (e.from_ref || 'an unrecorded ref') + ')'); unchecked++; continue; }
  const r = checkOne(e.path, e);
  if (r.error) { console.log('CANNOT-CHECK ' + e.path + ': ' + r.error); unchecked++; continue; }
  if (!r.at_risk.length) { console.log('ok ' + e.path + ' vs ' + e.from_sha + ': nothing here is missing from the source'); continue; }
  risk++;
  console.log('AT RISK ' + e.path + ' vs ' + r.from + ': ' + r.at_risk.length + ' line(s) exist here and not in the source, so an import from it would drop them');
  for (const l of r.at_risk.slice(0, 12)) console.log('   ' + l.slice(0, 120));
  if (r.at_risk.length > 12) console.log('   ... and ' + (r.at_risk.length - 12) + ' more');
}
if (!risk && unchecked === entries.length) process.exit(3);
process.exit(risk ? 1 : 0);
