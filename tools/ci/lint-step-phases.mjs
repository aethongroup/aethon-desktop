#!/usr/bin/env node
/* One step, one phase.
 *
 * A step that gates, uploads, proves, records, tags and pushes can only tell you that something in it failed. ORBIT's
 * ship step carries all six in its own name and failed eight consecutive times saying exactly that, and FORGE's "Gates,
 * and the ship when it was asked for" did the same on 2026-12-18. The honest reading of both is "something in this step
 * is red", and the cost is a lane reading artifacts to find out what - which is the same disease as a gate that reports
 * a number instead of a sentence.
 *
 * So: a step's body may perform ONE phase. The phases are the ones that fail differently and are fixed by different
 * people:
 *
 *   upload    publishes bytes (wrangler deploy/pages deploy, gh release create/upload, npm publish)
 *   push      moves the repository (git push, git tag, writing a git ref through the API)
 *   proof     reads the live thing back (a request to a pages.dev / workers.dev host, assert-pages-api,
 *             assert-live-version, a served-document read)
 *   record    writes the deployment record (record-deployment, commit-record, surface-deployments)
 *
 * A step that does two of those is red here unless it is named in tools/ci/step-phases-unadopted.json, which may only
 * shrink: a step leaves the list in the commit that splits it.
 *
 * usage: node tools/ci/lint-step-phases.mjs [--self-test]
 * exit: 0 every step does one phase | 1 a step does more | 3 could not run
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
const DECL = join(HERE, 'step-phases-unadopted.json');

export const PHASES = [
  ['upload', /wrangler\s+(pages\s+)?deploy|gh\s+release\s+(create|upload)|npm\s+publish|publish-release-asset\.sh|publish-platforms\.sh/],
  ['push', /git\s+push\b|git\s+tag\s|git\/refs|gh\s+api[^\n]*git\/refs/],
  ['proof', /curl[^\n]*\.(pages\.dev|workers\.dev)|assert-pages-api\.sh|assert-live-version\.sh|served-doc-commit\.sh|verify-published\.mjs/],
  ['record', /record-deployment\.mjs|commit-record\.sh|surface-deployments\.jsonl/],
];

export function stepsOf(text) {
  const out = [];
  const lines = text.split('\n');
  let name = null, body = null, indent = 0;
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

export function phasesIn(body) {
  return PHASES.filter(([, re]) => re.test(body)).map(([n]) => n);
}

export function judge(files, decl) {
  const problems = [];
  const seen = new Set();
  let single = 0, multi = 0;
  for (const { file, text } of files) {
    for (const st of stepsOf(text)) {
      const ph = phasesIn(st.body);
      if (ph.length < 2) { single++; continue; }
      multi++;
      const key = file + '::' + st.name;
      if ((decl.unadopted?.[file] || []).includes(st.name)) { seen.add(key); continue; }
      problems.push(`${file}: the step "${st.name || '(unnamed)'}" performs ${ph.join(' + ')} in one step - a step that does two phases can only report that one of them failed. Split it, or name it in tools/ci/step-phases-unadopted.json with the reason it cannot be split yet`);
    }
  }
  for (const [file, names] of Object.entries(decl.unadopted || {})) {
    for (const n of names) if (!seen.has(file + '::' + n)) problems.push(`${file}: "${n}" is in the unadopted list and no longer performs two phases - it has been split or renamed, so take it out`);
  }
  return { problems, single, multi };
}

function selfTest() {
  let bad = 0;
  const decl = { unadopted: { 'a.yml': ['old ship'] } };
  const mk = (file, name, body) => ({ file, text: `jobs:\n  j:\n    steps:\n      - name: ${name}\n        run: |\n${body.split('\n').map((l) => '          ' + l).join('\n')}\n` });
  const two = judge([mk('b.yml', 'ship', 'wrangler pages deploy dist\ngit push origin HEAD:main')], decl);
  if (!two.problems.some((p) => p.includes('ship'))) { bad++; console.log('FAIL a step that uploads and pushes was not reported'); }
  const one = judge([mk('b.yml', 'ship', 'wrangler pages deploy dist')], decl);
  if (one.problems.some((p) => p.includes('"ship"'))) { bad++; console.log('FAIL a step that uploads only was reported'); }
  const three = judge([mk('b.yml', 'everything', 'wrangler pages deploy d\ncurl -s https://x.pages.dev\ngit push')], decl);
  if (!three.problems.some((p) => p.includes('everything'))) { bad++; console.log('FAIL a three-phase step was not reported'); }
  const named = judge([mk('a.yml', 'old ship', 'wrangler pages deploy d\ngit push')], decl);
  if (named.problems.some((p) => p.includes('old ship'))) { bad++; console.log('FAIL a named step was reported'); }
  const stale = judge([], decl);
  if (!stale.problems.some((p) => p.includes('old ship'))) { bad++; console.log('FAIL a stale entry was not reported'); }
  console.log(bad ? `self-test: ${bad} case(s) wrong` : 'self-test: every case behaved');
  return bad ? 1 : 0;
}

if ((IS_PROGRAM && SELFTEST_FLAG)) process.exit(selfTest());
let decl, names;
try { decl = JSON.parse(readFileSync(DECL, 'utf8')); } catch (e) { console.log(`COULD-NOT-RUN: ${DECL} could not be read (${e.message})`); process.exit(3); }
try { names = readdirSync(WF).filter((n) => n.endsWith('.yml')); } catch (e) { console.log(`COULD-NOT-RUN: ${WF} could not be read (${e.message})`); process.exit(3); }
const files = names.map((n) => ({ file: n, text: readFileSync(join(WF, n), 'utf8') }));
const { problems, single, multi } = judge(files, decl);
for (const p of problems) console.log(`FAIL: ${p}`);
console.log(`step phases: ${single} step(s) do one phase, ${multi} do more, ${Object.values(decl.unadopted || {}).reduce((a, b) => a + b.length, 0)} named as not yet split`);
if (problems.length) process.exit(1);
process.exit(0);
