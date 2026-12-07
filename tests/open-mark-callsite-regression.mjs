/* The opening mark has to be embedded, and no call site may hand the overlay a file.
 *
 * PRISM had this exactly backwards for a night: the embedded data URI was correct, and
 * index.html called PRISMOpen.play({mark: "prism-mark.png"}). play() prefers a passed
 * mark, so the overlay fetched and decoded the file on every launch, painted its fill
 * first and drew the mark when the fetch landed. Every fix to the embedded mark was
 * dead code, and the symptom - the mark missing for a few hundred milliseconds and then
 * appearing - looked like a rendering problem rather than a call-site one.
 *
 * So: an opening overlay may take a background colour. It may not take a mark. The
 * embedded mark is the only thing the first frame can draw.
 *
 * Run: node tests/open-mark-callsite-regression.mjs
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', 'gate-input', 'ev']);
const SCRIPT_EXT = new Set(['.js', '.mjs', '.html']);
const CALL = /(?:[A-Za-z_$][\w$]*Open\s*\.\s*play|\bplay)\s*\(/g;
const MARK_ARG = /\bmark\s*:\s*(['"`])([^'"`]*)\1/g;
const DATA_ATTR = /data-mark\s*=\s*(['"])([^'"]*)\1/g;

const problems = [];
let scanned = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    if (name === 'open-mark-callsite-regression.mjs') continue;   // this file's own examples
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { walk(p); continue; }
    if (!SCRIPT_EXT.has(extname(p))) continue;
    const text = readFileSync(p, 'utf8');
    if (!/Open\s*\.\s*play|data-mark|\bplay\s*\(\s*\{/.test(text)) continue;
    scanned++;
    const rel = p.slice(root.length + 1);
    for (const m of text.matchAll(MARK_ARG)) {
      if (!m[2].startsWith('data:')) problems.push(`${rel}: play({ mark: "${m[2]}" }) hands the overlay a file`);
    }
    for (const m of text.matchAll(DATA_ATTR)) {
      if (!m[2].startsWith('data:')) problems.push(`${rel}: data-mark="${m[2]}" hands the overlay a file`);
    }
  }
}

// The overlay has to actually run. A call site that passes no file is worth nothing if the
// self-start is gated on an attribute that is not there: EON removed data-mark and left
// `if (cs && cs.getAttribute('data-mark')) play()`, so the overlay never ran - no error, no
// splash, the app just appeared. This check is here because the one above passes either way.
const SELF_START_GATE = /if\s*\(\s*cs\s*&&[^)]*getAttribute/;
let selfStarts = 0;
function walkSelfStart(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name === 'open-mark-callsite-regression.mjs') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { walkSelfStart(p); continue; }
    if (extname(p) !== '.js') continue;
    const text = readFileSync(p, 'utf8');
    if (!/document\.currentScript/.test(text) || !/\bplay\s*\(/.test(text)) continue;
    selfStarts++;
    const rel = p.slice(root.length + 1);
    if (SELF_START_GATE.test(text)) {
      problems.push(`${rel}: the self-start is keyed on an attribute, so the overlay never runs without it`);
    }
  }
}
walkSelfStart(root);
if (!selfStarts) problems.push('no opening overlay self-start was found at all, so nothing proves the overlay runs');

walk(root);
console.log(`scanned ${scanned} opening-overlay call site file(s), ${selfStarts} self-start(s)`);
if (!scanned) {
  console.log('FAIL: no opening overlay call sites were found at all, so this proves nothing');
  process.exit(1);
}
if (problems.length) {
  for (const p of problems) console.log('FAIL: ' + p);
  console.log('\nFAIL: the embedded mark is not the only thing the first frame can draw');
  process.exit(1);
}
console.log('PASS: every call site leaves the mark embedded - no path, no URL, no filename');
