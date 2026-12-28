#!/usr/bin/env node
// Every release workflow that reports a build lease has to satisfy four things, and the four are the
// ones a reader of the diff cannot check by eye across twenty-odd files:
//
//   1. its job carries `id-token: write`, or the writer's OIDC request is refused and the lease is
//      never reported (a hook that is silently inert);
//   2. that job's permissions still carry everything the workflow granted at the top, because a
//      job-level `permissions:` block REPLACES the workflow-level one - adding id-token the wrong way
//      removes `contents: write` from a release job;
//   3. its guard matches the type of the input it names: a boolean input compared to the string
//      'true' is false forever, so the step never runs, and a workflow with no `publish` input at all
//      must not be guarding on one;
//   4. it names its product, its platforms, a version (in env or resolved in the run block), and it
//      stops the lease in an `always()` step, because a lease that is never finished shows "still
//      building" until it expires.
//
// This exists because the first landing of these hooks was checked by reading a truncated file list:
// the list showed sixteen workflows, the patch carried twenty-three, and two of the seven that were
// not read use a boolean input and a workflow with no publish input at all. Both turned out to be
// correct - and the claim in that commit was still wrong, because nothing had checked them. A claim
// about twenty-odd files is worth a script or it is worth nothing.
//
//   node tools/release/check-build-status-hooks.mjs [--self-test]
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = '.github/workflows';
const BEGIN = 'Record this public build as in progress';
const FINISH = "Stop this job's build status lease";

