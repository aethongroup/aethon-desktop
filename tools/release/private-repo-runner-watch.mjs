#!/usr/bin/env node
/* Which private repositories have actually run a check lately, and which have gone quiet.
 *
 * WHY. Measured 2026-12-24: the same workflow file, in the same organisation, in the same two minutes.
 *
 *   forge (private), dispatched 07:24:29Z: run 51535535180 - failure, runner_name "", 0 steps, no log blob
 *   eon   (public),  dispatched 07:26:11Z: run 51535848389 - success, runner "GitHub Actions 1000170677",
 *                                          8 steps
 *
 * So the repositories are not broken and the workflows are not broken: a runner never arrives for a private
 * repository, which is the account's private-repo minutes or spending limit. The consequence is worse than one
 * red job - forge, overdrive, prism and lucid have run no check at all since 9 December, so every green anyone
 * quotes from them is the last thing they recorded.
 *
 * Nothing inside a repo with no runner can report this: the workflow that would complain cannot start either.
 * So this runs from a public repository, which always gets a runner, and asks the API instead.
 *
 * THE ROW NAMES THE LAST RUN THAT HAD A RUNNER. The newest run is a no-runner failure, and printing it would
 * read as "it ran and failed" - the opposite of what is true.
 *
 *   node tools/release/private-repo-runner-watch.mjs [--table FILE] [--cutoff-hours N] [--json]
 *
 * EXIT. 0 every watched repository has had a runner inside the cutoff and every off repository is declared;
 * 1 a watched repository is dark, or a repository is in no row; 3 the table or the API could not be read, so
 * nothing was measured - never a pass.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const has = (n) => args.includes('--' + n);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const TABLE = path.resolve(opt('table', path.join(HERE, 'private-repo-runner-watch.tsv')));
const CUTOFF_H = Number(opt('cutoff-hours', '36'));
const JSON_OUT = has('json');
/* A FAILURE WHOSE FINDING LIVES ONLY IN THE STEP LOG IS A FAILURE NOBODY READS. Measured 2026-12-26: this
 * tool named three dark repositories in its own output while the run page said only "Process completed with
 * exit code 1", so the one sentence a person sees carried no finding. An annotation puts the finding where
 * the run page shows it. On inside Actions, and forced with --annotate so the selftest can prove the text
 * without pretending to be CI. */
const ANNOTATE = has('annotate') || process.env.GITHUB_ACTIONS === 'true';
const esc = (t) => String(t).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const ORG = opt('org', 'aethongroup');

/* THE DATA SOURCE IS INJECTABLE SO THE INSTRUMENT CAN BE PROVED. A watchdog that has only ever been run against
   a live API has not shown that it fails when a repository goes dark - and the whole point of it is the failing
   direction. --fixture-dir maps each URL this script asks for onto a file, so --selftest can hold a repository
   that has a runner beside one that does not. */
const FIXTURE_DIR = opt('fixture-dir', '');

