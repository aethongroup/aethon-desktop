#!/usr/bin/env node
/* A step that re-exits a gate's code without the adapter loses the sentence that says why.
 *
 * The contract is 0 pass, 1 the answer is wrong, 3 could not measure, 4 not applicable. GitHub's runner knows only
 * "non-zero is red", so tools/release/gate-exit.sh is the one place that translates a code into a conclusion - and it
 * carries the gate's own line into the annotation, because a 3 and a 1 are two different jobs for whoever fixes it.
 *
 * Measured 2026-12-18 on IDENT's desk run 50270386211: the version step left with exit 3 and the annotation carried
 * only the number, so the lane read "the version disagrees" when the truth was "the tree's number could not be read".
 * That step did not go through the adapter at all, and it is not the only one.
 *
 * So: a step that captures a gate's code (`|| rc=$?`) and re-exits it must either call gate-exit.sh, or print a
 * COULD-NOT-RUN sentence of its own. tools/ci/gate-exit-unadopted.json names the steps that do neither today; the list
 * may only shrink, and a step that leaves it must leave it in the commit that converted it.
 *
 * usage: node tools/ci/lint-gate-exit-adapter.mjs [--self-test]
 * exit: 0 nothing new | 1 a step propagates a code and is in neither list | 3 could not run
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
const MODE_ARGV = process.argv.slice(2);
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
{
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const HERE = new URL('.', import.meta.url).pathname;
const WF = join(HERE, '..', '..', '.github', 'workflows');
const DECL = join(HERE, 'gate-exit-unadopted.json');

const CAPTURES = /\|\|\s*rc=\$\?/;
const REEXITS = /exit\s+"?\$\{?rc\}?"?/;

/* A minimal reader for the shape we care about: steps are `- name:` blocks with a `run: |` body. Parsing YAML here
   would need a dependency the hygiene image does not carry, and this only has to find a pattern, not understand a
   workflow. */
