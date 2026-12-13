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

   Exit 0: all three applied. Exit 1: a change did not apply (the fixture is not what this probe needs).
   Exit 3: the file does not look like the worker at all (nothing was measured). */

import { readFileSync, writeFileSync } from 'node:fs';

const path = process.argv[2];
if (!path) {
  console.error('usage: build-refusal-fixture.mjs <path to _worker.js>');
  process.exit(3);
}

let src;
try {
  src = readFileSync(path, 'utf8');
} catch (e) {
  console.error(`could not read ${path}: ${e.message}`);
  process.exit(3);
}

/* Nothing was measured unless the file is the worker this fixture is written for. */
if (!src.includes('x-lucid-build') || !src.includes('checkLimit')) {
  console.error(`FAIL: ${path} does not look like LUCID's worker (no x-lucid-build / checkLimit) - nothing was measured`);
  process.exit(3);
}

const problems = [];

/* 1. Model names. Both provider shapes the worker uses: gemini-* and @cf/<model>. */
let n = 0;
const fake = () => `no-such-model-for-probe-${++n}`;
let models = src
  .replace(/gemini-[a-z0-9][0-9a-z._-]*/g, fake)
  .replace(/@cf\/[A-Za-z0-9./_-]+/g, fake);
if (n < 1) problems.push('no model name was replaced, so this copy can still answer');

/* 2. The key. */
const before = models;
models = models.replace(/const geminiKey = \(env\) =>[^;]*;/, "const geminiKey = (env) => '';");
if (models === before) problems.push("the API key was not forced empty (pattern 'const geminiKey = (env) =>' not found)");

/* 3. The limit gate. */
const gate = /if \(!env \|\| !env\.LUCID_DB\) return \{ unavailable: true \};/;
if (!gate.test(models)) problems.push('the daily-limit gate was not found, so it could not be stepped past');
models = models.replace(gate, 'return { used: 0, limit: 1000000 };');

if (problems.length) {
  for (const p of problems) console.error(`FAIL: ${p}`);
  process.exit(1);
}

/* A duplicate key would still break every provider, but it warns in the deploy log. Check it here
   rather than discovering it in a run. */
const keys = [...models.matchAll(/^\s*'([^']*no-such-model-for-probe[^']*)':/gm)].map(m => m[1]);
const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
if (dupes.length) {
  console.error(`FAIL: the replacement produced duplicate model keys: ${[...new Set(dupes)].join(', ')}`);
  process.exit(1);
}

writeFileSync(path, models);
console.log(`fixture: ${n} model name(s) replaced with numbered names that do not exist`);
console.log("fixture: API key forced empty");
console.log('fixture: daily-limit gate stepped past in this copy only (the worker keeps failing closed)');
