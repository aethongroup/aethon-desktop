#!/usr/bin/env node
// Did a publisher run that did not end green actually fail?
//
// Since the deploy became a job behind the `edge-deploy` concurrency group, a run whose deploy is still
// waiting when a newer run queues is replaced: GitHub cancels the waiting job, and the run ends
// `cancelled`. That is the queue working, not a failure, and every watcher that reads a run's conclusion
// as pass/fail would now go red on it - feed-freshness waiting on the run it dispatched, the Worker
// deploy lane, the FORGE feed check.
//
// So the question is not "what conclusion did this run reach" but "did the newest generation publish".
// The edge's build.json answers it: if it serves a generation from a run newer than this one that ended
// green, this run was replaced and the feed it wanted published is live. If it does not, this run was
// cancelled and nothing took its place, which is a real failure.
//
// usage: node tools/release/page-run-verdict.mjs <run-id>
// exit 0: published, or replaced by a newer green generation that is live
// exit 1: failed, or cancelled with nothing newer serving
const RUN = process.argv[2];
const SITE = process.env.SITE || '';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const REPO = process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop';

const SELF_TEST = process.argv.includes('--self-test');
if (!SELF_TEST && (!RUN || !/^\d+$/.test(RUN))) {
  console.log('FAIL: no run id was given, so nothing can be said about what published');
  process.exit(1);
}

if (!SELF_TEST && !SITE) {
  console.log('FAIL: SITE is not set, so which site\'s build.json says what published is unknown. The caller names it: SITE=https://<site> node tools/release/page-run-verdict.mjs <run-id>');
  process.exit(1);
}

const api = async (path) => {
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    headers: { accept: 'application/vnd.github+json', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
    signal: AbortSignal.timeout(20000),
  });
  return res.json();
};

/* A run that has not concluded is a question that could not be answered yet, not a publisher that
   failed. On 2026-12-12 this line said "FAIL: run 48951544849 could not be read (no conclusion)" while
   the run was still queued behind a deep queue - a red that sends the next person to the publisher when
   the truth is "nobody has looked yet". So an unread run waits a bounded while for a conclusion and then
   says COULD-NOT-RUN with exit 3, and only a run that concluded badly is a failure. */
const UNFINISHED = new Set(['queued', 'in_progress', 'waiting', 'pending', 'requested']);
const WAIT_MS = Number(process.env.VERDICT_WAIT_SECONDS || 360) * 1000;
const POLL_MS = 15000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* The decision, as a function of what the API said, so --self-test can drive every ending with no network.
   Nothing here fetches: the caller hands it a run object and gets back the exit code and the line. */
export function verdictOf(run, id) {
  const n = id || RUN;
  if (!run || run.message) {
    return { code: 3, line: `COULD-NOT-RUN: run ${n} could not be read (${(run && run.message) || 'no answer'}), so what published is unknown. This is not the publisher failing; nothing was measured.` };
  }
  if (!run.conclusion && UNFINISHED.has(String(run.status || ''))) {
    return { code: 3, line: `COULD-NOT-RUN: run ${n} is still ${run.status}, so it has not published or failed yet. The queue is the reason to wait longer, not to call it a failure.`, unfinished: true };
  }
  if (!run.conclusion) {
    return { code: 3, line: `COULD-NOT-RUN: run ${n} answered without a conclusion and without a status this file knows, so nothing was measured.` };
  }
  if (run.conclusion === 'success') return { code: 0, line: `run ${n} succeeded: ${run.head_sha || ''}` };
  if (run.conclusion !== 'cancelled') return { code: 1, line: `FAIL: run ${n} ended ${run.conclusion}` };
  return { code: 'cancelled', line: '' };
}