function gh(url) {
  if (FIXTURE_DIR) {
    const name = url
      .replace(/^repos\/[^/]+\//, '')
      .replace(/\/actions\/runs\/(\d+)\/jobs$/, '.$1.jobs.json')
      .replace(/\/actions\/runs\?per_page=30$/, '.runs.json')
      .replace(/\//g, '_');
    const f = path.join(FIXTURE_DIR, name);
    if (!fs.existsSync(f)) throw new Error('no fixture for ' + url + ' (looked for ' + f + ')');
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  }
  try {
    return JSON.parse(execFileSync('gh', ['api', url], { encoding: 'utf8', maxBuffer: 1 << 28 }));
  } catch (e) {
    const msg = (e.stderr || e.message || '').toString().trim().split('\n').slice(-1)[0];
    throw new Error(msg || 'gh api failed');
  }
}

if (has('selftest')) {
  const { spawnSync } = await import('node:child_process');
  const fsx = await import('node:fs');
  const osx = await import('node:os');
  const tmp = fsx.mkdtempSync(path.join(osx.tmpdir(), 'watch-'));
  const iso = (h) => new Date(Date.now() - h * 3600000).toISOString();
  // One repository whose newest run had a runner, one whose runs never did, one declared off.
  fsx.writeFileSync(path.join(tmp, 'green.runs.json'), JSON.stringify({ workflow_runs: [
    { id: 11, name: 'checks', created_at: iso(1), head_sha: 'a'.repeat(40), conclusion: 'success' }] }));
  fsx.writeFileSync(path.join(tmp, 'green.11.jobs.json'), JSON.stringify({ jobs: [
    { name: 'checks', runner_name: 'GitHub Actions 1', steps: [{ name: 'x' }] }] }));
  fsx.writeFileSync(path.join(tmp, 'dark.runs.json'), JSON.stringify({ workflow_runs: [
    { id: 21, name: 'checks', created_at: iso(2), head_sha: 'b'.repeat(40), conclusion: 'failure' },
    { id: 22, name: 'checks', created_at: iso(3), head_sha: 'b'.repeat(40), conclusion: 'failure' }] }));
  fsx.writeFileSync(path.join(tmp, 'dark.21.jobs.json'), JSON.stringify({ jobs: [{ name: 'checks', runner_name: '', steps: [] }] }));
  fsx.writeFileSync(path.join(tmp, 'dark.22.jobs.json'), JSON.stringify({ jobs: [{ name: 'checks', runner_name: '', steps: [] }] }));
  const table = path.join(tmp, 'table.tsv');
  fsx.writeFileSync(table, 'repo\texpect\tnote\ngreen\tchecks\tnothing\ndark\tchecks\tnothing\noffrepo\toff\tno workflows at all\n');
  // --annotate so the run-page text is proved here rather than only inside Actions: a failure whose finding
  // lives in the step log is what shipped on 26 Dec, and an annotation nobody asserts is the same defect with
  // a different name on it.
  const run = spawnSync(process.execPath, [new URL(import.meta.url).pathname, '--table', table, '--fixture-dir', tmp, '--annotate'], { encoding: 'utf8' });
  const out = (run.stdout || '') + (run.stderr || '');
  let badc = 0;
  const want = (cond, name) => { if (!cond) { console.log('FAIL ' + name); badc++; } else console.log('ok   ' + name); };
  want(run.status === 1, 'a dark repository makes the watch fail (exit ' + run.status + ')');
  want(/ok\s+green/.test(out), 'a repository whose newest run had a runner is reported ok');
  want(/DARK\s+dark:/.test(out), 'a repository whose runs never had a runner is named DARK');
  want(/OFF\s+offrepo:/.test(out), 'a repository declared off is printed as its own line, not as darkness');
  want(/last run with a runner 21/.test(out) === false, 'the no-runner run is never printed as the last run with a runner');
  want(/::error title=dark has run no check in 36h::dark: /.test(out), 'a dark repository carries an annotation naming it, not just a line in the log');
  want(/::error title=[^:]*::green/.test(out) === false, 'a repository that is running checks gets no annotation');
  fsx.rmSync(tmp, { recursive: true, force: true });
  process.exit(badc ? 1 : 0);
}

let rows;
try {
  rows = fs.readFileSync(TABLE, 'utf8').split('\n')
    .filter((l) => l.trim() && !l.startsWith('#') && !l.startsWith('repo\t'))
    .map((l) => { const [repo, expect, note] = l.split('\t'); return { repo: repo.trim(), expect: (expect || '').trim(), note: (note || '').trim() }; });
} catch (e) {
  console.log('COULD-NOT-RUN: the table ' + TABLE + ' cannot be read (' + e.message + '), so no repository was checked');
  process.exit(3);
}
if (!rows.length) { console.log('COULD-NOT-RUN: the table ' + TABLE + ' has no rows, so no repository was checked'); process.exit(3); }

const now = Date.now();
const out = [];
let bad = 0, unmeasured = 0;

for (const row of rows) {
  if (row.expect === 'off') {
    out.push({ repo: row.repo, state: 'off', note: row.note || 'declared off with no reason' });
    continue;
  }
  if (row.expect !== 'checks') {
    out.push({ repo: row.repo, state: 'unrowed', note: 'expect column says "' + row.expect + '", which is neither checks nor off' });
    bad++;
    continue;
  }
  let runs;
  try {
    // pagination-cap-ok: pagination-cap-ok: the watchdog reports over the newest 30 runs and says the number in every row it prints ("25 runs since without"), so the window is stated rather than assumed
    runs = gh('repos/' + ORG + '/' + row.repo + '/actions/runs?per_page=30').workflow_runs || [];
  } catch (e) {
    out.push({ repo: row.repo, state: 'unmeasured', note: 'the run list could not be read: ' + e.message });
    unmeasured++;
    continue;
  }
  if (!runs.length) {
    out.push({ repo: row.repo, state: 'idle', note: 'it has no workflow runs at all, so either it has no workflow of its own or it is switched off - say which in the table rather than leaving it silent' });
    bad++;
    continue;
  }
  // Walk back from the newest run to the newest one that actually had a runner.
  let lastWithRunner = null, noRunner = 0;
  for (const r of runs) {
    let jobs;
    try { jobs = gh('repos/' + ORG + '/' + row.repo + '/actions/runs/' + r.id + '/jobs').jobs || []; }
    catch (e) { out.push({ repo: row.repo, state: 'unmeasured', note: 'the jobs of run ' + r.id + ' could not be read: ' + e.message }); unmeasured++; jobs = null; }
    if (jobs === null) break;
    if (jobs.some((j) => j.runner_name && j.runner_name.trim())) { lastWithRunner = { run: r, jobs }; break; }
    noRunner++;
  }
  if (!lastWithRunner) {
    if (out.some((o) => o.repo === row.repo && o.state === 'unmeasured')) continue;
    out.push({ repo: row.repo, state: 'dark', note: 'none of its newest ' + noRunner + ' run(s) had a runner; newest run ' + runs[0].id + ' created ' + runs[0].created_at });
    bad++;
    continue;
  }
  const ageH = (now - Date.parse(lastWithRunner.run.created_at)) / 3600000;
  const rowOut = {
    repo: row.repo,
    state: ageH > CUTOFF_H ? 'dark' : 'ok',
    last_runner: {
      run: lastWithRunner.run.id,
      workflow: lastWithRunner.run.name,
      created: lastWithRunner.run.created_at,
      sha: (lastWithRunner.run.head_sha || '').slice(0, 12),
      conclusion: lastWithRunner.run.conclusion,
      runner: lastWithRunner.jobs.find((j) => j.runner_name && j.runner_name.trim()).runner_name,
    },
    runs_without_runner_since: noRunner,
    age_hours: Math.round(ageH * 10) / 10,
  };
  if (rowOut.state === 'dark') bad++;
  out.push(rowOut);
}

if (JSON_OUT) console.log(JSON.stringify({ cutoff_hours: CUTOFF_H, rows: out }, null, 1));
else {
  for (const o of out) {
    if (o.state === 'ok') console.log('ok    ' + o.repo + ': last run with a runner ' + o.last_runner.run + ' (' + o.last_runner.workflow + ') at ' + o.last_runner.created + ', sha ' + o.last_runner.sha + ', ' + o.last_runner.conclusion + ', runner ' + o.last_runner.runner + '; ' + o.runs_without_runner_since + ' run(s) since had no runner');
    else if (o.state === 'dark' && o.last_runner) console.log('DARK  ' + o.repo + ': last run with a runner ' + o.last_runner.run + ' (' + o.last_runner.workflow + ') at ' + o.last_runner.created + ', sha ' + o.last_runner.sha + ', ' + o.last_runner.conclusion + ' - ' + o.age_hours + 'h ago, cutoff ' + CUTOFF_H + 'h; ' + o.runs_without_runner_since + ' run(s) since then had no runner');
    else if (o.state === 'dark') console.log('DARK  ' + o.repo + ': ' + o.note);
    else if (o.state === 'idle') console.log('IDLE  ' + o.repo + ': ' + o.note);
    else if (o.state === 'off') console.log('OFF   ' + o.repo + ': ' + o.note);
    else if (o.state === 'unmeasured') console.log('COULD-NOT-RUN ' + o.repo + ': ' + o.note);
    else console.log('UNROWED ' + o.repo + ': ' + o.note);
  }
  if (ANNOTATE) {
    for (const o of out) {
      // One annotation per repository that is dark, unreadable or unrowed, each naming itself and what was
      // measured. A watch that cannot see a repository must fail naming it, not exit 1 with no words.
      if (o.state === 'dark') {
        const line = o.last_runner
          ? 'last run with a runner ' + o.last_runner.run + ' (' + o.last_runner.workflow + ') at ' + o.last_runner.created + ' - ' + o.age_hours + 'h ago, cutoff ' + CUTOFF_H + 'h; ' + o.runs_without_runner_since + ' run(s) since had no runner'
          : o.note;
        console.log('::error title=' + esc(o.repo + ' has run no check in ' + CUTOFF_H + 'h') + '::' + esc(o.repo + ': ' + line));
      } else if (o.state === 'unmeasured' || o.state === 'unrowed') {
        console.log('::error title=' + esc(o.repo + ' could not be watched') + '::' + esc(o.repo + ': ' + o.note));
      }
    }
  }
}
if (bad) { console.log('FAIL: ' + bad + ' watched private repository(ies) have not run a check inside ' + CUTOFF_H + 'h'); process.exit(1); }
if (unmeasured) { console.log('COULD-NOT-RUN: ' + unmeasured + ' repository(ies) could not be read, so this run does not say they are running checks'); process.exit(3); }
console.log('PASS: every watched private repository has had a runner inside ' + CUTOFF_H + 'h, and every off repository is declared');
process.exit(0);
