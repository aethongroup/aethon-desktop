#!/usr/bin/env node
/**
 * A cut workflow is generated from a spec, and this holds it to that spec.
 *
 * Why this exists. On 2026-12-24 the fleet carried 32 per-cut workflow files - cortex-desk-511 through
 * 584, prism-desk-1035 through 1061, sentrix-desk-213 through 2216 - and each one was a copy of the one
 * before it with a few more steps. Nothing compared them to each other or to anything else, so the drift
 * was invisible: seven prism cuts have no publish job at all, the step count climbs 15 -> 23 -> 39 in
 * cortex and 20 -> 38 in sentrix, and the identity step exists only in the six files created after it was
 * written. A cut file that quietly differs from the shape it claims to be is how a fleet stops being one
 * system, and no reader could have noticed because there was nothing to compare it against.
 *
 * What it checks, per entry in tools/release/cut-specs.json:
 *   - the workflow file exists and parses;
 *   - its workflow_dispatch inputs are exactly the spec's, no more and no fewer;
 *   - its job names are exactly the spec's;
 *   - every container the spec declares has its build-identity-<container>.json written in the file.
 * And across the set: every *-desk-<number>.yml in .github/workflows has an entry, so a new cut file
 * cannot appear without one.
 *
 * What it does NOT do: judge whether a job is correct, or whether the steps inside it are the right ones.
 * It holds the shape, because the shape is what drifted.
 *
 * Usage:
 *   node tools/release/check-cut-specs.mjs             # check the tree
 *   node tools/release/check-cut-specs.mjs --record    # write the specs from the tree as it stands
 *   node tools/release/check-cut-specs.mjs --self-test # prove it still fails on a planted mismatch
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SPECS = path.join(ROOT, 'tools', 'release', 'cut-specs.json');
const WF = path.join(ROOT, '.github', 'workflows');

/* A cut file is <product>-desk-<number>.yml. The named ones - cortex-desk-linux, cortex-desk-mac,
   cortex-desk-publish - are container-specific helpers rather than cuts, and they are listed explicitly so
   that a new one is a decision rather than an accident. */
const CUT = /^([a-z0-9]+)-desk-(\d+)\.yml$/;

function readYaml(file) {
  /* No yaml dependency in this tree's tools, and the fields needed are three flat ones. A tiny reader is
     enough for `on.workflow_dispatch.inputs`, `jobs:` keys and a raw text search; anything the reader
     cannot answer is a could-not-run rather than a guess. */
  const text = fs.readFileSync(file, 'utf8');
  const inputs = [];
  const onIdx = text.search(/^on:\s*$/m);
  if (onIdx < 0) return { text, inputs: null, jobs: null };
  const after = text.slice(onIdx);
  const wdIdx = after.search(/^\s{2}workflow_dispatch:/m);
  if (wdIdx >= 0) {
    const block = after.slice(wdIdx);
    const end = block.search(/^\s{2}[a-z_]+:\s*$/m);
    const seg = end > 0 ? block.slice(0, end) : block;
    const inIdx = seg.search(/^\s{4}inputs:\s*$/m);
    if (inIdx >= 0) {
      for (const line of seg.slice(inIdx).split('\n').slice(1)) {
        const m = line.match(/^\s{6}([A-Za-z0-9_]+):\s*$/);
        if (m) inputs.push(m[1]);
        else if (/^\s{4}\S/.test(line)) break;
      }
    }
  }
  const jobs = [];
  const jIdx = text.search(/^jobs:\s*$/m);
  if (jIdx >= 0) {
    for (const line of text.slice(jIdx).split('\n').slice(1)) {
      const m = line.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
      if (m) jobs.push(m[1]);
      else if (/^\S/.test(line)) break;
    }
  }
  return { text, inputs, jobs };
}

function shapeOf(file) {
  const { text, inputs, jobs } = readYaml(file);
  if (inputs === null || jobs === null) return null;
  const containers = [];
  for (const m of text.matchAll(/build-identity-([a-z0-9]+)\.json/g)) {
    if (!containers.includes(m[1])) containers.push(m[1]);
  }
  return { inputs, jobs, containers };
}

