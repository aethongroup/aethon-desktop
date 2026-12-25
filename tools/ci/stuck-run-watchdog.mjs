#!/usr/bin/env node
/* A RUN STILL IN PROGRESS PAST ITS OWN DECLARED CEILING IS THE THING TO SAY OUT LOUD.
 *
 * Measured 2026-12-25. Run 51695061343 ("Download page and update feeds") sat at status in_progress with
 * updated_at 00:41:01Z for two hours and eleven minutes. Its deploy job declares timeout-minutes: 25, its
 * publish steps had all succeeded, and the host was already serving the generation that run published - so the
 * record was not describing work in flight, it was frozen. The next person to read that run would have believed
 * a deploy was still running, and the read-back step it was stuck on cannot hang (every loop in it is bounded
 * and every read carries --max-time), so nothing in our tree was waiting.
 *
 * Nothing in the fleet would have said so. This does: for every run the API calls in_progress, compare its age
 * against the ceiling its own workflow file declares, and red naming the run, its age and the ceiling it passed.
 *
 * WHAT IT WILL NOT DO.
 * - It will not pass a run it could not judge. A workflow file it cannot read, a run with no start time, a body
 *   it cannot parse: each is COULD-NOT-JUDGE for that run and exit 3, never a quiet ok. A check that cannot look
 *   must never borrow the words of a pass.
 * - It will not invent a ceiling. When a workflow declares none, the comparison uses GitHub's own 360-minute
 *   default and SAYS that is what it used, so "under the ceiling" is never read as "the workflow said this was
 *   fine". The fallback is a stated number, not a silent one.
 *
 * USAGE
 *   node tools/ci/stuck-run-watchdog.mjs                     # every in_progress run in this repository
 *   node tools/ci/stuck-run-watchdog.mjs --self-test         # the fixture, no network
 *   node tools/ci/stuck-run-watchdog.mjs --runs-file F --workflow-dir D --now ISO
 *
 * Exit: 0 nothing stuck and everything judged; 1 at least one run past its ceiling; 3 nothing stuck but at
 * least one run could not be judged (and 1 also wins over 3 when both happen, with the unjudged runs listed).
 */
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

export const PLATFORM_DEFAULT_MINUTES = 360;

/* The ceilings a workflow file declares, and which job declares each. A reader, not a YAML library: the shape
   it needs is one line per job at two-space indent and one `timeout-minutes:` inside it, and the repository has
   no YAML dependency to lean on. It says what it found, so a file whose shape defeats it can be seen. */
export function parseCeilings(text) {
  const jobs = [];
  let current = null;
  /* Only inside `jobs:` is a two-space key a job. Outside it, the same shape is a child of `on:` - and a reader
     that does not know the difference counts `schedule:` as a job, which this one did until its own fixture
     caught it. A top-level key at column 0 closes the block. */
  let inJobs = false;
  for (const raw of String(text || '').split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (/^jobs:\s*$/.test(line)) { inJobs = true; current = null; continue; }
    if (inJobs && /^[A-Za-z0-9_"'.-]+:/.test(line)) { inJobs = false; current = null; continue; }
    if (!inJobs) continue;
    const job = line.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
    if (job) { current = { job: job[1], minutes: null }; jobs.push(current); continue; }
    const t = line.match(/^ {4}timeout-minutes:\s*(\d+)\s*$/);
    if (t && current) current.minutes = Number(t[1]);
  }
  const declared = jobs.filter((j) => Number.isFinite(j.minutes));
  return {
    jobs,
    declared,
    max: declared.length ? Math.max(...declared.map((j) => j.minutes)) : null,
    maxJob: declared.length ? declared.reduce((a, b) => (b.minutes > a.minutes ? b : a)).job : null,
  };
}

/* One decision, three answers, and no fourth. */
export function judgeRun({ ageMinutes, ceilingMinutes, ceilingSource }) {
  if (!Number.isFinite(ageMinutes)) return { verdict: 'unjudged', reason: 'the run has no start time this reader can use' };
  if (!Number.isFinite(ceilingMinutes)) return { verdict: 'unjudged', reason: 'no ceiling could be established for its workflow' };
  /* THE AGE IS PRINTED TO THE SECOND, because the number beside the ceiling is the evidence for the verdict.
     Measured 2026-12-25 on run 51803758485: the annotation read "age 20m is past the 20m ceiling", which is a
     sentence that contradicts itself - the age had been rounded up from 20m01s, and a reader who checks the
     arithmetic finds 20 is not past 20 and stops believing the check. A number that is compared must be shown
     at the precision it was compared at. */
  const age = ageMinutes >= 1
    ? `${Math.floor(ageMinutes)}m${String(Math.round((ageMinutes % 1) * 60)).padStart(2, '0')}s`
    : `${Math.round(ageMinutes * 60)}s`;
  if (ageMinutes > ceilingMinutes) {
    return { verdict: 'stuck', reason: `age ${age} is past the ${ceilingMinutes}m ceiling (${ceilingSource})` };
  }
  return { verdict: 'ok', reason: `age ${age} is inside the ${ceilingMinutes}m ceiling (${ceilingSource})` };
}

function ageMinutesOf(run, now) {
  const started = run.run_started_at || run.created_at;
  if (!started) return null;
  const t = Date.parse(started);
  if (!Number.isFinite(t)) return null;
  return (now - t) / 60000;
}

export function evaluate({ runs, now, workflowText, workflowLabel }) {
  const ceilings = workflowText == null ? null : parseCeilings(workflowText);
  const out = [];
  for (const run of runs) {
    const ageMinutes = ageMinutesOf(run, now);
    if (workflowText == null) {
      out.push({ run, verdict: 'unjudged', reason: `its workflow file could not be read (${workflowLabel || 'unknown'}), so its ceiling is unknown` });
      continue;
    }
    const ceilingMinutes = ceilings.max == null ? PLATFORM_DEFAULT_MINUTES : ceilings.max;
    const ceilingSource = ceilings.max == null
      ? 'GitHub\'s 360-minute default: this workflow declares no timeout-minutes'
      : `the largest timeout-minutes in ${workflowLabel || 'its workflow'}, declared by job ${ceilings.maxJob}`;
    const j = judgeRun({ ageMinutes, ceilingMinutes, ceilingSource });
    out.push({ run, ...j, ceilingMinutes, ceilingSource });
  }
  return out;
}

function repoFromEnv() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  return 'aethongroup/aethon-desktop';
}

async function fetchInProgress(repo) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!token) throw new Error('no GITHUB_TOKEN or GH_TOKEN in the environment, so the run list cannot be read');
  const url = `https://api.github.com/repos/${repo}/actions/runs?status=in_progress&per_page=100`;
  const r = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`the run list answered HTTP ${r.status}`);
  const body = await r.json();
  if (!body || !Array.isArray(body.workflow_runs)) throw new Error('the run list body carries no workflow_runs array');
  return body.workflow_runs;
}

