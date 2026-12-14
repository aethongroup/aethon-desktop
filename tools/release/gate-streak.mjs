#!/usr/bin/env node
/* A gate that cannot measure is honest once. Twice in a row, the instrument is the finding.
 *
 * gate-exit.sh turns exit 3 into a green step carrying the gate's own sentence as a warning, and that is
 * right: a runner that could not start a browser has said nothing about the app, and reddening a deploy
 * for the runner's state is the misclassification this fleet already paid for once. But the step is green,
 * so the run is green, so a check that has measured nothing for a week looks exactly like a check that has
 * passed for a week. The only signal an instrument gives when it stops working is that it keeps going
 * green - so the count has to be kept somewhere outside the run.
 *
 * Where: the warning annotation gate-exit.sh already writes on every exit 3, titled "NOT VERIFIED - <label>".
 * Annotations are queryable per job, so the next run can read how many runs in a row carried one for the
 * same label. Two consecutive is a finding and this exits 1 with the run ids. One is not, and this exits 0.
 * A run that measured something breaks the streak by existing.
 *
 * This counts, it does not grade: it is never the reason a gate passes or fails its subject. Its own
 * inability to read the API is COULD-NOT-COUNT and exits 0, because a counter that fails the deploy it
 * was watching would be the same mistake one level out.
 *
 * Run: node tools/release/gate-streak.mjs --label "<gate label>" --code <exit code> [--workflow <file.yml>]
 *      node tools/release/gate-streak.mjs --self-test
 *
 * Environment: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_WORKFLOW_REF (or --workflow).
 */
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : dflt;
};

const LOOK_BACK = Number(arg('look-back', '5'));

