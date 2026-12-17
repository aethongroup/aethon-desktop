#!/usr/bin/env node
/* Read a workflow run's log, so no lane has to diagnose a red run from its artifacts.
 *
 * Why this exists. On 2026-12-14 a failing android run was diagnosed by re-running the tree's own stamp
 * script and reasoning about what the package would contain. The answer happened to be right; it could as
 * easily have been wrong, and it took far longer than reading the log. The log was not read because the
 * API endpoint refuses without a token and the job page renders its log outside the accessibility tree -
 * so this file says which of those two paths it used, and refuses to pretend when neither is available.
 *
 * Usage: node tools/release/run-log.mjs <run-id> [--job <name>] [--grep <text>] [--lines <n>]
 * Exit:  0 the log was read, 3 it could not be read (the message says what to set or do).
 */
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const runId = args[0];
if (!runId || !/^\d+$/.test(runId)) {
  console.log('usage: node tools/release/run-log.mjs <run-id> [--job <name>] [--grep <text>] [--lines <n>]');
  process.exit(3);
}
const flag = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const jobName = flag('job', '');
const grepFor = flag('grep', '');
const lineCount = Number(flag('lines', '0')) || 0;

const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const repo = process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop';

function tryGh() {
  try {
    execFileSync('gh', ['auth', 'status'], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function readWithGh() {
  const out = execFileSync('gh', ['run', 'view', String(runId), '--log', '--repo', repo], {
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: 256 * 1024 * 1024,
  });
  return out;
}

async function readWithToken() {
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' };
  const jobs = await (await fetch(`https://api.github.com/repos/${repo}/actions/runs/${runId}/jobs`, { headers })).json();
  if (!jobs.jobs) throw new Error(`the jobs list answered ${JSON.stringify(jobs).slice(0, 200)}`);
  const wanted = jobName ? jobs.jobs.filter((j) => j.name === jobName || j.name.includes(jobName)) : jobs.jobs;
  if (!wanted.length) throw new Error(`no job matching "${jobName}" in run ${runId}`);
  const parts = [];
  for (const j of wanted) {
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/jobs/${j.id}/logs`, { headers, redirect: 'follow' });
    if (!res.ok) throw new Error(`the log for job ${j.name} (${j.id}) answered ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    /* the endpoint answers a zip; a plain-text body is also possible depending on the route */
    if (buf.slice(0, 2).toString() === 'PK') {
      const { execFileSync: run } = await import('node:child_process');
      const fs = await import('node:fs');
      const os = await import('node:os');
      const path = await import('node:path');
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'run-log-'));
      const zip = path.join(tmp, 'logs.zip');
      fs.writeFileSync(zip, buf);
      run('unzip', ['-o', '-q', zip, '-d', tmp], { stdio: 'pipe' });
      const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
      for (const f of walk(tmp)) if (f.endsWith('.txt')) parts.push(fs.readFileSync(f, 'utf8'));
    } else {
      parts.push(buf.toString('utf8'));
    }
  }
  return parts.join('\n');
}

function filter(text) {
  let lines = text.split('\n');
  if (grepFor) {
    const keep = new Set();
    lines.forEach((l, i) => {
      if (l.includes(grepFor)) for (let k = Math.max(0, i - 2); k <= Math.min(lines.length - 1, i + 2); k++) keep.add(k);
    });
    lines = [...keep].sort((a, b) => a - b).map((i) => lines[i]);
  }
  if (lineCount) lines = lines.slice(-lineCount);
  return lines.join('\n');
}

try {
  if (tryGh()) {
    console.log(`# read with gh run view --log (run ${runId}, repo ${repo})`);
    console.log(filter(readWithGh()));
    process.exit(0);
  }
  if (token) {
    console.log(`# read with the API and GH_TOKEN (run ${runId}, repo ${repo})`);
    console.log(filter(await readWithToken()));
    process.exit(0);
  }
  console.log('COULD-NOT-MEASURE: no gh login and no GH_TOKEN/GITHUB_TOKEN in this environment, so the log was not read.');
  console.log('Set one of those and run this again. A lane without either can still read the log through the browser:');
  console.log('  open https://github.com/' + repo + '/actions/runs/<run-id>/job/<job-id>');
  console.log('  then, in the page, scroll the log container and read the text back - the log is rendered lazily, so');
  console.log('  it is only in the DOM once the failing step has been scrolled into view:');
  console.log('    const c=[...document.querySelectorAll("*")].filter(n=>n.scrollHeight>n.clientHeight+200).sort((a,b)=>b.scrollHeight-a.scrollHeight)[0];');
  console.log('    c.scrollTop=c.scrollHeight*0.55; then read document.body.innerText around the step name.');
  console.log('That is how the 2.2.48 channel-version failure was read on 2026-12-14: the log said the planted');
  console.log('package was refused and the store APK packaged 2.2.48, and named the channel APK as the failure.');
  process.exit(3);
} catch (e) {
  console.log(`COULD-NOT-MEASURE: ${e.message}`);
  process.exit(3);
}
