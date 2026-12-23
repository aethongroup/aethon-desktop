#!/usr/bin/env node
// Every installer spawn in this repository, and whether it is allowed to exist.
//
// Why this exists (2026-12-21): a bare spawn - spawn(dest) with no arguments - opens the NSIS installer's own
// window and waits for a person to click through it. That is what FORGE's proof measured: the installer's command
// line carried no arguments, its window title was "FORGE Setup ", and the version never moved (run 50824751163).
// The same defect was found three times in one day in three shells: CORTEX (9f2e934), FORGE (099c20c) and IDENT
// (93b8513). A fourth copy then turned up that nothing shipped: cortex/site-src/desk-src/updater.cjs, labelled
// UPDATE_PRODUCT 'omniverse', bare, waiting for someone to pack it into a build.
//
// So this check holds two rules:
//
//   1. Only a shipping shell may contain an installer spawn at all. A copy of an updater that no build packs is
//      a defect waiting for a build to pick it up; delete it or ship it, do not leave it.
//   2. A shipping shell that hands an installer over must say what it hands it, unless the installer needs
//      nothing. The rule is per product - "does its installer need the switch" - not "does it spawn bare".
//      PRISM is the counter-example that keeps this honest: prism/desk-src/main.js spawns the installer with an
//      empty argument list and PRISM 1.0.147 -> 1.0.149 is PROVEN with it, so its installer installs silently by
//      default. "Fixing" PRISM would change a proven path.
//
// A shell that adds a spawn for a new product is a one-line change to SHIPPING below, with the reason in the
// entry. A shell that spawns an installer and is not in SHIPPING fails here.
//
// Run: node tools/ci/check-installer-spawns.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = process.cwd();

// The shells that ship an installer handoff. args: what the shell must pass, or [] for a product whose installer
// needs nothing, with the evidence for that claim.
const SHIPPING = {
  'cortex/desk-src/updater.cjs': { args: [], handoff: String.raw`applyWindowsUpdate\s*\(`, note: 'CORTEX hands the install to the shared apply-update module, which writes /wait and /S and starts the app again itself' },
  // FORGE used a spawn of its own until 2026-12-21, and 1.0.54 -> 1.0.55 proved why that is not enough: the
  // installer started, the app quit 1.2 s later, and the old build was removed with nothing installed in its
  // place. It now hands the install to the same module CORTEX uses, so it is found by that call.
  'forge-desk-src/main.js': { args: [], handoff: String.raw`applyWindowsUpdate\s*\(`, note: 'FORGE hands the install to the shared apply-update module, which pauses until this process is gone, runs the installer with /wait and /S, and starts the app again' },
  'sentrix-desk-src/updater.js': { args: [], handoff: String.raw`applyWindowsUpdate\s*\(`, note: 'IDENT hands the install to the shared apply-update module, which waits for this process to exit, runs /wait and /S, records the installer exit code and starts the app itself' },
  'lucid-desk-src/main.js': { args: [], handoff: String.raw`applyWindowsUpdate\s*\(`, note: 'LUCID hands the install to the shared apply-update module, which waits for this process to go, runs the installer with /wait and /S, records the exit code and starts the app again itself - the same call FORGE and CORTEX make. Until 2026-12-23 this entry allowed a bare spawn of the installer with /S --updated, and the note said the fix was in 1.10.107 onward; run 51348483946 installed 1.10.140 and the app never came back, so the allowance was the defect' },
  // PRISM's handoff is its own launcher, which spawns the installer with no arguments. It is not a bare spawn
  // that was overlooked: PRISM 1.0.147 -> 1.0.149 is PROVEN with it, so its installer installs silently by
  // default, and naming a switch would change a proven path.
  // The hub shell hands the installer to a generated apply-update.cmd - start "" /wait "<installer>" /S, then it
  // starts the app itself - and runs that through cmd.exe. Its installer call is not a spawn of an installer
  // variable, so the handoff is found by the cmd.exe spawn and the switch is asserted below, in the script the
  // shell writes. This is the shape the per-product shells are being measured against.
  'tools/desktop/shell/main.js': { args: [], handoff: String.raw`spawn\('cmd\.exe'`, note: 'the hub waits for the installer and relaunches the app itself; its /S lives in the generated apply-update.cmd' },
  'prism/desk-src/main.js': { args: [], handoff: String.raw`launchDetached\s*\(\s*dest\s*\)`, note: 'PRISM 1.0.147 -> 1.0.149 is proven with an empty argument list: this installer installs silently by default' },
};

