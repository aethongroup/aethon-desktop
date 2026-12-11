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
    if (USES_VAR.test(text) && !GUARD.test(text)) violations.C.push(rel);
  }
}
for (const d of SCAN) walk(join(root, d));

const total = violations.A.length + violations.B.length + violations.C.length;
if (!total) {
  console.log(`clean: no literal ${HOST}, every shim reader uses ${VAR}, every user of ${VAR} refuses to run when it is empty`);
  process.exit(0);
}
if (violations.A.length) {
  console.error(`A. literal ${HOST} in ${violations.A.length} place(s) - it belongs in ${VAR}:`);
  for (const h of violations.A) console.error('   ' + h);
}
if (violations.B.length) {
  console.error(`B. reads a shimmed datum-dl path but never references vars.${VAR}:`);
  for (const f of violations.B) console.error('   ' + f);
}
if (violations.C.length) {
  console.error(`C. uses ${VAR} without refusing to run when it is empty:`);
  for (const f of violations.C) console.error('   ' + f);
}
process.exit(1);
