#!/usr/bin/env node
/**
 * lint-workflow-input-limits: refuse a workflow GitHub would refuse.
 *
 * MEASURED 2026-12-27: desktop-release.yml went from 25 to 26 workflow_dispatch inputs in commit 61223b8 and GitHub
 * stopped loading the file entirely - "you may only define up to 25 inputs for a workflow_dispatch event", invalid
 * workflow file at line 1, no desktop release dispatchable through the workflow every product is meant to migrate onto.
 * Nothing we had could see it: PyYAML loads the file happily, the duplicate-key lint reports zero duplicates, and the
 * file is valid YAML. The platform's own limit is the only thing that was violated, so this lint is the only kind that
 * could have caught it.
 *
 * Two counts, and they are not the same fact:
 *   workflow_dispatch inputs  - the platform limit is 25 and it is enforced: a 26th input makes the file invalid.
 *   workflow_call inputs      - desktop-release.yml carried 33 and then 34 while loading and running, so whatever the
 *                               documented ceiling is, 34 is not over it. This lint reports the count and does not fail
 *                               on it, because a limit nobody has seen enforced is a guess, and a lint built on a guess
 *                               trains people to ignore it.
 *
 * Usage: node tools/ci/lint-workflow-input-limits.mjs [--self-test] [dir]
 */
import { readFileSync, readdirSync, existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DISPATCH_LIMIT = 25;

function countInputs(text, trigger) {
  // Deliberately a text reader, not a YAML loader: the whole point is to catch a file the loader accepts.
  const lines = text.split('\n');
  const start = lines.findIndex((l) => new RegExp(`^  ${trigger}:\\s*$`).test(l));
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^  [A-Za-z_][\w-]*:\s*$/.test(lines[i])) { end = i; break; }
  }
  const block = lines.slice(start, end);
  const ins = block.findIndex((l) => /^\s{4}inputs:\s*$/.test(l));
  if (ins === -1) return 0;
  let n = 0;
  for (let i = ins + 1; i < block.length; i += 1) {
    const l = block[i];
    if (/^\s{4}\S/.test(l)) break;
    if (/^\s{6}[A-Za-z_][\w-]*:\s*$/.test(l)) n += 1;
  }
  return n;
}

function checkFile(path) {
  const text = readFileSync(path, 'utf8');
  const dispatch = countInputs(text, 'workflow_dispatch');
  const call = countInputs(text, 'workflow_call');
  const findings = [];
  if (dispatch !== null && dispatch > DISPATCH_LIMIT) {
    findings.push({ kind: 'TOO-MANY-DISPATCH-INPUTS', text: `${path}: ${dispatch} workflow_dispatch inputs; the platform refuses a file with more than ${DISPATCH_LIMIT}, so GitHub will not load this workflow at all. Nothing in it can be dispatched until one is removed or moved to workflow_call.` });
  }
  return { dispatch, call, findings };
}

function selfTest() {
  let bad = 0;
  const mk = (n, trigger) => {
    const head = trigger === 'workflow_dispatch' ? 'on:\n  workflow_dispatch:\n    inputs:\n' : 'on:\n  workflow_call:\n    inputs:\n';
    let s = head;
    for (let i = 0; i < n; i += 1) s += `      in_${i}:\n        description: x\n        type: string\n`;
    return s + 'jobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: true\n';
  };
  const dir = '/tmp/lint-inputs-selftest';
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const cases = [
    ['25 dispatch inputs is accepted', 'a.yml', mk(25, 'workflow_dispatch'), 0],
    ['26 dispatch inputs is refused', 'b.yml', mk(26, 'workflow_dispatch'), 1],
    ['34 call inputs is reported and not refused', 'c.yml', mk(34, 'workflow_call'), 0],
  ];
  for (const [name, file, text, want] of cases) {
    writeFileSync(join(dir, file), text);
    const { findings, dispatch, call } = checkFile(join(dir, file));
    const got = findings.length;
    if (got === want) console.log(`ok   ${name} (dispatch=${dispatch} call=${call})`);
    else { console.log(`FAIL ${name}: wanted ${want} finding(s), got ${got}`); bad += 1; }
  }
  rmSync(dir, { recursive: true, force: true });
  console.log(`lint-workflow-input-limits self-test: ${3 - bad} of 3 cases behaved`);
  return bad === 0 ? 0 : 1;
}

if (process.argv.includes('--self-test')) process.exit(selfTest());

const root = process.argv[2] || '.github/workflows';
if (!existsSync(root)) { console.error(`FAIL: ${root} is not there, so no workflow was read`); process.exit(1); }
let failed = 0;
let worstDispatch = 0;
for (const f of readdirSync(root).filter((x) => x.endsWith('.yml') || x.endsWith('.yaml'))) {
  const { dispatch, findings } = checkFile(join(root, f));
  if (dispatch !== null && dispatch > worstDispatch) worstDispatch = dispatch;
  for (const x of findings) { console.error(`FAIL: ${x.text}`); failed += 1; }
}
console.log(`workflow input limits: ${readdirSync(root).filter((x) => /\.ya?ml$/.test(x)).length} file(s) read, largest workflow_dispatch block ${worstDispatch} of ${DISPATCH_LIMIT}, ${failed} finding(s)`);
process.exit(failed === 0 ? 0 : 1);
