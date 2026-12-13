#!/usr/bin/env node
/* build-refusal-fixture.mjs - turn a copy of lucid-web into the copy where no provider can answer.

   Why this exists as a script and not as a line of sed in the workflow:
   the first version replaced every model name with the same string, and the deploy log of the broken copy
   carried "Duplicate key "no-such-model-for-probe" in object literal". The probe still passed, because a
   duplicate key still points at a model that does not exist - but a gate that warns about its own fixture
   is a gate whose log people stop reading, and this project has already paid for that once.

   The three changes, each asserted, so a copy that is only partly broken cannot produce a pass:
     1. every model name the worker can call -> a name that does not exist, numbered so no two collapse
        into one key. Derived from the shape of the names, so a model added later is broken here too.
     2. the API key -> the empty string, so no chain can answer on a key that happens to be bound.
     3. the daily-limit gate -> an unlimited count. That gate answers 503 BEFORE any provider is reached,
        and it fails closed when the counter cannot be read, which a preview alias cannot do. Run
        49083226355 measured exactly that: 503 "limit_unavailable" in both languages, no x-lucid-build,
        the provider path never entered. The worker's fail-closed rule is correct and is not touched
        here - only this throwaway copy steps past it, so the probe reaches the refusal it is about.

   With --marker <id> it also stamps that id into the CORS headers the worker sends, so a probe can tell
   "this copy's worker answered" from "something else answered and looked like a refusal". Run 49091992191
   graded a surface that answered HTML, and a probe cannot know that without a marker only the copy can
   produce.

   Exit 0: all changes applied. Exit 1: a change did not apply (the fixture is not what this probe needs).
   Exit 3: the file does not look like the worker at all (nothing was measured).

   --self-test runs every refusal above against planted input and the clean case that must pass, through
   this file's own entry point, so each exit code is the product's and not a re-implementation. A refusal
   nobody has watched fire is a refusal that may not work: the cases are listed in selfTest() below. */

import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const KEY_LINE = "const geminiKey = (env) => '';";
const GATE_ORIGINAL = 'if (!env || !env.LUCID_DB) return { unavailable: true };';
const GATE_NEUTRAL = 'return { used: 0, limit: 1000000 };';

function looksLikeWorker(src) {
  return src.includes('x-lucid-build') && src.includes('checkLimit');
}

/* The whole mutation, pure: source in, source out, with every problem collected rather than thrown, so the
   self-test can plant one fault at a time and name what it saw. */
function mutate(src, marker) {
  const problems = [];
  let n = 0;
  const fake = () => `no-such-model-for-probe-${++n}`;
  let out = src
    .replace(/gemini-[a-z0-9][0-9a-z._-]*/g, fake)
    .replace(/@cf\/[A-Za-z0-9./_-]+/g, fake);
  if (n < 1) problems.push('no model name was replaced, so this copy can still answer');

  const beforeKey = out;
  out = out.replace(/const geminiKey = \(env\) =>[^;]*;/, KEY_LINE);
  if (out === beforeKey) problems.push("the API key was not forced empty (pattern 'const geminiKey = (env) =>' not found)");

  const gate = new RegExp(GATE_ORIGINAL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!gate.test(out)) problems.push('the daily-limit gate was not found, so it could not be stepped past');
  out = out.replace(gate, GATE_NEUTRAL);

  /* The marker: a header only this copy's worker can send, carrying the run that made it. The probe
     refuses to grade without it, because "x-lucid-build is null" is the same reading whether the refusal
     path failed or no worker answered at all. */
  if (marker) {
    const before = out;
    out = out.replace(/const CORS = \{/, `const CORS = { 'x-lucid-probe': '${String(marker).replace(/'/g, '')}',`);
    if (out === before) problems.push('the CORS headers were not found, so the probe marker could not be stamped');
    else if (!out.includes("'x-lucid-probe'")) problems.push('the probe marker was not stamped');
    out = out.replace(/'access-control-expose-headers': '([^']*)'/, "'access-control-expose-headers': '$1, x-lucid-probe'");
  }

  /* A duplicate key would still break every provider, but it warns in the deploy log. Check it here
     rather than discovering it in a run. */
  const keys = [...out.matchAll(/^\s*'([^']*no-such-model-for-probe[^']*)':/gm)].map((m) => m[1]);
  const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
  if (dupes.length) problems.push(`the replacement produced duplicate model keys: ${[...new Set(dupes)].join(', ')}`);

  return { out, problems, replaced: n };
}

function transform(path, marker) {
  if (!path) {
    console.error('usage: build-refusal-fixture.mjs <path to _worker.js>');
    return 3;
  }
  let src;
  try {
    src = readFileSync(path, 'utf8');
  } catch (e) {
    console.error(`could not read ${path}: ${e.message}`);
    return 3;
  }
  if (!looksLikeWorker(src)) {
    console.error(`FAIL: ${path} does not look like LUCID's worker (no x-lucid-build / checkLimit) - nothing was measured`);
    return 3;
  }
  const { out, problems, replaced } = mutate(src, marker);
  if (problems.length) {
    for (const p of problems) console.error(`FAIL: ${p}`);
    return 1;
  }
  writeFileSync(path, out);
  console.log(`fixture: ${replaced} model name(s) replaced with numbered names that do not exist`);
  console.log('fixture: API key forced empty');
  console.log('fixture: daily-limit gate stepped past in this copy only (the worker keeps failing closed)');
  if (marker) console.log(`fixture: probe marker stamped into the worker's headers: ${marker}`);
  return 0;
}