// Directories that are not source: dependencies, version control, and build output.
const SKIP = new Set(['node_modules', '.git', 'dist', 'out', 'release', 'public', 'app', 'build']);

// The variables a shell holds an installer path in. A spawn of anything else (an app binary, a shell, a script)
// is not an installer handoff and is not this check's business.
const INSTALLER_VARS = ['dest', 'installer', 'setup', 'installerPath'];

// Files that talk about installer spawns without performing one.
const NOT_A_SHELL = new Set(['tools/ci/check-installer-spawns.mjs']);

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) { walk(p, out); continue; }
    if (/\.(js|cjs|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

const files = walk(ROOT, []);
const spawnRe = new RegExp(String.raw`\bspawn\s*\(\s*(${INSTALLER_VARS.join('|')})\s*(?:,\s*\[([^\]]*)\])?`, 'g');

const problems = [];
const found = [];

for (const file of files) {
  const rel = relative(ROOT, file).split(sep).join('/');
  if (NOT_A_SHELL.has(rel)) continue;
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { continue; }
  if (!text.includes('spawn(') && !text.includes('launchDetached(')) continue;

  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    spawnRe.lastIndex = 0;
    let m;
    while ((m = spawnRe.exec(lines[i])) !== null) {
      const argsRaw = m[2];
      const args = argsRaw === undefined ? null : argsRaw.split(',').map((a) => a.trim()).filter(Boolean);
      found.push({ rel, line: i + 1, args, via: 'spawn' });
    }
  }
  // A shell whose handoff is its own launcher is found by the launcher's call, not by a spawn of an installer
  // variable: the spawn inside the launcher takes whatever path it is handed.
  const handoffRe = SHIPPING[rel] && SHIPPING[rel].handoff ? new RegExp(SHIPPING[rel].handoff) : null;
  if (handoffRe) {
    for (let i = 0; i < lines.length; i++) {
      if (handoffRe.test(lines[i]) && !/function\s+launchDetached/.test(lines[i])) {
        found.push({ rel, line: i + 1, args: [], via: 'launcher' });
      }
    }
  }
}

const seen = new Set();
for (const hit of found) {
  seen.add(hit.rel);
  const rule = SHIPPING[hit.rel];
  if (!rule) {
    problems.push(`${hit.rel}:${hit.line} hands an installer over, and this file is not a shipping shell - a tree that no build packs must not contain an installer spawn at all. Delete the copy, or add the file to SHIPPING with the reason if it does ship.`);
    continue;
  }
  if (hit.via === 'launcher') continue;
  const args = hit.args === null ? [] : hit.args;
  const want = rule.args;
  const same = args.length === want.length && want.every((a, idx) => args[idx] === `'${a}'` || args[idx] === `"${a}"`);
  if (!same) {
    const shown = args.length ? args.join(', ') : 'no arguments';
    const wanted = want.length ? want.map((a) => `'${a}'`).join(', ') : 'no arguments';
    problems.push(`${hit.rel}:${hit.line} hands the installer ${shown}, and this shell is expected to pass ${wanted} - ${rule.note}`);
  }
}

// Vendored copies of the shared module must be byte-identical to the source of truth, or "one module" is five
// copies again with a nicer name.
{
  const source = join(ROOT, 'tools/desktop/shared/apply-update.cjs');
  const copies = ['cortex/desk-src/apply-update.cjs', 'forge-desk-src/apply-update.cjs', 'sentrix-desk-src/apply-update.cjs', 'lucid-desk-src/apply-update.cjs', 'ferry/desktop/apply-update.cjs'];
  let want = null;
  try { want = readFileSync(source); } catch { problems.push('tools/desktop/shared/apply-update.cjs is missing: it is the source of truth for every shell that hands an install over.'); }
  if (want) {
    const text = want.toString('utf8');
    if (!/\/wait/.test(text)) problems.push('tools/desktop/shared/apply-update.cjs does not wait for the installer (/wait is missing): the app can start over a half-replaced install.');
    if (!/\/S/.test(text)) problems.push('tools/desktop/shared/apply-update.cjs does not pass /S: the installer would open its own window and wait for a person.');
    for (const rel of copies) {
      try {
        const got = readFileSync(join(ROOT, rel));
        if (!got.equals(want)) problems.push(`${rel} has drifted from tools/desktop/shared/apply-update.cjs. Copy the source of truth over it; do not edit the copy.`);
      } catch { problems.push(`${rel} is missing, and its shell requires it - the app would fail to start its update path.`); }
    }
  }
}

// The download is one module for the same reason the handoff is, and it was two copies disagreeing that made
// 2026-12-23's failed download leave nothing in the app's own log but the word "downloading". The copies must be
// byte-identical, and the source must keep the two things that make a failure visible at all: a deadline on the
// socket, and the stop written through the caller's log.
{
  const source = join(ROOT, 'tools/desktop/shared/download-installer.cjs');
  const copies = ['tools/desktop/shell/download-installer.cjs', 'ferry/desktop/download-installer.cjs'];
  let want = null;
  try { want = readFileSync(source); } catch { problems.push('tools/desktop/shared/download-installer.cjs is missing: it is the source of truth for every shell that downloads an installer.'); }
  if (want) {
    const text = want.toString('utf8');
    if (!/timeout:\s*idleTimeoutMs/.test(text)) problems.push('tools/desktop/shared/download-installer.cjs sets no idle deadline on the download: a socket that stops delivering would leave a person on "Downloading..." with nothing to read.');
    if (!/log\('the download stopped after '/.test(text)) problems.push("tools/desktop/shared/download-installer.cjs does not write a stopped download to the caller's log: the reason would exist only in a console a packaged app does not have.");
    for (const rel of copies) {
      try {
        const got = readFileSync(join(ROOT, rel));
        if (!got.equals(want)) problems.push(`${rel} has drifted from tools/desktop/shared/download-installer.cjs. Copy the source of truth over it; do not edit the copy.`);
      } catch { problems.push(`${rel} is missing, and the shell requires it - the app would fail to start its update path.`); }
    }
  }
}

// The hub's switch is in the script it writes, not in the spawn's argument list, so it is asserted on the text
// that builds the script: `start "" /wait "<installer>" /S` followed by a start of the app.
{
  const hub = join(ROOT, 'tools/desktop/shell/main.js');
  try {
    const text = readFileSync(hub, 'utf8');
    const waits = /\/wait/.test(text);
    const silent = /q\(dest\)\s*\+\s*'\s*\/S'/.test(text) || /\+ ' \/S'/.test(text);
    if (!waits) problems.push('tools/desktop/shell/main.js writes an installer command with no /wait: it would fire the installer and start the app over a half-replaced install.');
    if (!silent) problems.push("tools/desktop/shell/main.js writes an installer command without /S: the installer would open its own window and wait for a person.");
  } catch { /* the hub shell is not in this checkout */ }
}

for (const rel of Object.keys(SHIPPING)) {
  if (!seen.has(rel)) {
    problems.push(`${rel} is listed as a shipping shell but no installer handoff was found in it. If the shell moved, update this check; if the spawn was removed, remove the entry.`);
  }
}

for (const hit of found) {
  const args = hit.args === null ? 'no argument list' : (hit.args.length ? hit.args.join(', ') : 'no arguments');
  console.log(`  ${hit.rel}:${hit.line}  ${hit.via === 'launcher' ? 'handoff found by its own call, installer spawn uses ' : 'spawn('}${args}${hit.via === 'launcher' ? '' : ')'}`);
}

if (problems.length) {
  console.log(`\nFAIL: ${problems.length} installer handoff(s) are not allowed as they stand:`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log(`\nPASS: ${found.length} installer handoff(s), each in a shipping shell and each passing what its installer needs`);
