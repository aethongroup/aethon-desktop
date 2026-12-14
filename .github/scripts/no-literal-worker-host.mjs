#!/usr/bin/env node
// One fact, one place - and the two checks that keep the fix from becoming a new silent failure.
//
// Until 2026-12-11 the download Worker's host was typed into workflow files: 57 places, seven of them
// in dl-worker-deploy.yml beside sixteen datum-dl addresses. A host copied into fifteen files is a
// host that drifts, the same shape as the EON labels.
//
// Moving it to a repository variable fixes that and introduces a second failure mode: an unset
// variable is an empty string, and a URL built on an empty host fails like a network problem rather
// than a configuration one. So this lint checks three things, not one:
//
//   A. the literal host appears nowhere under .github/ (except this file, which names it to forbid it)
//   B. a workflow that reads a shimmed datum-dl path references vars.DL_WORKER_HOST - otherwise the
//      change reached one half of the file and not the other
//   C. a workflow that references vars.DL_WORKER_HOST refuses to run when it is empty, with a guard
//      that names the variable
//
// Usage: node .github/scripts/no-literal-worker-host.mjs [repo-root]
// Exit 1 listing every violation, by check.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const HOST = 'aethon-dl.aethongroup.workers.dev';
const VAR = 'DL_WORKER_HOST';
const root = process.argv[2] || '.';
const ALLOW = new Set(['.github/scripts/no-literal-worker-host.mjs']);
const SCAN = ['.github/workflows', '.github/actions', '.github/scripts'];

const READS_SHIM = /datum-dl\.pages\.dev\/(version|sha256)\//;
const USES_VAR = new RegExp(`vars\\.${VAR}|\\$\\{?${VAR}`);
const GUARD = new RegExp(`\\$\\{${VAR}:\\?|-z "?\\$\\{?${VAR}`);

// A step does not have to test ${VAR} by name: the common shape assigns it to a step env name and tests
// that, which is the value the script actually uses. On 2026-12-14 check C read five workflows as
// unguarded - eon-android-build, almahdy-android, cortex-android-build, forge-android, prism-build-mac -
// and all five had the guard, three lines below the assignment:
//     FEED_ROUTE_BASE: ${{ vars.DL_WORKER_HOST }}
//     ...
//     if [ -z "${FEED_ROUTE_BASE:-}" ]; then
//       echo "COULD-NOT-RUN: ..." ; exit 3
//     fi
// A check that only recognises one spelling of a guard reports the other spelling as an absent guard, and
// a finding that is not true is worse than no finding: it spends the lane's time and teaches it to edit
// the checker. So the guard is read as a property - some name carries vars.DL_WORKER_HOST, and that name
// is tested for empty and the step leaves non-zero - whichever way it is spelled.
function aliasGuards(text) {
  const names = new Set();
  const assigned = new RegExp('([A-Za-z_][A-Za-z0-9_]*)\\s*[:=]\\s*\\$\\{\\{\\s*vars\\.' + VAR + '\\s*\\}\\}', 'g');
  for (const m of text.matchAll(assigned)) names.add(m[1]);
  const bare = new RegExp('\\$\\{\\{\\s*vars\\.' + VAR + '\\s*\\}\\}', 'g');
  for (const m of text.matchAll(bare)) {
    // same-line shell assignment: NAME="${{ vars.DL_WORKER_HOST }}"
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    const shell = before.match(/([A-Za-z_][A-Za-z0-9_]*)=\"?$/);
    if (shell) names.add(shell[1]);
  }
  for (const name of names) {
    const test = new RegExp('-z\\s+\"?\\$\\{?' + name + '[:\\-]', 'g');
    for (const t of text.matchAll(test)) {
      const after = text.slice(t.index, t.index + 600);
      if (/\bexit\s+[1-9]/.test(after)) return true;
    }
  }
  return false;
}

const violations = { A: [], B: [], C: [] };
function walk(dir) {
  let entries;
  try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (!/\.(ya?ml|sh|mjs|js|py)$/.test(name)) continue;
    const rel = relative(root, p).replaceAll('\\', '/');
    if (ALLOW.has(rel)) continue;
    const text = readFileSync(p, 'utf8');
    text.split('\n').forEach((line, i) => {
      if (line.includes(HOST)) violations.A.push(`${rel}:${i + 1}`);
    });
    if (READS_SHIM.test(text) && !USES_VAR.test(text)) violations.B.push(rel);
    if (USES_VAR.test(text) && !GUARD.test(text) && !aliasGuards(text)) violations.C.push(rel);
  }
}
for (const d of SCAN) walk(join(root, d));

