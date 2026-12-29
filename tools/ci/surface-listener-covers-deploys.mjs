#!/usr/bin/env node
/* EVERY SURFACE THIS REPOSITORY DEPLOYS IS HEARD BY SOMEBODY, OR ITS RECORD DEPENDS ON A STEP A CANCEL CAN SKIP.
 *
 * The record of what is live (tools/ci/surface-deployments.jsonl) is written two ways: a deploy's own
 * "Commit the line" step, and .github/workflows/surface-record.yml, whose listener wakes when a deploy
 * workflow finishes and whose clock reads the surfaces this repository cannot hear. A workflow_run listener
 * names WORKFLOWS BY NAME - a name that matches nothing is a listener that never wakes, and it looks
 * configured - and the clock deliberately skips this repository's own surfaces.
 *
 * So a surface deployed here whose workflow is in neither place is recorded by nobody once its own record step
 * is skipped. Measured 2026-12-30: run 52626223981 deployed alhayat-room 1.5.338, was cancelled by its own
 * concurrency after the Worker was deployed and before "Commit the line", and no line was ever written.
 *
 *   node tools/ci/surface-listener-covers-deploys.mjs
 *   node tools/ci/surface-listener-covers-deploys.mjs --self-test
 * exit 0 every surface is heard; 1 one is not, named; 3 could not read the files.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = process.cwd();
const SURFACES = path.join(ROOT, 'tools', 'ci', 'surfaces.json');
const RECORD = path.join(ROOT, '.github', 'workflows', 'surface-record.yml');
const WF_DIR = path.join(ROOT, '.github', 'workflows');

/* A tiny reader for the two shapes this check needs, so it has no dependency of its own: the workflow_run
 * name list out of surface-record.yml, and the `name:` of each workflow file. Both are single-line YAML
 * scalars, and the fixtures are written the same way. */
export function listenerNames(text) {
  const lines = text.split('\n');
  const out = [];
  let inList = false;
  for (const line of lines) {
    if (/^\s{0,6}workflows:\s*$/.test(line)) { inList = true; continue; }
    if (!inList) continue;
    /* A COMMENT INSIDE THE LIST DOES NOT END IT. The first version of this reader treated any line at the
     * list's indentation as the end, so the comment explaining the room's entry ended the list and the entry
     * under it was invisible - the check reported the surface it had just been told about. */
    if (/^\s*#/.test(line) || line.trim() === '') continue;
    const m = /^\s*-\s*(.+?)\s*$/.exec(line);
    if (!m) { if (/^\s{0,6}\S/.test(line) && !/^\s*-/.test(line)) inList = false; continue; }
    out.push(m[1].replace(/^['"]|['"]$/g, ''));
  }
  return out;
}

export function workflowName(text) {
  const m = /^name:\s*(.+?)\s*$/m.exec(text);
  return m ? m[1].replace(/^['"]|['"]$/g, '') : '';
}

export function check(surfacesDoc, recordText, readWorkflow) {
  const rows = Array.isArray(surfacesDoc) ? surfacesDoc : (surfacesDoc.surfaces || []);
  const heard = new Set(listenerNames(recordText));
  const missing = [];
  const seen = new Set();
  for (const r of rows) {
    if (!r || r.repo !== 'aethongroup/aethon-desktop' || !r.workflow) continue;
    if (r.records_itself) continue;
    const text = readWorkflow(r.workflow);
    if (text === null) continue;
    const name = workflowName(text);
    if (!name) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    if (!heard.has(name)) missing.push({ surface: r.surface, workflow: r.workflow, name });
  }
  return { missing, heard: [...heard] };
}

function selfTest() {
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('PASS self-test: ' + m); } else { fail++; console.log('SELF-TEST FAIL: ' + m); } };
  const record = 'on:\n  workflow_run:\n    workflows:\n      - A deploy\n    types: [completed]\n';
  const files = { 'a.yml': 'name: A deploy\n', 'b.yml': 'name: B deploy\n' };
  const read = (f) => (f in files ? files[f] : null);
  const one = check({ surfaces: [{ surface: 's1', repo: 'aethongroup/aethon-desktop', workflow: 'a.yml' }] }, record, read);
  ok(one.missing.length === 0, 'a surface whose workflow the listener names is covered');
  const two = check({ surfaces: [{ surface: 's2', repo: 'aethongroup/aethon-desktop', workflow: 'b.yml' }] }, record, read);
  ok(two.missing.length === 1 && two.missing[0].surface === 's2', 'a surface the listener does not name is refused, by name');
  const other = check({ surfaces: [{ surface: 's3', repo: 'aethongroup/site-datum', workflow: 'b.yml' }] }, record, read);
  ok(other.missing.length === 0, 'a surface deployed from another repository is the clock\'s, not this check\'s');
  const self = check({ surfaces: [{ surface: 's4', repo: 'aethongroup/aethon-desktop', workflow: 'b.yml', records_itself: true }] }, record, read);
  ok(self.missing.length === 0, 'a surface that records itself is not this check\'s to fail');
  console.log(`\n${pass} passed, ${fail} failed`);
  return fail ? 1 : 0;
}

if (process.argv.includes('--self-test')) process.exit(selfTest());
let surfaces, record;
try { surfaces = JSON.parse(fs.readFileSync(SURFACES, 'utf8')); }
catch (e) { console.log('COULD-NOT-RUN: tools/ci/surfaces.json was not read (' + e.message + '), so no surface was checked'); process.exit(3); }
try { record = fs.readFileSync(RECORD, 'utf8'); }
catch (e) { console.log('COULD-NOT-RUN: .github/workflows/surface-record.yml was not read (' + e.message + '), so the listener list is unknown'); process.exit(3); }
const readWorkflow = (f) => { try { return fs.readFileSync(path.join(WF_DIR, f), 'utf8'); } catch (e) { return null; } };
const r = check(surfaces, record, readWorkflow);
console.log(`surface listener: ${r.heard.length} workflow name(s) heard; ${r.missing.length} surface(s) this repository deploys that nobody records`);
for (const m of r.missing) console.log(`  UNHEARD ${m.surface}: ${m.workflow} ("${m.name}") is in neither the listener list nor the clock`);
if (r.missing.length) {
  console.log('\nFAIL: a surface deployed here whose deploy workflow is not in surface-record.yml\'s listener is recorded by nobody once its own record step is skipped - and a cancellation after the deploy lands skips exactly that step');
  process.exit(1);
}
console.log('PASS: every surface this repository deploys is heard by the listener, or records itself');