/* A worker the fixture can fully transform: both provider name shapes, the key line, the limit gate. */
const CLEAN_WORKER = `const CORS = { 'access-control-expose-headers': 'x-lucid-build' };
const MODELS = {
  'gemini-2.5-flash': 'gemini-2.5-flash',
  'gemini-2.5-pro': 'gemini-2.5-pro',
  'cf': '@cf/meta/llama-3.1-8b-instruct'
};
${KEY_LINE.replace("''", 'env.GEMINI_KEY')}
async function checkLimit(req, env) {
  if (!env || !env.LUCID_DB) return { unavailable: true };
  return { used: 1, limit: 40 };
}
`;

function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'refusal-fixture-selftest-'));
  let checks = 0;
  let failed = 0;

  const run = (args) => spawnSync(process.execPath, [process.argv[1], ...args], { encoding: 'utf8' });
  const write = (name, text) => {
    const p = join(dir, name);
    writeFileSync(p, text);
    return p;
  };
  const expect = (label, res, code, fragment) => {
    checks++;
    const got = res.status;
    const said = `${res.stdout || ''}${res.stderr || ''}`;
    if (got !== code || (fragment && !said.includes(fragment))) {
      failed++;
      console.error(`self-test: FAIL ${label} - expected exit ${code}${fragment ? ` and "${fragment}"` : ''}, got exit ${got} saying ${JSON.stringify(said.trim().slice(0, 200))}`);
    } else {
      console.log(`self-test: ok ${label} -> exit ${code}`);
    }
  };

  try {
    /* Each refusal, fired on input planted for it. */
    expect('no argument is a refusal, not a crash', run([]), 3, 'usage:');
    expect('an unreadable path is a refusal', run([join(dir, 'does-not-exist.js')]), 3, 'could not read');

    const notWorker = write('not-worker.js', 'const x = 1;\n');
    expect('a file that is not the worker is refused, and says nothing was measured',
      run([notWorker]), 3, 'does not look like LUCID');
    if (readFileSync(notWorker, 'utf8') !== 'const x = 1;\n') {
      failed++; checks++;
      console.error('self-test: FAIL the refused file was written to - a refusal must not touch its input');
    }

    const noModels = write('no-models.js', CLEAN_WORKER.replace(/gemini-[a-z0-9.-]*/g, 'model').replace(/@cf\/[A-Za-z0-9./_-]+/g, 'cfmodel'));
    expect('a worker with no model name to replace is refused', run([noModels]), 1, 'no model name was replaced');

    const noKey = write('no-key.js', CLEAN_WORKER.replace(/const geminiKey = \(env\) =>[^;]*;/, 'const keyOf = (env) => env.GEMINI_KEY;'));
    expect('a worker whose key line moved is refused', run([noKey]), 1, 'API key was not forced empty');

    const noGate = write('no-gate.js', CLEAN_WORKER.replace(GATE_ORIGINAL, 'return { used: 1, limit: 40 };'));
    expect('a worker with no limit gate is refused, so the copy cannot silently keep failing closed',
      run([noGate]), 1, 'daily-limit gate was not found');

    const dupe = write('dupe.js', CLEAN_WORKER + "const PRE = {\n  'no-such-model-for-probe-1': 'x'\n};\n");
    expect('a replacement that collides with an existing probe key is refused, so the deploy log cannot warn',
      run([dupe]), 1, 'duplicate model keys');

    /* And the clean case: the same fixture, same file, must pass - and must actually have changed the file. */
    const clean = write('clean.js', CLEAN_WORKER);
    const res = run([clean]);
    expect('a clean worker passes', res, 0, 'model name(s) replaced with numbered names');
    checks++;
    const after = readFileSync(clean, 'utf8');
    const applied = after.includes(KEY_LINE)
      && after.includes(GATE_NEUTRAL)
      && !after.includes(GATE_ORIGINAL)
      && after.includes('no-such-model-for-probe-1')
      && !/gemini-|@cf\//.test(after);
    if (!applied) {
      failed++;
      console.error('self-test: FAIL the passing case did not change the file into the copy this probe needs');
    } else {
      console.log('self-test: ok the passing case left the three changes in the file and no real model name');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  if (failed) {
    console.error(`self-test: ${failed} of ${checks} check(s) failed`);
    return 1;
  }
  console.log(`self-test: ${checks} checks passed`);
  return 0;
}

const argv = process.argv.slice(2);
if (argv.includes('--self-test')) {
  process.exit(selfTest());
}
const markerAt = argv.indexOf('--marker');
const marker = markerAt > -1 ? String(argv[markerAt + 1] || '') : (process.env.PROBE_MARKER || '');
process.exit(transform(argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--marker'), marker));