// The debt file. A finding written here is named on every run and does not fail it; a finding that is
// not here fails it, by name. An entry whose finding has gone is an error, so the file can only shrink:
// the commit that fixes a finding takes its line out. This is what lets the workflow say "something new
// broke" - a red on every run is the same as no check, which is the shape this lint exists to remove.
const DEBT_FILE = join(root, 'tools', 'ci', 'worker-host-debt.txt');
let debt;
try {
  debt = readFileSync(DEBT_FILE, 'utf8').split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
} catch {
  console.error(`COULD-NOT-RUN: ${DEBT_FILE} could not be read, so which findings are known debt is unknown`);
  process.exit(3);
}
const debtKey = (check, id) => `${check} ${id}`;
const known = new Set(debt);
const found = new Set([
  ...violations.A.map((h) => debtKey('A', h)),
  ...violations.B.map((f) => debtKey('B', f)),
  ...violations.C.map((f) => debtKey('C', f)),
]);
const stale = debt.filter((d) => !found.has(d));
const fresh = [...found].filter((f) => !known.has(f));
const carried = [...found].filter((f) => known.has(f));

if (carried.length) {
  console.log(`known debt (${carried.length}), named and not failing this run - tools/ci/worker-host-debt.txt:`);
  for (const c of carried) console.log('   ' + c);
}
if (stale.length) {
  console.error(`FAIL: ${stale.length} debt entr${stale.length === 1 ? 'y names a finding that is gone' : 'ies name findings that are gone'}, so the list would stop shrinking. Take ${stale.length === 1 ? 'it' : 'them'} out in the commit that fixed ${stale.length === 1 ? 'it' : 'them'}:`);
  for (const s of stale) console.error('   ' + s);
}

const total = fresh.length;
if (!total && !stale.length) {
  console.log(`clean: no literal ${HOST} outside the debt, every shim reader uses ${VAR}, every user of ${VAR} refuses to run when it is empty`);
  process.exit(0);
}
if (stale.length) process.exit(1);
if (!total) process.exit(0);
const byCheck = { A: [], B: [], C: [] };
for (const f of fresh) { const [c, ...rest] = f.split(' '); byCheck[c].push(rest.join(' ')); }
Object.assign(violations, byCheck);
if (violations.A.length) {
  console.error(`A. NEW: literal ${HOST} in ${violations.A.length} place(s) - it belongs in ${VAR} (add it to tools/ci/worker-host-debt.txt only if it is someone else's debt and you have told them):`);
  for (const h of violations.A) console.error('   ' + h);
}
if (violations.B.length) {
  console.error(`B. NEW: reads a shimmed datum-dl path but never references vars.${VAR}:`);
  for (const f of violations.B) console.error('   ' + f);
}
if (violations.C.length) {
  console.error(`C. NEW: uses ${VAR} without refusing to run when it is empty:`);
  for (const f of violations.C) console.error('   ' + f);
}
/* The annotation is what a person sees without opening the log. On 2026-12-14 this lint reddened a run
   whose summary said only "Process completed with exit code 1" - it had named the file, in stderr, in a
   log nobody opened. A red that names nothing teaches everyone to skim, and by the third appearance they
   start treating the workflow as noisy rather than the tree as broken. Each finding is emitted as an error
   annotation too, capped, with the remainder counted rather than dropped. */
const annotations = [];
for (const h of violations.A) annotations.push(`literal ${HOST} - ${h}`);
for (const f of violations.B) annotations.push(`reads a shimmed datum-dl path without vars.${VAR} - ${f}`);
for (const c of violations.C) annotations.push(`uses ${VAR} without refusing an empty value - ${c}`);
for (const st of stale) annotations.push(`debt entry names a finding that is gone - ${st}`);
for (const a of annotations.slice(0, 10)) console.log(`::error title=no-literal-worker-host::${a}`);
if (annotations.length > 10) console.log(`::error title=no-literal-worker-host::and ${annotations.length - 10} more, in the log`);
process.exit(1);
