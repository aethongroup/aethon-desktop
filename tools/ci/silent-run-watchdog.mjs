#!/usr/bin/env node
/* A RUN THAT HAS STOPPED SAYING ANYTHING IS STUCK. A RUN THAT IS STILL WORKING IS NOT, HOWEVER LONG IT TAKES.
 *
 * Measured 2026-12-26: ORION's ISO run 51913154277 sat on step 71 from 08:54:21Z and never printed another line.
 * It was cancelled at 10:20Z, 86 minutes later, and the only reason anyone knew was a person watching it. The
 * watchdog that existed measured elapsed time against the largest timeout-minutes in the workflow file - a ceiling
 * that belongs to some other job - so it would have stayed quiet until that ceiling and then named the wrong job.
 *
 * THE FIRST VERSION OF THIS FILE WAS THE SAME DEFECT WITH A SMALLER NUMBER. It read run.updated_at as "the run's
 * own last activity", and that clock stops at the start line: GitHub does not move a run's updated_at while its
 * steps run. Measured 2026-12-27 on run 52159083745 - created 19:22:26Z, run_started_at 19:22:26Z, updated_at
 * 19:22:31Z - while that job completed eleven steps and opened its twelfth at 19:37:10Z. So the watchdog reddened
 * every run that lasted more than fifteen minutes, which is every LUCID Windows build, and it reddened the hygiene
 * workflow for a lane that was working the whole time. A ceiling that fires on slow and stays quiet on stuck is
 * backwards; a fifteen-minute number dressed as a silence is the same backwards.
 *
 * WHAT IT MEASURES NOW, in two steps so the expensive one is only paid when it can change the answer:
 *
 *   1. A cheap clock: the later of the open step's started_at and the run's updated_at. A run between steps is
 *      never silent, and a run that has only just opened a step is not silent either.
 *   2. When that clock passes the ceiling THIS WORKFLOW DECLARES for the job that owns the open step, then - and
 *      only then - read that job's log and use its last timestamped line. That is the only signal that can tell
 *      "printing heartbeats" from "hung" inside one long step, and a step that legitimately runs twenty-five
 *      minutes is exactly the case the cheap clock cannot answer.
 *
 * A workflow that declares no ceiling for the job is not judged against a number nobody declared: it falls through
 * to the log read, which is the only honest answer available. A log that cannot be read is COULD-NOT-RUN with its
 * own sentence, never green: a watchdog that cannot see must say so, or it becomes the ceiling it replaced.
 *
 *   node tools/ci/silent-run-watchdog.mjs --silence-minutes 15
 *   node tools/ci/silent-run-watchdog.mjs --run 51913154277 --silence-minutes 15
 *   node tools/ci/silent-run-watchdog.mjs --fixture test/fixtures/run-silent.json --silence-minutes 15
 */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
const VERBOSE = flag('verbose');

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

/* The step that is open, and the run's own quiet clock.
 *
 * run.updated_at alone is not activity: it stops at the start line and moves again at completion, so a run that is
 * working reads as silent from minute one. The open step's started_at is the later of the two while a step is
 * running, which is what makes a run between steps - and a run that has just opened a step - read as working. */
function assess(run, jobs, now) {
  const open = [];
  let lastDone = 0;
  for (const job of jobs) {
    if (job.started_at) lastDone = Math.max(lastDone, new Date(job.started_at).getTime());
    for (const step of job.steps || []) {
      if (step.completed_at) lastDone = Math.max(lastDone, new Date(step.completed_at).getTime());
      if (step.started_at && !step.completed_at) {
        open.push({ job: job.name, jobId: job.id, number: step.number, name: step.name, since: step.started_at });
      }
    }
  }
  /* Between two steps a job has nothing open, and that is not silence either: the last step it finished is the last
     thing it said. So the subject of the measurement is the open step, or - when none is open - the job that is
     still running, and the clock is the newest of the run's own updated_at, the open step's start, and every step
     boundary already crossed. */
  let worst = open.sort((a, b) => new Date(a.since) - new Date(b.since))[0] || null;
  if (!worst) {
    const running = jobs.find((j) => j.started_at && !j.completed_at);
    if (running) worst = { job: running.name, jobId: running.id, number: null, name: `${running.name} (between steps)`, since: running.started_at };
  }
  const runAt = new Date(run.updated_at).getTime();
  const stepAt = worst ? new Date(worst.since).getTime() : 0;
  const quietMin = minutes(now - Math.max(runAt, stepAt, lastDone));
  return { quietMin, worst, open };
}

