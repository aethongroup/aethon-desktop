#!/usr/bin/env node
/* lint-install-lookup.mjs - no gate may hunt for an installed app's executable on its own.
 *
 * Why a lint and not a convention: on 2026-12-12 a batch of eight products produced seven failures and
 * not one of them was a product. Each gate had discovered the install shape for itself - a per-user
 * directory, a per-machine directory, an archive that was not there, a vendor binary inside the app's
 * own folder - so each gate was wrong about the shapes it had not met yet. tools/release/resolve-install.ps1
 * answers that question once. A resolver that sits beside three gates still doing their own exe hunt is a
 * resolver that gets bypassed the first time somebody is in a hurry, and then there is a fourth shape.
 *
 * What it flags: a line that searches an install root (%LOCALAPPDATA%\Programs, Program Files, Program
 * Files (x86)) for executables. Searching a build output directory for the artifact a build just produced
 * is a different question and is not flagged.
 *
 * Usage: node tools/release/lint-install-lookup.mjs
 * Exit 0 when clean, 1 with file:line and the reason when not.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const ALLOW = new Set(['tools/release/resolve-install.ps1']);
const SCAN_DIRS = ['.github/workflows', 'tools'];
const EXT = /\.(ya?ml|ps1|mjs|js|sh)$/;

const INSTALL_ROOTS = /(LOCALAPPDATA\\+Programs|ProgramFiles\(x86\)|ProgramFiles|Program Files \(x86\)|Program Files)/i;
const EXE_SEARCH = /(Get-ChildItem|find\s|ls\s|dir\s|gci)[^\n]*\.exe/i;

function walk(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    if (name === 'node_modules' || name === '.git') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (EXT.test(name)) out.push(p);
  }
  return out;
}

/* The searches that were already there when the rule landed. The list may only shrink: a new search is a
   failure, and removing an entry is how a file graduates to using the resolver. Written this way because
   converting eight other workflows blind, in one afternoon, would break probes nobody asked me to touch -
   and a rule that is enforced only where it is convenient is not a rule. */
const BASELINE_FILE = 'tools/release/install-lookup-baseline.json';
/* Absent means nothing is excused, which is stricter - and still owes the sentence naming the file. */
let baseline = { known: [] };
if (!existsSync(BASELINE_FILE)) {
  console.log(`note: no baseline at ${BASELINE_FILE}, so no lookup is excused`);
} else {
  baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
}
const known = new Set(baseline.known || []);

const hits = [];
for (const d of SCAN_DIRS) {
  for (const file of walk(join(ROOT, d))) {
    const rel = relative(ROOT, file).split('\\').join('/');
    if (ALLOW.has(rel)) continue;
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (line.trim().startsWith('#')) return;
      if (INSTALL_ROOTS.test(line) && EXE_SEARCH.test(line)) hits.push({ rel, line: i + 1, text: line.trim() });
    });
  }
}

const fresh = hits.filter((h) => !known.has(`${h.rel}:${h.line}`));
const stale = (baseline.known || []).filter((k) => !hits.some((h) => `${h.rel}:${h.line}` === k));

if (stale.length) {
  console.error('these entries are no longer needed in the baseline - the search is gone, so drop them:');
  for (const s of stale) console.error('  ' + s);
}

if (fresh.length === 0) {
  console.log(`install lookups: none new outside tools/release/resolve-install.ps1 (${hits.length} known, ${stale.length} stale)`);
  process.exit(stale.length ? 1 : 0);
}
console.error('install lookups found outside the resolver - ask Resolve-Install instead of searching:');
for (const h of fresh) console.error(`  ${h.rel}:${h.line}  ${h.text.slice(0, 140)}`);
console.error('');
console.error('The rule: never predict where the install put something, ask the install.');
process.exit(1);
