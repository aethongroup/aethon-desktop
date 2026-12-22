#!/usr/bin/env node
// Does the NSIS build in this folder define a hook twice, or use a command the pinned NSIS does not have?
//
// Two failures on 12 December 2026, both of which reached a CI runner and cost a build each:
//   - build/installer.nsh and build/installer-check.nsh both defined !macro customInit, so makensis said
//     "!macro: macro named customInit already exists" and the IDENT payload could not compile at all;
//   - the fix for it used !ifmacronotdef, which NSIS 3.0.4.1 (the version electron-builder pins) does not
//     have: "Invalid command: !ifmacronotdef".
// Neither is a judgement call about the installer, so neither needs a runner to find. This reads the files
// the build will include and refuses before the build starts.
//
// Usage: node tools/release/nsis-macro-check.mjs <build-dir>        (for example sentrix-desk-src/build)
//        node tools/release/nsis-macro-check.mjs --self-test
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

// Commands NSIS 3.0.4.1 does not have. A line that starts with one of these is a build that cannot compile.
const UNSUPPORTED = ['!ifmacronotdef'];

export function check(buildDir) {
  const problems = [];
  const files = [];
  const defined = new Set();
  const seen = new Set();
  const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return null; } };

  // The interpreter follows the order NSIS does: an include is processed where it appears, so a macro defined
  // after the include line is not defined when the include is read. Counting definitions without that order,
  // and without the !ifmacrodef branches, flags the conditional hook as a duplicate when it is not one.
  const run = (file) => {
    const abs = resolve(file);
    if (seen.has(abs)) return;
    const text = read(abs);
    if (text == null) return;
    seen.add(abs);
    files.push(abs);
    const conds = [];
    const active = () => conds.every((c) => c.on);
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      const at = `${abs}:${i + 1}`;
      let m;
      if ((m = l.match(/^!include\s+"([^"]+)"/i))) { if (active()) run(join(dirname(abs), m[1])); continue; }
      if ((m = l.match(/^!ifmacrodef\s+([A-Za-z_][\w]*)/i))) { conds.push({ on: defined.has(m[1]) }); continue; }
      if (/^!ifmacronotdef/i.test(l)) { problems.push(`${at}: !ifmacronotdef is not a command in the NSIS electron-builder pins (3.0.4.1)`); conds.push({ on: false }); continue; }
      if (/^!else\b/i.test(l)) { if (conds.length) conds[conds.length - 1].on = !conds[conds.length - 1].on; continue; }
      if (/^!endif\b/i.test(l)) { conds.pop(); continue; }
      if ((m = l.match(/^!macro\s+([A-Za-z_][\w]*)\s*$/i))) { if (active()) { defined.add(m[1]); problems.push(`DEF:${m[1]}:${at}`); } continue; }
      for (const cmd of UNSUPPORTED) if (l.toLowerCase().startsWith(cmd)) problems.push(`${at}: ${cmd} is not a command in the NSIS electron-builder pins (3.0.4.1)`);
    }
  };

  const entry = join(buildDir, 'installer.nsh');
  if (!existsSync(entry)) return { ok: false, problems: [`no installer.nsh in ${buildDir}, so there is nothing for electron-builder to include`], files: [], defs: [] };

  // include order, so walk line by line rather than reading each file whole
  const walk = (file) => run(file);
  walk(entry);

  const defs = [];
  const kept = [];
  for (const p of problems) {
    const m = p.match(/^DEF:([^:]+):(.*)$/);
    if (m) defs.push({ name: m[1], where: m[2] }); else kept.push(p);
  }
  const byName = new Map();
  for (const d of defs) { if (!byName.has(d.name)) byName.set(d.name, []); byName.get(d.name).push(d.where); }
  for (const [name, where] of byName) if (where.length > 1) kept.push(`!macro ${name} is defined ${where.length} times (${where.join(', ')}); makensis refuses a duplicate macro name`);
  return { ok: kept.length === 0, problems: kept, files, defs };
}

function selfTest() {
  let bad = 0;
  const say = (n, ok, d) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? '  :: ' + d : ''}`); if (!ok) bad++; };
  const dir = mkdtempSync(join(tmpdir(), 'nsismac-'));
  const mk = (name, text) => { const p = join(dir, name); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); return p; };

  // green: one hook, included once, with the conditional NSIS does have
  const a = mk('good/build/installer.nsh', '!macro customInit\n!macroend\n!include "installer-check.nsh"\n');
  mk('good/build/installer-check.nsh', '!macro datumInstallerCheck\n!macroend\n!ifmacrodef customInit\n!else\n!macro customInit\n  !insertmacro datumInstallerCheck\n!macroend\n!endif\n');
  let r = check(dirname(a));
  say('one hook defined once, reached through one include, passes', r.ok, r.problems.join(' | '));

  // red: the defect of 12 December, two definitions of the same hook
  const b = mk('dup/build/installer.nsh', '!macro customInit\n!macroend\n!include "installer-check.nsh"\n');
  mk('dup/build/installer-check.nsh', '!macro customInit\n!macroend\n');
  r = check(dirname(b));
  say('a hook defined twice fails and names both places', !r.ok && r.problems.some((p) => p.includes('defined 2 times')), r.problems.join(' | '));

  // red: the command that cost the second build
  const c = mk('cmd/build/installer.nsh', '!ifmacronotdef customInit\n!endif\n');
  r = check(dirname(c));
  say('!ifmacronotdef fails, because the pinned NSIS has no such command', !r.ok && r.problems.some((p) => p.includes('!ifmacronotdef')), r.problems.join(' | '));

  // red: nothing to include at all is a failure, not a pass
  const d = mk('empty/.keep', '');
  r = check(dirname(d));
  say('a folder with no installer.nsh fails rather than passing silently', !r.ok, r.problems.join(' | '));

  console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
  process.exit(bad ? 1 : 0);
}

if ((IS_PROGRAM && process.argv[2] === '--self-test')) selfTest();
else {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node tools/release/nsis-macro-check.mjs <build-dir> | --self-test'); process.exit(2); }
  const r = check(dir);
  console.log(`files read: ${r.files.length}, macros defined: ${r.defs.length}`);
  for (const p of r.problems) console.log('FAIL ' + p);
  if (r.ok) console.log(`OK: ${dir} compiles as far as a duplicate hook or a missing command can tell`);
  process.exit(r.ok ? 0 : 1);
}
