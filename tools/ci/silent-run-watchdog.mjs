#!/usr/bin/env node
/* A RUN THAT HAS STOPPED SAYING ANYTHING IS STUCK. A RUN THAT IS STILL WORKING IS NOT, HOWEVER LONG IT TAKES.
 *
 * Measured 2026-12-26: ORION's ISO run 51913154277 sat on step 71 from 08:54:21Z and never printed another line.
 * It was cancelled at 10:20Z, 86 minutes later, and the only reason anyone knew was a person watching it. The
 * watchdog that existed measured elapsed time against the largest timeout-minutes in the workflow file - a ceiling
 * that belongs to some other job - so it would have stayed quiet until that ceiling and then named the wrong job.
 *
 * This measures silence: the run's own last activity, and the step that has been open since before it. The
 * threshold belongs to the caller (--silence-minutes), not to a workflow file. A declared ceiling is never the
 * trigger.
 *
 *   node tools/ci/silent-run-watchdog.mjs --silence-minutes 15
 *   node tools/ci/silent-run-watchdog.mjs --run 51913154277 --silence-minutes 15
 *   node tools/ci/silent-run-watchdog.mjs --fixture test/fixtures/run-silent.json --silence-minutes 15
 */
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const flag = (name) => args.includes('--' + name);

const REPO = opt('repo', process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop');
const SILENCE = Number(opt('silence-minutes', '15'));
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const FIXTURE = opt('fixture', '');
const ONE_RUN = opt('run', '');

if (!Number.isFinite(SILENCE) || SILENCE <= 0) {
  console.error('FAIL: --silence-minutes must be a positive number of minutes');
  process.exit(2);
}

async function api(path) {
  const res = await fetch('https://api.github.com' + path, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}),
    },
  });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return res.json();
}

const minutes = (ms) => Math.round(ms / 60000);

/* The step that is open, and how long the run has been quiet. The API gives no per-step log timestamp, so the
   run's updated_at is the silence clock and the open step's started_at is what names it. */
function assess(run, jobs, now) {
  const quietMin = minutes(now - new Date(run.updated_at).getTime());
  const open = [];
  for (const job of jobs) {
    for (const step of job.steps || []) {
      if (step.started_at && !step.completed_at) {
        open.push({ job: job.name, number: step.number, name: step.name, since: step.started_at });
      }
    }
  }
  const worst = open.sort((a, b) => new Date(a.since) - new Date(b.since))[0] || null;
  const stepMin = worst ? minutes(now - new Date(worst.since).getTime()) : 0;
  return { quietMin, stepMin, worst, open };
}

const line = (run, verdict, detail) => `${run.id} ${run.name || ''} [${run.status}] ${verdict}: ${detail}`;

function detail(a) {
  return a.worst
    ? `step ${a.worst.number} "${a.worst.name}" has said nothing for ${a.stepMin} minutes ` +
      `(open since ${a.worst.since}); the run's last activity was ${a.quietMin} minutes ago`
    : `the run's last activity was ${a.quietMin} minutes ago and no step is open`;
}

const now = Date.now();
let findings = 0;
let checked = 0;

if (FIXTURE) {
  const data = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  const nowF = data.now ? new Date(data.now).getTime() : now;
  const a = assess(data.run, data.jobs || [], nowF);
  checked = 1;
  if (a.quietMin >= SILENCE) {
    findings += 1;
    console.log(line(data.run, 'SILENT', detail(a)));
  } else {
    console.log(line(data.run, 'working', `quiet ${a.quietMin} minutes, threshold ${SILENCE}`));
  }
} else {
  if (!TOKEN) {
    console.error('COULD-NOT-RUN: no GH_TOKEN, so no run could be read. Silence cannot be measured from nothing.');
    process.exit(3);
  }
  const runs = ONE_RUN
    ? [await api(`/repos/${REPO}/actions/runs/${ONE_RUN}`)]
    : (await api(`/repos/${REPO}/actions/runs?status=in_progress&per_page=50`)).workflow_runs || [];
  for (const run of runs) {
    const jobs = (await api(`/repos/${REPO}/actions/runs/${run.id}/jobs?per_page=100`)).jobs || [];
    const a = assess(run, jobs, now);
    checked += 1;
    if (a.quietMin >= SILENCE) {
      findings += 1;
      console.log(line(run, 'SILENT', detail(a)));
    } else if (flag('verbose')) {
      console.log(line(run, 'working', `quiet ${a.quietMin} minutes, threshold ${SILENCE}`));
    }
  }
}

if (!checked) {
  console.error('COULD-NOT-RUN: no in-progress run was read, so this measured nothing');
  process.exit(3);
}
if (findings) {
  console.error(`FAIL: ${findings} run(s) have said nothing for ${SILENCE} minutes or more`);
  process.exit(1);
}
console.log(`silent-run-watchdog: ${checked} run(s) read, none silent for ${SILENCE} minutes`);
