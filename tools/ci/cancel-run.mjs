#!/usr/bin/env node
/* Cancelling a run cancels everything waiting on it.
 *
 * On 2026-12-14 the download-page queue had five runs stacked, four of them on trees that could only
 * fail on a look guard that had been given no class. Clearing them looked free. It was not: the EON
 * site deploy had cut its web release, asked downloads-page.yml for the feed rebuild that writes the
 * /latest rules, and was sitting in a wait loop on run 49267270540. The cancel turned that wait into
 * "COULD-NOT-RUN: the feed rebuild run 49267270540 concluded 'cancelled'" - a correct red on a lane
 * whose own work was fine, caused by housekeeping somewhere else.
 *
 * So the cancel path gets a refusal instead of a memory. Two things it can know:
 *
 *   1. A SHARED run is one other runs wait on. The feed rebuild and the pins are the two that are
 *      waited on by name in other workflows (the EON deploy says "the feed rebuild is run N; the rule
 *      waits on it"), so they are listed here and refused. Not cancelled-after-a-warning: refused.
 *   2. For everything else the API cannot say who is waiting - there is no "waiting on run X"
 *      endpoint - so the script prints the run it is about to cancel, the two ways a run is waited on,
 *      and requires --yes. It says what it cannot see rather than implying it checked.
 *
 * Usage:
 *   node tools/ci/cancel-run.mjs <run-id> [--repo owner/name] [--yes] [--cancel] [--self-test]
 *
 * Default is a dry run: it decides, prints, and cancels nothing. --cancel with --yes performs it.
 */
import { execFileSync } from 'node:child_process';

const SHARED = new Map([
  ['downloads-page.yml', 'the feed rebuild - every lane whose release needs a /latest rule waits on it, by run id'],
  ['pins-follow-releases.yml', 'the pins - the site deploy waits on the receipt this run writes'],
]);

const args = process.argv.slice(2);
const runId = args.find((a) => /^\d+$/.test(a)) || '';
const flag = (n) => args.includes(n);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};

function judge({ workflowFile, yes, cancel }) {
  const shared = SHARED.get(workflowFile);
  if (shared) {
    return { ok: false, code: 2, why: `REFUSED: ${workflowFile} is a shared run - ${shared}. Cancelling it does not clear a queue, it turns another lane's wait into a COULD-NOT-RUN that names this cancel. Let it finish; if it must be replaced, dispatch the replacement first and cancel nothing.` };
  }
  if (!yes) return { ok: false, code: 1, why: 'REFUSED: no --yes, so nothing was cancelled. The API cannot say which runs are waiting on this one; read the run, then pass --yes if it is safe.' };
  if (!cancel) return { ok: true, code: 0, why: 'DRY RUN: every check passed and nothing was cancelled. Pass --cancel to perform it.' };
  return { ok: true, code: 0, why: 'CANCELLING' };
}

function selfTest() {
  const cases = [
    ['a feed rebuild is refused', { workflowFile: 'downloads-page.yml', yes: true, cancel: true }, false, 2],
    ['a pins run is refused', { workflowFile: 'pins-follow-releases.yml', yes: true, cancel: true }, false, 2],
    ['an ordinary run without --yes is refused', { workflowFile: 'hygiene-checks.yml', yes: false, cancel: true }, false, 1],
    ['an ordinary run with --yes is a dry run until --cancel', { workflowFile: 'hygiene-checks.yml', yes: true, cancel: false }, true, 0],
    ['an ordinary run with --yes --cancel cancels', { workflowFile: 'hygiene-checks.yml', yes: true, cancel: true }, true, 0],
  ];
  let pass = 0;
  for (const [name, input, wantOk, wantCode] of cases) {
    const got = judge(input);
    const good = got.ok === wantOk && got.code === wantCode;
    console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${good ? '' : ` - got ok=${got.ok} code=${got.code}`}`);
    if (good) pass += 1;
  }
  console.log(`${pass}/${cases.length}`);
  process.exit(pass === cases.length ? 0 : 1);
}

if (flag('--self-test')) selfTest();

if (!runId) {
  console.error('usage: node tools/ci/cancel-run.mjs <run-id> [--repo owner/name] [--yes] [--cancel] [--self-test]');
  console.error('COULD-NOT-RUN: no run id was given, so nothing was looked at and nothing was cancelled');
  process.exit(3);
}

const repo = opt('--repo', 'aethongroup/aethon-desktop');
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
if (!token) {
  console.error('COULD-NOT-RUN: GITHUB_TOKEN is not set, so the run could not be read and nothing was cancelled');
  process.exit(3);
}

const gh = (path) =>
  JSON.parse(
    execFileSync('curl', ['-fsSL', '-H', `Authorization: Bearer ${token}`, '-H', 'Accept: application/vnd.github+json', `https://api.github.com${path}`], { encoding: 'utf8' }),
  );

let run;
try {
  run = gh(`/repos/${repo}/actions/runs/${runId}`);
} catch (e) {
  console.error(`COULD-NOT-RUN: run ${runId} in ${repo} could not be read (${String(e.message).split('\n')[0]}), so nothing was cancelled`);
  process.exit(3);
}

const workflowFile = String(run.path || '').split('/').pop();
console.log(`run ${runId}: ${run.name} - ${run.status}${run.conclusion ? '/' + run.conclusion : ''} on ${String(run.head_sha || '').slice(0, 8)} (${workflowFile})`);
console.log(`known to be waited on by name: ${[...SHARED.keys()].join(', ')}`);

const verdict = judge({ workflowFile, yes: flag('--yes'), cancel: flag('--cancel') });
console.log(verdict.why);
if (!verdict.ok) process.exit(verdict.code);

if (flag('--cancel')) {
  const out = execFileSync('curl', ['-fsSL', '-X', 'POST', '-H', `Authorization: Bearer ${token}`, '-H', 'Accept: application/vnd.github+json', `https://api.github.com/repos/${repo}/actions/runs/${runId}/cancel`], { encoding: 'utf8' });
  console.log(`cancelled ${runId}: ${out.slice(0, 120)}`);
}
