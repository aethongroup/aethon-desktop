#!/usr/bin/env node
// A row must not print a conclusion its own evidence does not contain.
//
// Five reds in one evening each printed a verdict the evidence beside it contradicted, and every one came from the
// same shape: a raw capture compared to a literal sentence, where a stray character (a carriage return, a quote, a
// trailing space) made the comparison miss and the fall-through branch said the opposite of what was printed.
//
//   [ "$SF_LAYER" = "none in SurfaceFlinger's list" ]   <- the capture carried \r, the else branch fired, and the
//                                                          FAIL sentence said "still in the list" while printing "none"
//
// The rule: a value captured from a device or a log is parsed into a named value first (a small helper with its own
// planted cases), and the verdict is built from that value. This lint finds the shape so a new row cannot quietly
// reintroduce it; a row that genuinely must compare a capture to a sentence carries `# raw-ok:` on the line and says
// why.
//
//   node gate/lint-raw-verdicts.mjs [--file PATH]
// Exit 0 clean, 1 the shape was found, 3 the file could not be read.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const { writeFileSync, mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const d = mkdtempSync(join(tmpdir(), 'lintraw-'));
  const good = join(d, 'good.sh');
  writeFileSync(good, 'SF_LAYER=$(sed -n "s/x/y/p" /tmp/f 2>/dev/null)\nif [ "$SF_LAYER" = "none" ]; then :; fi\n');
  const bad = join(d, 'bad.sh');
  writeFileSync(bad, 'SF_LAYER=$(adb shell dumpsys 2>/dev/null)\nif [ "$SF_LAYER" = "none in SurfaceFlinger list" ]; then :; fi\n');
  const run = (f) => { try { execFileSync(process.execPath, [process.argv[1], '--file', f], { stdio: 'pipe' }); return 0; } catch (e) { return e.status || 1; } };
  let bad_ = 0;
  if (run(good) === 0) console.log('ok   a state-name comparison passes'); else { bad_++; console.log('FAIL a state-name comparison was flagged'); }
  if (run(bad) === 1) console.log('ok   a raw capture against a sentence is flagged'); else { bad_++; console.log('FAIL a raw capture against a sentence was not flagged'); }
  if (bad_) { console.log('SELF-TEST FAILED'); process.exit(1); }
  console.log('SELF-TEST PASS: 2 cases - a state name passes, a raw capture against a sentence is caught');
  process.exit(0);
}
const file = (() => { const i = process.argv.indexOf('--file'); return i > 0 ? process.argv[i + 1] : 'almahdy-android-src/gate/run.sh'; })();
let src;
try { src = readFileSync(file, 'utf8'); } catch (e) { console.log(`COULD-NOT-RUN: ${file} could not be read (${e.message})`); process.exit(3); }
const lines = src.split('\n');

// A variable whose value comes from the device or a log: a command substitution mentioning adb, sed -n, or grep.
const captures = new Set();
const capRe = /^\s*([A-Z][A-Z0-9_]*)=\$\((.*)$/;
lines.forEach((l) => { const m = capRe.exec(l); if (m && /\badb\b|sed -n|grep|tail|head/.test(m[2])) captures.add(m[1]); });

const found = [];
const cmpRe = /\[\s*"\$([A-Z][A-Z0-9_]*)"\s*(?:=|!=|==)\s*"([^"]*)"\s*\]/g;
lines.forEach((l, i) => {
  if (/#\s*raw-ok:/.test(l)) return;
  let m;
  while ((m = cmpRe.exec(l)) !== null) {
    const [, v, lit] = m;
    if (!captures.has(v)) continue;
    if (!/\s/.test(lit.trim())) continue;      // a single token is a state name, not a sentence
    if (/\$\{/.test(lit)) continue;            // the right side is a variable with a message, not a literal
    found.push({ line: i + 1, v, lit, text: l.trim().slice(0, 120) });
  }
});
if (!found.length) { console.log(`PASS: no row compares a raw capture to a sentence in ${file}`); process.exit(0); }
console.log(`FAIL: ${found.length} comparison(s) in ${file} decide a verdict from a raw capture and a literal sentence:`);
for (const f of found) console.log(`  ${file}:${f.line}  $${f.v} vs "${f.lit}"\n      ${f.text}`);
console.log('  Parse the capture into a named value in a helper with its own planted cases, then build the verdict from that value.');
process.exit(1);