function main(argv) {
  const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
  const runsFile = arg('--runs-file');
  const workflowDir = arg('--workflow-dir') || '.';
  const now = arg('--now') ? Date.parse(arg('--now')) : Date.now();
  const repo = arg('--repo') || repoFromEnv();

  const go = async () => {
    let runs;
    if (runsFile) {
      const body = JSON.parse(readFileSync(runsFile, 'utf8'));
      runs = Array.isArray(body) ? body : body.workflow_runs;
    } else {
      runs = await fetchInProgress(repo);
    }
    if (!Array.isArray(runs)) { console.error('COULD-NOT-RUN: the run list is not an array, so nothing here can be judged'); process.exit(3); }
    if (!runs.length) { console.log(`no run is in_progress in ${repo} - nothing to judge`); return 0; }

    /* Group by workflow so one file read serves every run of it, and a file that cannot be read marks its own
       runs as unjudged rather than as ok. */
    const results = [];
    const seen = new Map();
    for (const run of runs) {
      const path = String(run.path || '').replace(/^\//, '');
      if (!path) { results.push({ run, verdict: 'unjudged', reason: 'the run names no workflow path' }); continue; }
      if (!seen.has(path)) {
        const file = join(workflowDir, path);
        seen.set(path, existsSync(file) ? { text: readFileSync(file, 'utf8'), label: file } : null);
      }
      const wf = seen.get(path);
      results.push(...evaluate({ runs: [run], now, workflowText: wf ? wf.text : null, workflowLabel: wf ? wf.label : path }));
    }

    let stuck = 0, unjudged = 0;
    for (const r of results) {
      const name = r.run.name || r.run.workflow_name || '(unnamed workflow)';
      const started = r.run.run_started_at || r.run.created_at || 'no start time';
      if (r.verdict === 'stuck') {
        stuck++;
        console.log(`STUCK: run ${r.run.id} "${name}" is in_progress since ${started} - ${r.reason}`);
        /* The same fact as an ANNOTATION, because the run page is where a person looks first and stdout is
           one click further in. Measured 2026-12-25 on hygiene run 51776689822: the tool named its subject
           correctly in the log ("STUCK: run 51772429814 ... since 2026-12-25T10:4..."), the check-run
           annotations carried only "Process completed with exit code 1", and the red was read as a red that
           names nothing. The verdict was right and unreadable, which is a defect in the surface, not the rule. */
        console.log(`::error::run ${r.run.id} "${name}" is in_progress since ${started} - ${r.reason}`);
      } else if (r.verdict === 'unjudged') {
        unjudged++;
        console.log(`COULD-NOT-JUDGE: run ${r.run.id} "${name}" - ${r.reason}`);
      } else {
        console.log(`ok   run ${r.run.id} "${name}": ${r.reason}`);
      }
    }
    if (stuck) { console.log(`FAIL: ${stuck} run(s) in_progress past the ceiling their own workflow declares; ${unjudged} could not be judged`); return 1; }
    if (unjudged) { console.log(`COULD-NOT-RUN: ${unjudged} run(s) could not be judged, so this is not a pass for them`); return 3; }
    console.log(`PASS: ${results.length} in_progress run(s), every one inside the ceiling its workflow declares`);
    return 0;
  };

  if (argv.includes('--self-test')) {
    /* The same rule as runs-in-window.mjs: a self-test that answers 0 without running anything is a suite the
       runner would record as passing and that tested nothing. */
    const r = spawnSync(process.execPath, [new URL('./stuck-run-watchdog.test.mjs', import.meta.url).pathname], { stdio: 'inherit' });
    return r.status === null ? 3 : r.status;
  }
  return go().then((code) => { process.exitCode = code; }, (e) => {
    console.error(`COULD-NOT-RUN: ${e.message}`);
    process.exitCode = 3;
  });
}

if (process.argv[1] && process.argv[1].endsWith('stuck-run-watchdog.mjs')) main(process.argv.slice(2));