if (process.argv.includes('--self-test')) {
  let n = 0;
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
  let v = verdictOf({ message: 'Not Found' }, 1);
  ok(v.code === 3 && /could not be read/.test(v.line), 'a run that cannot be read is could-not-run, not a failure');
  v = verdictOf({ status: 'in_progress', conclusion: null }, 2);
  ok(v.code === 3 && v.unfinished === true && /still in_progress/.test(v.line), 'a run still in the queue is could-not-run and says which status');
  v = verdictOf({ status: 'queued', conclusion: null }, 3);
  ok(v.code === 3 && /still queued/.test(v.line), 'queued counts as unfinished too');
  v = verdictOf({ status: 'weird', conclusion: null }, 4);
  ok(v.code === 3 && /without a conclusion/.test(v.line), 'a status this file does not know is could-not-run rather than a guess');
  v = verdictOf(null, 5);
  ok(v.code === 3, 'no answer at all is could-not-run');
  v = verdictOf({ conclusion: 'failure' }, 6);
  ok(v.code === 1 && /ended failure/.test(v.line), 'a run that concluded badly is still a failure');
  v = verdictOf({ conclusion: 'timed_out' }, 7);
  ok(v.code === 1, 'a timeout is a failure, not a could-not-run');
  v = verdictOf({ conclusion: 'success', head_sha: 'abc123' }, 8);
  ok(v.code === 0 && /succeeded: abc123/.test(v.line), 'a green run is a pass and names the commit');
  v = verdictOf({ conclusion: 'cancelled' }, 9);
  ok(v.code === 'cancelled', 'a cancelled run is handed to the edge question, not decided here');
  console.log(`\nself-test: ${n} checks passed, and every ending this file can reach is driven from a fixture`);
  process.exit(0);
}

let run = await api(`/actions/runs/${RUN}`);
let v = verdictOf(run, RUN);
if (v.unfinished) {
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    await sleep(POLL_MS);
    run = await api(`/actions/runs/${RUN}`);
    v = verdictOf(run, RUN);
    if (!v.unfinished) break;
  }
  if (v.unfinished) {
    v = { code: 3, line: `COULD-NOT-RUN: run ${RUN} was still ${run && run.status} after ${Math.round(WAIT_MS / 60000)} minute(s) of waiting, so it has not published or failed yet. The queue is the reason to wait longer, not to call it a failure.` };
  }
}
if (v.code !== 'cancelled') {
  console.log(v.line);
  process.exit(v.code);
}

let live = '';
try {
  const res = await fetch(`${SITE}/build.json`, { signal: AbortSignal.timeout(20000) });
  live = (await res.json()).commit || '';
} catch (e) {
  live = '';
}
if (!live) {
  console.log(`FAIL: run ${RUN} was cancelled and the edge's build.json could not be read, so whether a newer generation took its place cannot be said`);
  process.exit(1);
}

let newer = [];
let pageFull = false;
// pagination-cap-ok: the loop stops at the first short page, and a full tenth page is a loud failure
// rather than a list read as the whole of it - the newest green run is always near the top.
for (let page = 1; page <= 10; page++) {
  const list = await api(`/actions/workflows/downloads-page.yml/runs?per_page=100&page=${page}`);
  const runs = Array.isArray(list?.workflow_runs) ? list.workflow_runs : null;
  if (!runs) {
    console.log(`FAIL: the run list (page ${page}) could not be read (${list?.message || 'no workflow_runs'}), so whether a newer green run replaced ${RUN} cannot be said`);
    process.exit(1);
  }
  newer = runs.filter((r) => r.id > Number(RUN) && r.conclusion === 'success' && r.head_sha === live);
  pageFull = runs.length === 100;
  if (newer.length || !pageFull) break;
}
if (!newer.length && pageFull) {
  console.log(`FAIL: ten pages of 100 runs were all full and none carried a green run serving ${live}, so whether one replaced ${RUN} cannot be said from this listing`);
  process.exit(1);
}
if (newer.length) {
  console.log(`REPLACED IN THE DEPLOY QUEUE: run ${RUN} was cancelled, and the generation that published is ${live} from run ${newer[0].id}. This is the queue working, not a failure.`);
  process.exit(0);
}
console.log(`FAIL: run ${RUN} was cancelled and the edge serves ${live}, which no newer green run published - nothing replaced it`);
process.exit(1);