export function steps(text) {
  const out = [];
  const lines = text.split('\n');
  let name = null;
  let body = null;
  let indent = 0;
  for (const line of lines) {
    const m = /^(\s*)- name:\s*(.*)$/.exec(line);
    if (m) { if (body !== null) out.push({ name, body: body.join('\n') }); name = m[2].replace(/^['"]|['"]$/g, ''); body = null; indent = m[1].length; continue; }
    const r = /^(\s*)run:\s*\|/.exec(line);
    if (r) { body = []; indent = r[1].length; continue; }
    if (body !== null) {
      const lead = line.length - line.trimStart().length;
      if (line.trim() && lead <= indent) { out.push({ name, body: body.join('\n') }); body = null; name = null; continue; }
      body.push(line);
    }
  }
  if (body !== null) out.push({ name, body: body.join('\n') });
  return out;
}

export function judge(files, decl) {
  const problems = [];
  const seen = new Set();
  let converted = 0;
  for (const { file, text } of files) {
    for (const st of steps(text)) {
      if (!CAPTURES.test(st.body) || !REEXITS.test(st.body)) continue;
      if (st.body.includes('gate-exit.sh')) { converted++; continue; }
      if (/COULD-NOT-RUN|COULD NOT MEASURE|CANNOT MEASURE/.test(st.body)) { converted++; continue; }
      const named = (decl.unadopted?.[file] || []).some((n) => n === st.name);
      if (named) { seen.add(file + '::' + st.name); continue; }
      problems.push(`${file}: the step "${st.name || '(unnamed)'}" re-exits a gate's code without gate-exit.sh and without a COULD-NOT-RUN sentence - a 3 arriving that way is a red that says only a number`);
    }
  }
  for (const [file, names] of Object.entries(decl.unadopted || {})) {
    for (const n of names) {
      if (!seen.has(file + '::' + n) && !problems.some((p) => p.includes(file))) problems.push(`${file}: "${n}" is in the unadopted list and no longer matches a step - it has been converted or renamed, so take it out`);
    }
  }
  return { problems, converted };
}

function selfTest() {
  let bad = 0;
  const decl = { unadopted: { 'a.yml': ['old step'] } };
  const mk = (file, body) => ({ file, text: `jobs:\n  j:\n    steps:\n      - name: ${body.name}\n        run: |\n${body.run.split('\n').map((l) => '          ' + l).join('\n')}\n` });
  const bad1 = judge([mk('b.yml', { name: 'raw', run: 'x || rc=$?\nexit "$rc"' })], decl);
  if (!bad1.problems.some((p) => p.includes('raw'))) { bad++; console.log('FAIL a step that re-exits a code was not reported'); }
  const ok1 = judge([mk('b.yml', { name: 'adapter', run: 'x || rc=$?\nbash tools/release/gate-exit.sh "l" "$rc" log' })], decl);
  if (ok1.problems.some((p) => p.includes('adapter'))) { bad++; console.log('FAIL a step that goes through the adapter was reported'); }
  const ok2 = judge([mk('b.yml', { name: 'says', run: 'x || rc=$?\necho "COULD-NOT-RUN: the host"\nexit "$rc"' })], decl);
  if (ok2.problems.some((p) => p.includes('says'))) { bad++; console.log('FAIL a step that prints its own sentence was reported'); }
  const ok3 = judge([mk('a.yml', { name: 'old step', run: 'x || rc=$?\nexit "$rc"' })], decl);
  if (ok3.problems.some((p) => p.includes('old step'))) { bad++; console.log('FAIL a named step was reported'); }
  /* THE STEP IN THE MIDDLE OF A FILE. Every case above ends its step at EOF, where the reader closed the body
     itself; a step followed by another `- name:` used to come back as an array of lines rather than one body,
     so `body.includes('gate-exit.sh')` compared a string to an array and was false however the step was written.
     That is how cortex-desk-publish.yml's publish step stayed red after it was routed through the adapter, and
     why the self-test never saw it: no fixture had a second step after the one under test. */
  const twoSteps = (first, second) => ({ file: 'c.yml', text:
    `jobs:\n  j:\n    steps:\n      - name: ${first.name}\n        run: |\n${first.run.split('\n').map((l) => '          ' + l).join('\n')}\n` +
    `      - name: ${second.name}\n        run: |\n          echo after\n` });
  const midAdapter = judge([twoSteps(
    { name: 'adapter middle', run: 'x || rc=$?\nbash tools/release/gate-exit.sh "l" "$rc" log' },
    { name: 'after' })], decl);
  if (midAdapter.problems.some((p) => p.includes('adapter middle'))) { bad++; console.log('FAIL a step in the middle of a file that goes through the adapter was reported'); }
  const midRaw = judge([twoSteps(
    { name: 'raw middle', run: 'x || rc=$?\nexit "$rc"' },
    { name: 'after' })], decl);
  if (!midRaw.problems.some((p) => p.includes('raw middle'))) { bad++; console.log('FAIL a step in the middle of a file that re-exits a code was not reported'); }
  const stale = judge([], decl);
  if (!stale.problems.some((p) => p.includes('old step'))) { bad++; console.log('FAIL a stale entry was not reported'); }
  console.log(bad ? `self-test: ${bad} case(s) wrong` : 'self-test: every case behaved');
  return bad ? 1 : 0;
}

if ((IS_PROGRAM && SELFTEST_FLAG)) process.exit(selfTest());
let decl, names;
try { decl = JSON.parse(readFileSync(DECL, 'utf8')); } catch (e) { console.log(`COULD-NOT-RUN: ${DECL} could not be read (${e.message})`); process.exit(3); }
try { names = readdirSync(WF).filter((n) => n.endsWith('.yml')); } catch (e) { console.log(`COULD-NOT-RUN: ${WF} could not be read (${e.message})`); process.exit(3); }
const files = names.map((n) => ({ file: n, text: readFileSync(join(WF, n), 'utf8') }));
const { problems, converted } = judge(files, decl);
for (const p of problems) console.log(`FAIL: ${p}`);
const declared = Object.values(decl.unadopted || {}).reduce((a, b) => a + b.length, 0);
console.log(`gate-exit adapter: ${converted} step(s) carry their own sentence, ${declared} named as not yet adopted, ${problems.length} new`);
if (problems.length) process.exit(1);
process.exit(0);
