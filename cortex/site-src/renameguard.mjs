// Guard: the DATUM rename must never touch code identifiers (window.DatumXxx and friends).
// Those are API names shared with the shell and the sign-in script; renaming them silently breaks features.
import { readFileSync } from 'fs';
import { execSync } from 'child_process';
const files = execSync("find src public -name '*.js' -o -name '*.html' | grep -v 'public/app.js'").toString().trim().split('\n');
// Corpus floor: a scan of an empty set must fail, not pass. Floors are the current tree rounded down.
const FLOOR_FILES = 20;
if (files.length < FLOOR_FILES) {
  console.error(`CORPUS FLOOR NOT MET: scanned ${files.length} files, floor is ${FLOOR_FILES}`);
  process.exit(1);
}
const bad = [];
for (const f of files) {
  const s = readFileSync(f, 'utf8');
  const m = s.match(/Datum[A-Z][A-Za-z]*/g);
  if (m) bad.push([f, [...new Set(m)].join(',')]);
}
if (bad.length) { console.log('BAD identifier renames:', JSON.stringify(bad)); process.exit(1); }
console.log(`corpus walked: ${files.length} files (floor ${FLOOR_FILES})`);
console.log('PASS no code identifiers renamed');