async function api(path) {
  const res = await fetch(`${API}${path}`, {
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN || ''}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'aethon-gate-streak/1.0',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

/* The label gate-exit.sh put in the annotation title. Matching the prefix and the label together, not the
 * label anywhere in the text, so one gate's sentence cannot be counted as another's. */
async function runCarriedNotVerified(runId, label) {
  const want = `NOT VERIFIED - ${label}`;
  const jobs = await api(`/repos/${process.env.GITHUB_REPOSITORY}/actions/runs/${runId}/jobs?per_page=100`);
  for (const job of jobs.jobs || []) {
    const anns = await api(`/repos/${process.env.GITHUB_REPOSITORY}/check-runs/${job.id}/annotations`);
    for (const a of anns || []) {
      if (a.annotation_level !== 'warning') continue;
      const title = String(a.title || '').trim();
      if (title === want || title.startsWith(`${want} `) || title.startsWith(`${want}:`)) return true;
    }
  }
  return false;
}

if (args.includes('--self-test')) {
  const { createServer } = await import('node:http');
  const self = new URL(import.meta.url).pathname;
  const label = 'a gate under test';
  const wantTitle = `NOT VERIFIED - ${label}`;
  /* Three canned worlds: the previous run carried the annotation, it did not, and the API is broken. */
  const worlds = {
    streak: { 100: true },
    clean: { 100: false },
    broken: 'broken',
  };
  const server = createServer(async (req, res) => {
    const world = worlds[globalThis.__world];
    if (world === 'broken') { res.writeHead(500); res.end('nope'); return; }
    const u = req.url || '';
    const json = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (u.includes('/actions/workflows/')) return json({ workflow_runs: [{ id: 200, status: 'completed' }, { id: 100, status: 'completed' }] });
    if (/\/actions\/runs\/\d+\/jobs/.test(u)) return json({ jobs: [{ id: 900 }] });
    if (/\/check-runs\/900\/annotations/.test(u)) return json(world[100] ? [{ annotation_level: 'warning', title: wantTitle, message: 'could not measure' }] : []);
    res.writeHead(404); res.end('{}');
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  let bad = 0;
  /* spawn, not spawnSync: this process is also the fixture server, and a synchronous wait would block the
   * event loop that has to answer the child's requests. Measured the hard way - the first version of this
   * self-test deadlocked against itself and sat until the runner killed it. */
  const run = (world, code) => new Promise((ok) => {
    globalThis.__world = world;
    const c = spawn(process.execPath, [self, '--label', label, '--code', String(code), '--workflow', 'x.yml'], {
      env: { ...process.env, GATE_STREAK_API: base, GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '200', GITHUB_TOKEN: 'x' },
    });
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { out += d; });
    const t = setTimeout(() => c.kill('SIGKILL'), 60000);
    c.on('close', (status) => { clearTimeout(t); ok({ status, out }); });
  });
  const want = async (name, world, code, wantCode, must) => {
    const r = await run(world, code);
    const out = r.out;
    if (r.status !== wantCode) { console.error(`SELF-TEST FAIL: ${name} wanted exit ${wantCode}, got ${r.status}: ${out.trim().split('\n').slice(-2).join(' | ')}`); bad++; return; }
    if (must && !out.includes(must)) { console.error(`SELF-TEST FAIL: ${name} exited ${wantCode} but never printed ${JSON.stringify(must)}: ${out.trim()}`); bad++; return; }
    console.log(`PASS self-test: ${name} (exit ${wantCode})`);
  };
  await want('the second could-not-measure in a row is a finding', 'streak', 3, 1, 'run 100');
  await want('the first could-not-measure is not a finding', 'clean', 3, 0, 'first');
  await want('a run that measured something breaks the streak', 'streak', 0, 0, 'measured something');
  await want('an unreadable API is COULD-NOT-COUNT, not a red', 'broken', 3, 0, 'COULD-NOT-COUNT');
  server.close();
  if (bad) { console.error(`SELF-TEST FAIL: ${bad} case(s)`); process.exit(1); }
  console.log('selftest passed: 4 cases, none of them needing the network');
  process.exit(0);
}

// The API this reads is named by the caller, and this sits below the self-test on purpose: the
// self-test spawns its own fixture servers and needs no repository, so a requirement above it would
// make the proof of the rule a caller the rule refuses (that is what 8973212ca shipped, and the
// self-test refused to start). A caller with no GATE_STREAK_API is a caller that did not say which
// repository the streak was read from, and that is COULD-NOT-RUN, not a default.
if (!process.env.GATE_STREAK_API) {
  console.error('COULD-NOT-RUN: GATE_STREAK_API names no API, so which repository the streak was read from was not established');
  process.exit(3);
}
const API = process.env.GATE_STREAK_API;

const label = arg('label');
const code = arg('code');
if (!label) { console.error('FAIL: gate-streak needs --label, the same label the gate was graded under, or it would count another gate\'s could-not-measures'); process.exit(2); }
if (code === undefined) { console.error('FAIL: gate-streak needs --code, the exit code the gate returned'); process.exit(2); }

if (code !== '3') {
  console.log(`gate-streak: ${label} measured something this run (exit ${code}), so there is no could-not-measure to count and any streak ends here`);
  process.exit(0);
}

const wf = arg('workflow', '');
if (!wf) { console.error('FAIL: gate-streak needs --workflow <file.yml> (or GITHUB_WORKFLOW_REF), because a streak is counted inside one workflow and never across two'); process.exit(2); }
if (!process.env.GITHUB_REPOSITORY || !process.env.GITHUB_RUN_ID) {
  console.log(`COULD-NOT-COUNT: gate-streak has no GITHUB_REPOSITORY or GITHUB_RUN_ID, so it cannot tell which runs to count for ${label}. This is not a verdict about the gate.`);
  process.exit(0);
}

let prior = [];
try {
  const listed = await api(`/repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/${wf}/runs?per_page=${LOOK_BACK + 3}`);
  prior = (listed.workflow_runs || [])
    .filter((r) => String(r.id) !== String(process.env.GITHUB_RUN_ID) && r.status === 'completed')
    .slice(0, LOOK_BACK);
} catch (e) {
  console.log(`COULD-NOT-COUNT: gate-streak could not read this workflow's run list (${String((e && e.message) || e).split('\n')[0]}), so it does not know whether ${label} is on a streak. This is not a verdict about the gate.`);
  process.exit(0);
}

const streak = [];
try {
  for (const r of prior) {
    if (!(await runCarriedNotVerified(r.id, label))) break;
    streak.push(String(r.id));
  }
} catch (e) {
  console.log(`COULD-NOT-COUNT: gate-streak read the run list but could not read the annotations behind it (${String((e && e.message) || e).split('\n')[0]}), so it does not know whether ${label} is on a streak. This is not a verdict about the gate.`);
  process.exit(0);
}

if (streak.length === 0) {
  console.log(`gate-streak: ${label} could not measure this run, and the previous completed run measured something (or carries no NOT VERIFIED warning). This is the first of a streak, so it is the honest answer and not a finding.`);
  process.exit(0);
}

console.error(`FAIL: ${label} could not measure on this run and on the ${streak.length} completed run(s) before it: run ${streak.join(', ')} and this one.`);
console.error(`      A could-not-measure is the honest answer once. Twice in a row it is a finding about the check itself, not about the thing the check grades: the gate has measured nothing for ${streak.length + 1} runs while every one of them was green.`);
console.error(`      Fix the instrument, or say plainly that it cannot measure on this runner and remove it. Do not leave it green and counting.`);
process.exit(1);