/* The ceiling a workflow declares for the job that owns the open step, read from the file itself.
 *
 * A small reader rather than a YAML dependency: the shape it needs is fixed - `jobs:` at column 0, a job id at two
 * spaces, and that job's own keys at four - and everything deeper (a step's timeout-minutes) is a different
 * number that belongs to a different thing. When the job cannot be found the answer is null and the caller says
 * so rather than inventing a number. */
export function declaredCeiling(yaml, jobName) {
  const jobs = new Map();
  let inJobs = false;
  let current = null;
  for (const raw of String(yaml || '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (/^jobs:\s*$/.test(line)) { inJobs = true; continue; }
    if (!inJobs) continue;
    if (/^\S/.test(line)) { inJobs = false; continue; }
    const id = /^ {2}([A-Za-z0-9_.-]+):\s*$/.exec(line);
    if (id) {
      current = { id: id[1], name: id[1], timeout: null };
      jobs.set(id[1], current);
      continue;
    }
    if (!current) continue;
    const name = /^ {4}name:\s*(.+?)\s*$/.exec(line);
    if (name) { current.name = name[1].replace(/^['"]|['"]$/g, ''); continue; }
    const timeout = /^ {4}timeout-minutes:\s*(\d+)\s*$/.exec(line);
    if (timeout) { current.timeout = Number(timeout[1]); continue; }
  }
  const answer = (job, how) => (job.timeout === null
    ? { minutes: null, job: job.name, why: `job "${job.name}" declares no timeout-minutes${how}` }
    : { minutes: job.timeout, job: job.name, why: `job "${job.name}" declares timeout-minutes: ${job.timeout}${how}` });
  for (const job of jobs.values()) {
    if (job.name === jobName || job.id === jobName) return answer(job, '');
  }
  /* A MATRIX JOB'S RUN NAME IS NOT ITS DECLARED NAME, AND THIS FILE CALLED THAT "NO SUCH JOB". Measured 2026-12-28 on
     run 52312280470: the run names the job "release / finalize", the workflow declares `release:` with
     `name: release / ${{ matrix.target }}`, so neither the display name nor the id equalled what the run reported and
     the watchdog said 'no job named "release / finalize" was found in the workflow file' - blaming the workflow file for
     its own lookup, on the one run it existed to describe. The segment before " / " is the job id GitHub composes that
     display name from, so it is tried before the answer is called unknown. */
  const head = String(jobName).split(' / ')[0].trim();
  for (const job of jobs.values()) {
    if (job.id === head || job.name === head) {
      return answer(job, `, and this run names it "${jobName}" - a display name composed from the job id, not the name the file declares`);
    }
  }
  return {
    minutes: null, job: null,
    why: `no job in the workflow file maps the run's job name "${jobName}" - the file declares ${[...jobs.keys()].map((k) => '`' + k + '`').join(', ') || 'no jobs'}, and none of them is it`,
  };
}

const workflowCache = new Map();

async function ceilingFor(run, worst) {
  const jobName = worst ? worst.job : null;
  if (!jobName) return { minutes: null, job: null, why: 'no step is open, so there is no job to judge' };
  const path = run.path;
  const sha = run.head_sha;
  if (!path || !sha) return { minutes: null, job: jobName, why: 'the run record names no workflow file and commit' };
  const key = `${sha}:${path}`;
  if (!workflowCache.has(key)) {
    try {
      const res = await fetch(`https://raw.githubusercontent.com/${REPO}/${sha}/${path}`);
      workflowCache.set(key, res.ok ? await res.text() : { error: `${path} at ${sha.slice(0, 7)} answered ${res.status}` });
    } catch (e) {
      workflowCache.set(key, { error: `${path} at ${sha.slice(0, 7)} could not be fetched (${e.message})` });
    }
  }
  const got = workflowCache.get(key);
  if (typeof got !== 'string') return { minutes: null, job: jobName, why: got.error };
  return declaredCeiling(got, jobName);
}

/* The last thing the job said.
 *
 * The API gives no per-step log timestamp, and a step's started_at cannot tell a step that is printing from one
 * that stopped: that is the whole reason this reads the log. The log arrives as a zip of one file per step, so the
 * open step's own entry is preferred and the whole log is the fallback. Every line GitHub writes is prefixed with
 * its own ISO timestamp; the newest of the tail is the answer. */
const STAMP = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)/;

function newestStamp(text) {
  let best = null;
  for (const line of String(text).split('\n').slice(-400)) {
    const m = STAMP.exec(line.trim());
    if (!m) continue;
    const t = new Date(m[1]).getTime();
    if (Number.isFinite(t) && (best === null || t > best)) best = t;
  }
  return best;
}

function tailOfZip(buf, stepNumber) {
  const dir = mkdtempSync(join(tmpdir(), 'silent-run-'));
  const zip = join(dir, 'job-log.zip');
  writeFileSync(zip, buf);
  const read = (entry) => execFileSync('unzip', entry ? ['-p', zip, entry] : ['-p', zip], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (stepNumber !== undefined && stepNumber !== null) {
    const listing = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
    const entry = listing.split('\n').map((s) => s.trim()).filter(Boolean)
      .find((n) => n.startsWith(String(stepNumber) + '_'));
    if (entry) return read(entry);
  }
  return read(null);
}

async function lastLogActivity(run, worst) {
  if (!TOKEN) throw new Error('no GH_TOKEN, so the job log could not be read');
  const jobId = worst.jobId;
  if (!jobId) throw new Error(`the open step "${worst.name}" carries no job id, so its log cannot be named`);
  const res = await fetch(`https://api.github.com/repos/${REPO}/actions/jobs/${jobId}/logs`, {
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + TOKEN },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`the job log for ${jobId} answered ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  let text;
  try {
    text = tailOfZip(buf, worst.number);
  } catch (e) {
    throw new Error(`the job log for ${jobId} could not be unpacked (${e.message})`);
  }
  const at = newestStamp(text);
  if (at === null) throw new Error(`the job log for ${jobId} carried no timestamped line`);
  return at;
}

const line = (run, verdict, detail) => `${run.id} ${run.name || ''} [${run.status}] ${verdict}: ${detail}`;

let findings = 0;
let unmeasured = 0;
let checked = 0;

const now = Date.now();

if (FIXTURE) {
  const data = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  const nowF = data.now ? new Date(data.now).getTime() : now;
  const a = assess(data.run, data.jobs || [], nowF);
  checked = 1;
  if (a.quietMin < SILENCE) {
    console.log(line(data.run, 'working', `quiet ${a.quietMin} minutes, threshold ${SILENCE}${a.worst ? `; step ${a.worst.number} "${a.worst.name}" open since ${a.worst.since}` : ''}`));
  } else {
    const ceiling = data.workflow
      ? declaredCeiling(data.workflow, a.worst ? a.worst.job : null)
      : { minutes: null, why: 'the fixture declares no workflow file' };
    if (ceiling.minutes !== null && a.quietMin < ceiling.minutes) {
      console.log(line(data.run, 'working', `quiet ${a.quietMin} minutes, inside the ${ceiling.minutes}-minute ceiling this workflow declares (${ceiling.why}); the log was not read`));
    } else {
      const log = data.log || {};
      if (log.error) {
        unmeasured += 1;
        console.error(line(data.run, 'COULD-NOT-RUN', `quiet ${a.quietMin} minutes and past the ceiling (${ceiling.why}), and ${log.error}. Silence was not measured`));
      } else {
        const at = log.last_at ? new Date(log.last_at).getTime()
          : log.lines ? newestStamp(log.lines.join('\n')) : null;
        if (at === null) {
          unmeasured += 1;
          console.error(line(data.run, 'COULD-NOT-RUN', `quiet ${a.quietMin} minutes and past the ceiling (${ceiling.why}), and the fixture carries no log line to read. Silence was not measured`));
        } else {
          const silentMin = minutes(nowF - at);
          if (silentMin >= SILENCE) {
            findings += 1;
            console.log(line(data.run, 'SILENT', a.worst
              ? `step ${a.worst.number} "${a.worst.name}" has said nothing for ${silentMin} minutes (its last log line is ${new Date(at).toISOString()}, open since ${a.worst.since}); the run's own updated_at was ${a.quietMin} minutes ago`
              : `the log has said nothing for ${silentMin} minutes`));
          } else {
            console.log(line(data.run, 'working', `the log printed ${silentMin} minutes ago, so the step is talking even though its updated_at is ${a.quietMin} minutes old`));
          }
        }
      }
    }
  }
} else {
  if (!TOKEN) {
    console.error('COULD-NOT-RUN: no GH_TOKEN, so no run could be read. Silence cannot be measured from nothing.');
    process.exit(3);
  }
  /* AN EMPTY LIST IS AN ANSWER, NOT A BLIND SPOT. Until 2026-12-28 this fell through to the `!checked`
     guard below and exited 3 whenever no run happened to be in progress - which is most of the time - so
     the gate reddened every hygiene push with "no in-progress run was read, so this measured nothing".
     Nothing running is the state this check wants to find. What must exit 3 is the list itself failing to
     answer, so that is caught here and named. */
  let runs;
  try {
    runs = ONE_RUN
      ? [await api(`/repos/${REPO}/actions/runs/${ONE_RUN}`)]
      : (await api(`/repos/${REPO}/actions/runs?status=in_progress&per_page=50`)).workflow_runs || [];
  } catch (e) {
    console.error(`COULD-NOT-RUN: the in-progress run list could not be read (${e.message}), so silence was not measured`);
    process.exit(3);
  }
  if (!ONE_RUN && runs.length === 0) {
    console.log('silent-run-watchdog: the list was read and no run is in progress, so none can be silent');
    process.exit(0);
  }
  for (const run of runs) {
    const jobs = (await api(`/repos/${REPO}/actions/runs/${run.id}/jobs?per_page=100`)).jobs || [];
    const a = assess(run, jobs, now);
    checked += 1;
    if (a.quietMin < SILENCE) {
      if (VERBOSE) console.log(line(run, 'working', `quiet ${a.quietMin} minutes, threshold ${SILENCE}`));
      continue;
    }
    const ceiling = await ceilingFor(run, a.worst);
    if (ceiling.minutes !== null && a.quietMin < ceiling.minutes) {
      if (VERBOSE) console.log(line(run, 'working', `quiet ${a.quietMin} minutes, inside the ${ceiling.minutes}-minute ceiling this workflow declares (${ceiling.why}); the log was not read`));
      continue;
    }
    try {
      const at = await lastLogActivity(run, a.worst);
      const silentMin = minutes(now - at);
      if (silentMin >= SILENCE) {
        findings += 1;
        console.log(line(run, 'SILENT', a.worst
          ? `step ${a.worst.number} "${a.worst.name}" has said nothing for ${silentMin} minutes (its last log line is ${new Date(at).toISOString()}, open since ${a.worst.since}); past the ceiling (${ceiling.why})`
          : `the log has said nothing for ${silentMin} minutes`));
      } else if (VERBOSE) {
        console.log(line(run, 'working', `the log printed ${silentMin} minutes ago, so the step is talking even though the run has been quiet ${a.quietMin} minutes`));
      }
    } catch (e) {
      unmeasured += 1;
      console.error(line(run, 'COULD-NOT-RUN', `quiet ${a.quietMin} minutes and past the ceiling (${ceiling.why}), and ${e.message}. Silence was not measured`));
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
if (unmeasured) {
  console.error(`COULD-NOT-RUN: ${unmeasured} run(s) could not be read for silence, so this is not a pass`);
  process.exit(3);
}
console.log(`silent-run-watchdog: ${checked} run(s) read, none silent for ${SILENCE} minutes`);
