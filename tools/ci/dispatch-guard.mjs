#!/usr/bin/env node
/*
 * Before dispatching a workflow, ask whether one is already waiting for this ref.
 *
 * Why this exists: measured 2026-12-15, this repository created 148 runs in thirty minutes - 48 push, 30
 * workflow_run, 49 workflow_dispatch, 15 release, 6 schedule - from 29 pushed commits, while the account
 * starts about 13 jobs at once. Half of that traffic was lanes dispatching a workflow whose previous
 * dispatch was still queued. A second dispatch does not make the first one faster; it takes the slot the
 * first one was waiting for, and then the third takes the second's.
 *
 * The question a lane should ask is one API read: is there a run of this workflow on this ref that has not
 * started or has not finished? If yes, wait for it - its answer covers the same tree unless the tree moved.
 *
 * Exit codes, the same three this repository uses everywhere:
 *   0  CLEAR - nothing queued or running for this workflow on this ref, so a dispatch starts work rather
 *      than joining a queue.
 *   1  REFUSED - a run is queued or in progress. The line names its id, its status and how long it has been
 *      waiting, so a lane can decide to wait rather than to dispatch.
 *   3  COULD-NOT-RUN - the answer could not be read. A guard that passes because it could not check is the
 *      fault this file exists to refuse, so this is never 0.
 *   2  usage.
 *
 * Usage:
 *   node tools/ci/dispatch-guard.mjs --workflow .github/workflows/lucid-build-mac.yml [--ref main]
 *   node tools/ci/dispatch-guard.mjs --workflow lucid-build-mac.yml --json
 *   node tools/ci/dispatch-guard.mjs --self-test
 */
import { execFileSync } from 'node:child_process';

const USAGE =
  'usage: dispatch-guard.mjs --workflow <path|name> [--ref <branch>] [--repo owner/name] [--json] | --self-test';

function parse(argv) {
  const out = { ref: 'main', repo: process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--workflow') out.workflow = argv[++i];
    else if (a === '--ref') out.ref = argv[++i];
    else if (a === '--repo') out.repo = argv[++i];
    else if (a === '--json') out.json = true;
    else if (a === '--self-test') out.selfTest = true;
    else return { error: a };
  }
  return out;
}

// The decision, with no network in it, so the self-test can prove every branch.
export function decide(runs, nowMs) {
  const live = (runs || []).filter((r) =>
    ['queued', 'in_progress', 'pending', 'waiting', 'requested'].includes(r.status)
  );
  if (live.length === 0) {
    return { code: 0, line: 'CLEAR: nothing queued or running for this workflow on this ref, so a dispatch starts work rather than joining a queue' };
  }
  // The oldest live run is the one a lane would be duplicating; name the newest too when there are several,
  // because a queue of five is a different decision from a queue of one.
  const sorted = live.slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const oldest = sorted[0];
  const ageMin = Math.max(0, Math.round((nowMs - Date.parse(oldest.created_at)) / 60000));
  const detail = sorted
    .map((r) => `${r.id} (${r.status}, ${Math.max(0, Math.round((nowMs - Date.parse(r.created_at)) / 60000))}m)`)
    .join(', ');
  return {
    code: 1,
    line:
      `REFUSED: ${live.length} run(s) of this workflow on this ref have not finished - ${detail}. ` +
      `The oldest has been waiting ${ageMin} minute(s). Wait for it instead of dispatching: a second dispatch takes the slot the first one is waiting for.`,
    oldest,
    live: live.length,
    ageMin,
  };
}

function api(url, token) {
  const out = execFileSync(
    'curl',
    ['-sS', '-H', `Authorization: Bearer ${token}`, '-H', 'Accept: application/vnd.github+json', url],
    { encoding: 'utf8' }
  );
  return JSON.parse(out);
}

function main() {
  const args = parse(process.argv.slice(2));
  if (args.error) {
    console.error(`unknown argument ${args.error}`);
    console.error(USAGE);
    process.exit(2);
  }
  if (args.selfTest) return selfTest();
  if (!args.workflow) {
    console.error(USAGE);
    process.exit(2);
  }
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) {
    console.log('COULD-NOT-RUN: no GH_TOKEN or GITHUB_TOKEN in the environment, so whether a run is already waiting was not measured');
    process.exit(3);
  }
  const wf = args.workflow.split('/').pop();
  // pagination-cap-ok: asks whether this workflow already has a run on this branch, and a truncated read can only under-count - finding one is still true, and the guard acts only on finding one
  const url = `https://api.github.com/repos/${args.repo}/actions/workflows/${encodeURIComponent(wf)}/runs?branch=${encodeURIComponent(args.ref)}&per_page=30`;
  let runs;
  try {
    const body = api(url, token);
    if (!Array.isArray(body.workflow_runs)) {
      console.log(`COULD-NOT-RUN: the API answered without a workflow_runs list for ${wf} on ${args.ref}`);
      process.exit(3);
    }
    runs = body.workflow_runs;
  } catch (e) {
    console.log(`COULD-NOT-RUN: the runs for ${wf} on ${args.ref} could not be read (${String(e.message || e).slice(0, 160)})`);
    process.exit(3);
  }
  const d = decide(runs, Date.now());
  if (args.json) {
    console.log(JSON.stringify({ code: d.code, line: d.line, live: d.live || 0, oldest: d.oldest ? { id: d.oldest.id, status: d.oldest.status, created_at: d.oldest.created_at } : null }, null, 2));
  } else {
    console.log(d.line);
  }
  process.exit(d.code);
}

function selfTest() {
  const now = Date.parse('2026-12-15T16:00:00Z');
  const cases = [
    ['nothing at all', [], 0],
    ['only finished runs', [{ id: 1, status: 'completed', created_at: '2026-12-15T15:00:00Z' }], 0],
    ['one queued', [{ id: 49580000001, status: 'queued', created_at: '2026-12-15T15:55:00Z' }], 1],
    ['one in progress', [{ id: 49580000002, status: 'in_progress', created_at: '2026-12-15T15:50:00Z' }], 1],
    ['a finished run beside a queued one', [
      { id: 3, status: 'completed', created_at: '2026-12-15T15:00:00Z' },
      { id: 49580000003, status: 'queued', created_at: '2026-12-15T15:58:00Z' },
    ], 1],
    ['a pending run', [{ id: 49580000004, status: 'pending', created_at: '2026-12-15T15:40:00Z' }], 1],
  ];
  let bad = 0;
  for (const [label, runs, want] of cases) {
    const d = decide(runs, now);
    if (d.code !== want) {
      bad++;
      console.error(`self-test FAILED: ${label} answered ${d.code}, expected ${want} - ${d.line}`);
    }
  }
  // The refusal must carry the id and the age, or a lane cannot tell which run to wait for.
  const d = decide([{ id: 49580000009, status: 'queued', created_at: '2026-12-15T15:30:00Z' }], now);
  if (!String(d.line).includes('49580000009') || !String(d.line).includes('30 minute')) {
    bad++;
    console.error(`self-test FAILED: the refusal did not name the run and its age - ${d.line}`);
  }
  if (bad) {
    console.error(`self-test FAILED: ${bad} case(s)`);
    process.exit(1);
  }
  console.log('self-test: a clear ref passes, a queued run refuses and names its id and age, an in-progress run refuses, a pending run refuses, and a finished run alone is clear');
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