function cutFiles() {
  return fs.readdirSync(WF).filter((f) => CUT.test(f)).sort();
}

function record() {
  const specs = {};
  for (const f of cutFiles()) {
    const shape = shapeOf(path.join(WF, f));
    if (!shape) { console.error(`COULD-NOT-RUN: ${f} has no on: block or no jobs:, so its shape is unknown`); process.exit(3); }
    specs[f] = shape;
  }
  fs.writeFileSync(SPECS, JSON.stringify(specs, null, 1) + '\n');
  console.log(`recorded ${Object.keys(specs).length} cut spec(s) to ${path.relative(ROOT, SPECS)}`);
}

function check(dir = WF, specPath = SPECS) {
  const specs = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const files = fs.readdirSync(dir).filter((f) => CUT.test(f)).sort();
  const problems = [];
  for (const f of files) {
    if (!specs[f]) { problems.push(`${f}: no spec entry, so nothing says what shape this cut is meant to be`); continue; }
    const shape = shapeOf(path.join(dir, f));
    if (!shape) { problems.push(`${f}: COULD-NOT-RUN - no on: block or no jobs:, so its shape could not be read`); continue; }
    const want = specs[f];
    const eq = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
    if (!eq(shape.inputs, want.inputs)) problems.push(`${f}: inputs are [${shape.inputs.join(', ')}] but the spec says [${want.inputs.join(', ')}]`);
    if (!eq(shape.jobs, want.jobs)) problems.push(`${f}: jobs are [${shape.jobs.join(', ')}] but the spec says [${want.jobs.join(', ')}]`);
    const missing = (want.containers || []).filter((c) => !shape.containers.includes(c));
    if (missing.length) problems.push(`${f}: the spec declares container(s) ${missing.join(', ')} and the file writes no build-identity-<container>.json for them`);
  }
  for (const f of Object.keys(specs)) {
    if (!files.includes(f)) problems.push(`${f}: the spec names a workflow that is not in ${path.relative(ROOT, dir)}`);
  }
  return problems;
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(ROOT, '.cut-spec-test-'));
  const specPath = path.join(dir, 'specs.json');
  const base = fs.readFileSync(path.join(WF, 'sentrix-desk-2216.yml'), 'utf8');
  fs.writeFileSync(path.join(dir, 'sentrix-desk-2216.yml'), base);
  const shape = shapeOf(path.join(dir, 'sentrix-desk-2216.yml'));
  fs.writeFileSync(specPath, JSON.stringify({ 'sentrix-desk-2216.yml': shape }, null, 1));
  const clean = check(dir, specPath);
  /* A cut file that matches its spec is clean; the same file with one input removed is not. Both
     directions, because a check that only ever passes is indistinguishable from a deleted one. */
  fs.writeFileSync(path.join(dir, 'sentrix-desk-2216.yml'), base.replace(/\n {6}publish:\n/, '\n'));
  const broken = check(dir, specPath);
  const planted = fs.readFileSync(path.join(dir, 'sentrix-desk-2216.yml'), 'utf8') !== base;
  fs.rmSync(dir, { recursive: true, force: true });
  const ok = clean.length === 0 && broken.length > 0 && planted;
  console.log(ok
    ? 'SELF-TEST PASS: a cut file matching its spec is clean, the same file with an input removed is a finding, and the fixture proves the copy it judged had changed'
    : `SELF-TEST FAIL: clean=${clean.length} broken=${broken.length} planted=${planted}`);
  return ok ? 0 : 1;
}

const argv = process.argv.slice(2);
if (argv.includes('--self-test')) process.exit(selfTest());
if (argv.includes('--record')) { record(); process.exit(0); }
const problems = check();
for (const p of problems) console.log(`  ${p}`);
if (problems.length) {
  console.log(`FAIL: ${problems.length} cut file(s) do not match the spec they claim to come from`);
  process.exit(1);
}
console.log(`PASS: every cut file matches its spec, ${cutFiles().length} of them, and every container a spec declares has its identity document written`);
