#!/usr/bin/env node
// One copy of the silent-install outcome check, five installers.
//
// tools/desktop/shell/nsis/installer-check.nsh is the canonical file: it exits 5 when $INSTDIR is not
// the folder /D asked for, 3 when the folder cannot be created or written, and 4 when the app's exe is
// not there afterwards. The shell products get it through tools/desktop/assemble.mjs, which copies it
// and sets nsis.include. The five products that build from their own desk-src do not go through
// assemble.mjs, so they carry a generated copy beside their own installer.nsh.
//
//   node tools/release/sync-installer-check.mjs           # write the copies
//   node tools/release/sync-installer-check.mjs --check   # exit 1 if any copy has drifted
//
// A copy that drifts is the failure this script exists to prevent: a product silently keeping an older
// check, or none, while the canonical file moves on.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname;
const CANON = 'tools/desktop/shell/nsis/installer-check.nsh';
const TARGETS = [
  'cortex/desk-src/build/installer-check.nsh',
  'prism/desk-src/build/installer-check.nsh',
  'lucid-desk-src/build/installer-check.nsh',
  'forge-desk-src/build/installer-check.nsh',
  'sentrix-desk-src/build/installer-check.nsh',
];
const HEADER = `; GENERATED from ${CANON} by tools/release/sync-installer-check.mjs - do not edit here.\n`;
const canon = HEADER + readFileSync(join(ROOT, CANON), 'utf8');
const check = process.argv.includes('--check');

let drift = 0;
for (const rel of TARGETS) {
  const p = join(ROOT, rel);
  let current = null;
  try { current = readFileSync(p, 'utf8'); } catch {}
  if (current === canon) continue;
  if (check) { console.error(`DRIFT: ${rel} does not match ${CANON}`); drift++; continue; }
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, canon);
  console.log(`wrote ${rel}`);
}
if (check && drift) {
  console.error(`FAIL: ${drift} installer-check copy/copies do not match ${CANON}, so a desk build would ship a check that is not the canonical one - run node tools/release/sync-installer-check.mjs with no --check to rewrite them`);
  process.exit(1);
}
if (check) console.log('all installer-check copies match the canonical file');