// A YAML reader small enough to be sure of it: these workflows are two-space indented block maps and
// lists, and the only structures read here are job -> permissions/steps/if/env and the dispatch inputs.
// Anything it cannot read is a FAILURE, never a skip.
export function parse(text) {
  const lines = text.split('\n');
  const inputs = {};       // name -> type
  const jobs = {};         // name -> {permissions, steps:[{name,if,env,run}]}
  let topPermissions = null;
  let section = null, job = null, step = null, inInputs = false, inputName = null;

  const indent = (l) => l.length - l.trimStart().length;
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const ind = indent(line);
    const t = line.trim();

    if (ind === 0) {
      section = t.endsWith(':') ? t.slice(0, -1) : null;
      job = null; step = null; inInputs = false; inputName = null;
      if (section === 'permissions') topPermissions = {};
      continue;
    }
    if (section === 'permissions' && ind >= 2) {
      const m = t.match(/^([\w-]+):\s*(\S+)$/);
      if (m) topPermissions[m[1]] = m[2].replace(/['"]/g, '');
      continue;
    }
    if (section !== 'on' && section !== 'true') { /* the key parses as boolean true for `on` */ }
    // dispatch inputs
    if ((section === 'on' || section === 'true') && /^\s{4}inputs:\s*$/.test(line)) { inInputs = true; continue; }
    if (inInputs) {
      const mi = line.match(/^\s{6}([A-Za-z0-9_-]+):\s*$/);
      if (mi) { inputName = mi[1]; inputs[inputName] = inputs[inputName] || {}; continue; }
      const mt = line.match(/^\s{8}type:\s*(\S+)\s*$/);
      if (mt && inputName) { inputs[inputName].type = mt[1].replace(/['"]/g, ''); continue; }
      if (ind <= 4) inInputs = false;
    }
    if (section !== 'jobs') continue;

    const mj = line.match(/^\s{2}([A-Za-z0-9_-]+):\s*$/);
    if (mj) { job = mj[1]; jobs[job] = { permissions: null, steps: [] }; step = null; continue; }
    if (!job) continue;

    if (/^\s{4}permissions:\s*$/.test(line)) { jobs[job].permissions = {}; continue; }
    if (jobs[job].permissions && ind === 6) {
      const m = t.match(/^([\w-]+):\s*(\S+)$/);
      if (m) { jobs[job].permissions[m[1]] = m[2].replace(/['"]/g, ''); continue; }
    }
    const ms = line.match(/^\s{6}-\s+name:\s*(.+?)\s*$/);
    if (ms) { step = { name: ms[1].replace(/^['"]|['"]$/g, ''), if: null, env: {}, run: '', inRun: false }; jobs[job].steps.push(step); continue; }
    if (!step) continue;
    const mif = line.match(/^\s{8}if:\s*(.+?)\s*$/);
    if (mif) { step.if = mif[1].replace(/^['"]|['"]$/g, ''); continue; }
    // env keys sit at ten spaces under a step's `env:`; the step's NAME says nothing about whether it
    // carries them, which is how the first version of this file read zero DATUM_BUILD_* values and
    // reported every correct hook as broken.
    const me = line.match(/^\s{10}([A-Z_][A-Z0-9_]*):\s*(.+?)\s*$/);
    if (me) { step.env[me[1]] = me[2].replace(/^['"]|['"]$/g, ''); }
    /* A ONE-LINE run IS STILL A run. This read the body from the lines AFTER `run:` and threw away whatever sat on
       the `run:` line itself, so `run: DATUM_BUILD_PRODUCT=x node ...` came back as an empty body and the hook it
       carries was reported missing. Measured 2026-12-28: the rooms lane's fix was correct and this check told them
       it was wrong - a check that cannot look, reporting a verdict, which is the shape this file exists to stop.
       The inline text is the first line of the body; a bare `run:` opens a block as before. */
    const inline = line.match(/^\s{8}run:\s*(.*)$/);
    if (inline) {
      const rest = inline[1].trim();
      step.run = rest && !/^[|>][-+]?$/.test(rest) ? rest + '\n' : '';
      step.inRun = true;
      continue;
    }
    if (step.inRun) { step.run += line + '\n'; continue; }
  }
  return { inputs, jobs, topPermissions };
}

export function check(text) {
  const { inputs, jobs, topPermissions } = parse(text);
  const problems = [];
  let hooks = 0;
  const publishType = inputs.publish?.type || null;
  for (const [name, job] of Object.entries(jobs)) {
    const begin = job.steps.find((s) => s.name === BEGIN);
    if (!begin) continue;
    hooks += 1;
    if (!job.permissions || job.permissions['id-token'] !== 'write') {
      problems.push(`${name}: the job reports a build lease without id-token: write`);
    } else if (topPermissions) {
      for (const [scope, level] of Object.entries(topPermissions)) {
        if (level && job.permissions[scope] !== level) {
          problems.push(`${name}: the job's permissions drop ${scope}: ${level} that the workflow grants`);
        }
      }
    }
    const guard = begin.if || '';
    if (/inputs\.publish\s*==\s*'true'/.test(guard) && publishType === 'boolean') {
      problems.push(`${name}: guards a boolean publish input with == 'true', which is false forever`);
    }
    if (/inputs\.publish/.test(guard) && publishType === null) {
      problems.push(`${name}: guards on inputs.publish, but this workflow declares no publish input`);
    }
    if (!begin.env.DATUM_BUILD_PRODUCT || !begin.env.DATUM_BUILD_PLATFORMS) {
      problems.push(`${name}: the begin step does not name DATUM_BUILD_PRODUCT and DATUM_BUILD_PLATFORMS`);
    }
    if (!begin.env.DATUM_BUILD_VERSION && !/DATUM_BUILD_VERSION=/.test(begin.run || '')) {
      problems.push(`${name}: the begin step never sets DATUM_BUILD_VERSION, so the writer refuses the cut`);
    }
    const finish = job.steps.find((s) => s.name === FINISH);
    if (!finish) problems.push(`${name}: no finish step, so the lease would only end by expiry`);
    else if (!/always\(\)/.test(finish.if || '')) problems.push(`${name}: the finish step does not run under always()`);
  }
  return { hooks, problems };
}

function selfTest() {
  const good = `on:
  workflow_dispatch:
    inputs:
      publish:
        type: boolean
permissions:
  contents: write
jobs:
  build:
    permissions:
      id-token: write
      contents: write
    steps:
      - name: Record this public build as in progress
        if: \${{ inputs.publish }}
        env:
          DATUM_BUILD_PRODUCT: x
          DATUM_BUILD_PLATFORMS: android
          DATUM_BUILD_VERSION: 1.2.3
      - name: Stop this job's build status lease
        if: \${{ always() }}
`;
  const cases = [
    ['a correct hook passes', good, 0],
    ['a boolean publish compared to the string is caught', good.replace("if: ${{ inputs.publish }}", "if: ${{ inputs.publish == 'true' }}"), 1],
    ['a dropped contents scope is caught', good.replace('      id-token: write\n      contents: write', '      id-token: write'), 1],
    ['a missing id-token is caught', good.replace('      id-token: write\n', ''), 1],
    ['a begin step with no version is caught', good.replace('          DATUM_BUILD_VERSION: 1.2.3\n', ''), 1],
    ['a finish step without always() is caught', good.replace("if: ${{ always() }}", "if: ${{ success() }}"), 1],
    ['no finish step at all is caught', good.replace(/      - name: Stop this job's build status lease[\s\S]*$/, ''), 1],
    /* THE SAME HOOK, WRITTEN AS A ONE-LINER. A step whose run: carries its command on the same line is as valid as
       a block, and this reader used to drop that text - so a correct fix written inline was reported as a missing
       hook. Both shapes must read the same, in both directions: the one-liner passes here, and the same one-liner
       with its hook removed is still caught. */
    ['a one-line run carrying the version passes', good
      .replace('          DATUM_BUILD_VERSION: 1.2.3\n', '')
      .replace('      - name: Record this public build as in progress',
        '      - name: Record this public build as in progress\n        run: DATUM_BUILD_VERSION=1.2.3 node tools/release/build-status.mjs begin'), 0],
    ['a one-line run with no version anywhere is still caught', good
      .replace('          DATUM_BUILD_VERSION: 1.2.3\n', '')
      .replace('      - name: Record this public build as in progress',
        '      - name: Record this public build as in progress\n        run: echo nothing here'), 1],
  ];
  let failed = 0;
  for (const [label, text, want] of cases) {
    const { problems } = check(text);
    const got = problems.length ? 1 : 0;
    const ok = got === want;
    if (!ok) failed += 1;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label} (want ${want}, got ${got})${problems.length ? ': ' + problems[0] : ''}`);
  }
  console.log(`self-test: ${cases.length - failed}/${cases.length} case(s)`);
  return failed ? 1 : 0;
}

if (process.argv.includes('--self-test')) process.exit(selfTest());

let total = 0, bad = 0;
for (const f of readdirSync(DIR).filter((n) => n.endsWith('.yml'))) {
  const text = readFileSync(join(DIR, f), 'utf8');
  if (!text.includes(BEGIN)) continue;
  const { hooks, problems } = check(text);
  total += hooks;
  if (problems.length) { bad += problems.length; for (const p of problems) console.log(`FAIL ${f}: ${p}`); }
}
console.log(`${total} build-status hook(s) checked across the workflows that carry one; ${bad} problem(s)`);
process.exit(bad ? 1 : 0);
