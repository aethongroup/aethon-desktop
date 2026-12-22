#!/usr/bin/env node
/* Assert that the DEPLOYED worker's prompt names every invariant name the repo holds.
 *
 * Why this exists: on 11 December the fill translated product names - 205 values in 71 LUCID packs
 * carried "Code Canvas" as كود كانفس and worse - because the worker's prompt carried its own shorter
 * list while the sweep checked the repo's longer one. The tree then held two lists that were supposed
 * to be one. Fixing the tree does not prove the Worker that answers every product's build was given
 * the fixed prompt, and the Worker's /health deliberately says only ok:true, so the deployed script
 * is the only thing that can answer for it.
 *
 * So this reads the script Cloudflare is actually serving, takes the array the prompt interpolates,
 * and holds it to the repo's list. It names what is missing rather than reporting a count: a prompt
 * that names 24 while the repo holds 25 must not pass, and a count alone cannot tell the difference.
 *
 * Usage:
 *   node tools/translation-worker/assert-deployed-names.mjs --file <deployed script>
 *   node tools/translation-worker/assert-deployed-names.mjs --selftest
 *
 * --selftest proves the check can fail on this run: it takes the tree's own worker.js, drops a name
 * from the array in memory, and fails loudly if the comparison does not notice. A check that has only
 * ever passed is a check nobody has seen work.
 *
 * Exit codes: 0 the deployed prompt names every name; 1 a name is missing (a real defect);
 * 3 the script could not be read as a prompt at all (COULD-NOT-RUN, never a pass).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const file = arg('file');
/* Resolved against this file, not the shell's working directory: a check that only works when run
   from the repo root is a check that fails for the wrong reason the first time somebody runs it
   from elsewhere. */
const repoPath = arg('repo', fileURLToPath(new URL('../release/i18n-invariant-tokens.json', import.meta.url)));
const selftest = (IS_PROGRAM && process.argv.includes('--selftest'));

const repo = JSON.parse(readFileSync(repoPath, 'utf8'));
const expected = [...(repo.tokens || []), ...(repo.product_names || [])];
if (expected.length === 0) { console.error(`COULD-NOT-RUN: ${repoPath} lists no invariant names, so there is nothing to assert`); process.exit(3); }

/* The names the deployed prompt carries. Two shapes are read, because the prompt has been both:
   an array literal the prompt interpolates (today), and a list written inline inside the prompt
   sentence (before 11 December). Whichever is found, the prompt has to actually use it. */
function readNames(script) {
  const arr = script.match(/INVARIANT_NAMES\s*=\s*\[([\s\S]*?)\]/);
  const inline = script.match(/product and brand names \(([\s\S]*?)\)/);
  const usesArray = /product and brand names \("?\s*\+\s*KEEP_AS_WRITTEN/.test(script) || /KEEP_AS_WRITTEN\s*=/.test(script);
  const clean = (s) => s
    .replace(/["'`+\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (arr && usesArray) return { names: clean(arr[1]), how: 'the INVARIANT_NAMES array the prompt interpolates' };
  /* A short result here is an interpolation (`" + SOMETHING + "`), not a list, so it must not be
     read as "the prompt names one product" - that would report a renamed constant as a real defect
     in the wrong place. Only a real list is taken from the sentence. */
  const inlineList = inline ? clean(inline[1]) : [];
  if (inlineList.length >= 5) return { names: inlineList, how: 'the list written inline in the prompt sentence' };
  /* A bundle step is free to rename a top-level constant, so the last resort is the shape: an array
     of string literals that carries the name this whole check exists for. It is still the deployed
     bytes, and it still has to name every invariant name to pass. */
  const arrays = [...script.matchAll(/\[((?:\s*"[^"\n]*"\s*,?)+)\]/g)]
    .map((m) => clean(m[1]))
    .filter((a) => a.length >= 5 && a.includes('Code Canvas'));
  if (arrays.length) {
    const longest = arrays.sort((a, b) => b.length - a.length)[0];
    return { names: longest, how: 'the longest string array in the deployed bundle (the constant was renamed)' };
  }
  return null;
}

function compare(listed, want) {
  const have = new Set(listed);
  const missing = want.filter((n) => !have.has(n));
  const extra = listed.filter((n) => !want.includes(n));
  return { missing, extra };
}

if (selftest) {
  /* The source to doctor is a flag: the worker's source lives in aethongroup/prism from 2026-12-14, and
     the deploy checks it out at a pin into pinned/. Defaulting to a copy beside this file would make the
     self-test prove something about a tree that is not the one being deployed. */
  const srcPath = arg('source', fileURLToPath(new URL('./worker.js', import.meta.url)));
  const script = readFileSync(srcPath, 'utf8');
  const read = readNames(script);
  if (!read) { console.error('COULD-NOT-RUN: ' + srcPath + ' could not be read as a prompt, so the self-test proves nothing'); process.exit(3); }
  const doctored = read.names.slice(0, -1);
  const dropped = read.names[read.names.length - 1];
  const { missing } = compare(doctored, expected);
  if (missing.length === 1 && missing[0] === dropped) {
    console.log(`self-test ok: with "${dropped}" dropped, the check reports exactly that one name missing`);
    process.exit(0);
  }
  console.error(`FAIL: the self-test dropped "${dropped}" and the check reported ${missing.length} missing name(s) [${missing.join(', ')}]. A check that cannot see a doctored list cannot see a real one.`);
  process.exit(1);
}

if (!file) { console.error('usage: assert-deployed-names.mjs --file <deployed script> | --selftest'); process.exit(2); }
const script = readFileSync(file, 'utf8');
const read = readNames(script);
if (!read) {
  console.error('COULD-NOT-RUN: the deployed script carries no name list this can read, so what the Worker was told cannot be established. A prompt that moved or was renamed is exactly the case this check exists for, so this is not a pass.');
  process.exit(3);
}

const { missing, extra } = compare(read.names, expected);
console.log(`deployed prompt: ${read.names.length} name(s), read from ${read.how}; repo: ${expected.length} invariant name(s)`);
if (extra.length) console.log(`also named, not in the repo list (platform terms the prompt keeps Latin on purpose): ${extra.join(', ')}`);

/* The two names that were protected by the prompt and absent from the repo's list until 11 December.
   Asserted by name, because the whole reason this check exists is that a name nobody listed went
   unprotected while every count still looked right. */
for (const n of ['AETHON', 'OMNIVERSE']) {
  if (!read.names.includes(n)) console.log(`MISSING BY NAME: ${n}`);
}

if (missing.length) {
  console.error(`FAIL: the deployed prompt does not name ${missing.length} of the ${expected.length} invariant name(s) the repo holds:`);
  for (const n of missing) console.error(`  - ${n}`);
  console.error('The Worker that answers every product build was given a prompt that cannot protect these.');
  process.exit(1);
}

console.log(`PASS: the deployed prompt names all ${expected.length} invariant name(s), AETHON and OMNIVERSE among them`);
