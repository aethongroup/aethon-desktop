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
 * Two kinds of entry, and the difference is the point:
 *   blessed  - the shape as it stands today. Honest about the drift, and it blocks nobody: the file may not
 *              drift FURTHER, but it is not asked to change.
 *   intended - the shape the cut should have. The file is a finding until it matches.
 * Every entry starts blessed, which is a record rather than a judgement. As the generator lands, a family at a
 * time converts to intended and the check then goes red on the files that disagree - one family's work rather
 * than 28 at once. That is the ratchet, and it only ratchets if a kind cannot quietly change: a blessed entry
 * flipping to intended, or the reverse, is a finding unless the commit that does it says so in the message as
 * `cut-spec-kind: <workflow> <old>-><new>`. Without that, the first lane in a hurry loosens it by editing one
 * word.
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

function check(dir = WF, specPath = SPECS, opts = {}) {
  const specs = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const files = fs.readdirSync(dir).filter((f) => CUT.test(f)).sort();
  const problems = [];
  for (const f of files) {
    if (!specs[f]) { problems.push(`${f}: no spec entry, so nothing says what shape this cut is meant to be`); continue; }
    const shape = shapeOf(path.join(dir, f));
    if (!shape) { problems.push(`${f}: COULD-NOT-RUN - no on: block or no jobs:, so its shape could not be read`); continue; }
    const want = specs[f];
    const eq = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
    const kind = want.kind || 'blessed';
    if (kind !== 'blessed' && kind !== 'intended') problems.push(`${f}: kind is "${kind}", and a spec entry is either blessed or intended - an unrecognised kind would be read as whichever the check happened to prefer`);
    const because = kind === 'intended' ? 'the spec says this cut SHOULD be' : 'the recorded shape is';
    if (!eq(shape.inputs, want.inputs)) problems.push(`${f}: inputs are [${shape.inputs.join(', ')}] but ${because} [${want.inputs.join(', ')}]`);
    if (!eq(shape.jobs, want.jobs)) problems.push(`${f}: jobs are [${shape.jobs.join(', ')}] but ${because} [${want.jobs.join(', ')}]`);
    const missing = (want.containers || []).filter((c) => !shape.containers.includes(c));
    if (missing.length) problems.push(`${f}: ${because === 'the recorded shape is' ? 'the recorded shape declares' : 'the spec declares'} container(s) ${missing.join(', ')} and the file writes no build-identity-<container>.json for them`);
  }
  for (const f of Object.keys(specs)) {
    if (!files.includes(f)) problems.push(`${f}: the spec names a workflow that is not in ${path.relative(ROOT, dir)}`);
  }
  problems.push(...kindFlips(specPath, specs, opts.prev || null, opts.message || null));
  return problems;
}

/* A KIND THAT CAN CHANGE SILENTLY IS NOT A RATCHET. Read the spec as the last commit left it and compare the
   kinds: a flip is a finding unless this commit's message carries `cut-spec-kind: <workflow> <old>-><new>`.
   No git, or no earlier version of the file, is COULD-NOT-RUN rather than a pass - a check that cannot see the
   previous kind cannot say the kind did not move. */
function kindFlips(specPath, specs, prevOverride = null, messageOverride = null) {
  const rel = path.relative(ROOT, specPath);
  if (prevOverride) return flipFindings(prevOverride, specs, messageOverride || '', rel);
  let prevRaw = null, message = '';
  try {
    prevRaw = execFileSync('git', ['-C', ROOT, 'show', `HEAD:${rel}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    message = execFileSync('git', ['-C', ROOT, 'log', '-1', '--format=%B'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return [`${rel}: COULD-NOT-RUN - the previous version of the spec could not be read from git, so a change of kind could not be checked`];
  }
  let prev;
  try { prev = JSON.parse(prevRaw); } catch { return [`${rel}: COULD-NOT-RUN - the previous version of the spec is not JSON, so a change of kind could not be checked`]; }
  return flipFindings(prev, specs, message, rel);
}

function flipFindings(prev, specs, message, rel) {
  const out = [];
  for (const f of Object.keys(specs)) {
    const was = (prev[f] && prev[f].kind) || 'blessed';
    const now = specs[f].kind || 'blessed';
    if (was === now) continue;
    const token = `cut-spec-kind: ${f} ${was}->${now}`;
    if (!message.includes(token)) out.push(`${f}: kind moved ${was} -> ${now} and this commit does not say so. Put "${token}" in the commit message, so the ratchet cannot be loosened by editing one word.`);
  }
  return out;
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(ROOT, '.cut-spec-test-'));
  const specPath = path.join(dir, 'specs.json');
  const base = fs.readFileSync(path.join(WF, 'sentrix-desk-2216.yml'), 'utf8');
  fs.writeFileSync(path.join(dir, 'sentrix-desk-2216.yml'), base);
  const shape = shapeOf(path.join(dir, 'sentrix-desk-2216.yml'));
  fs.writeFileSync(specPath, JSON.stringify({ 'sentrix-desk-2216.yml': shape }, null, 1));
  const clean = check(dir, specPath, { prev: { 'sentrix-desk-2216.yml': shape }, message: '' });
  /* The ratchet, both ways: a kind flip without the token is a finding, and the same flip with the token in
     the commit message is not. */
  const flipped = { ...shape, kind: 'intended' };
  const flipSilent = flipFindings({ 'sentrix-desk-2216.yml': shape }, { 'sentrix-desk-2216.yml': flipped }, '', 'x');
  const flipSaid = flipFindings({ 'sentrix-desk-2216.yml': shape }, { 'sentrix-desk-2216.yml': flipped },
    'cut-spec-kind: sentrix-desk-2216.yml blessed->intended', 'x');
  const ratchetOk = flipSilent.length === 1 && flipSaid.length === 0;
  /* A cut file that matches its spec is clean; the same file with one input removed is not. Both
     directions, because a check that only ever passes is indistinguishable from a deleted one. */
  fs.writeFileSync(path.join(dir, 'sentrix-desk-2216.yml'), base.replace(/\n {6}publish:\n/, '\n'));
  const broken = check(dir, specPath, { prev: { 'sentrix-desk-2216.yml': shape }, message: '' });
  const planted = fs.readFileSync(path.join(dir, 'sentrix-desk-2216.yml'), 'utf8') !== base;
  fs.rmSync(dir, { recursive: true, force: true });
  const ok = clean.length === 0 && broken.length > 0 && planted && ratchetOk;
  console.log(ok
    ? 'SELF-TEST PASS: a cut file matching its spec is clean; the same file with an input removed is a finding; the fixture proves the copy it judged had changed; a kind flip without the token is a finding and the same flip with the token is not'
    : `SELF-TEST FAIL: clean=${clean.length} broken=${broken.length} planted=${planted} ratchet=${ratchetOk}`);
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
