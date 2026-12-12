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

if (!RUN || !/^\d+$/.test(RUN)) {
  console.log('FAIL: no run id was given, so nothing can be said about what published');
  process.exit(1);
}

if (!SITE) {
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

let run = await api(`/actions/runs/${RUN}`);
if (run && run.message) {
  console.log(`COULD-NOT-RUN: run ${RUN} could not be read (${run.message}), so what published is unknown. This is not the publisher failing; nothing was measured.`);
  process.exit(3);
}
if (run && !run.conclusion && UNFINISHED.has(String(run.status || ''))) {
  const deadline = Date.now() + WAIT_MS;
  let status = run.status;
  while (Date.now() < deadline) {
    await sleep(POLL_MS);
    run = await api(`/actions/runs/${RUN}`);
    if (run && run.message) {
      console.log(`COULD-NOT-RUN: run ${RUN} could not be read on a later poll (${run.message}), so what published is unknown.`);
      process.exit(3);
    }
    status = run && run.status;
    if (run && run.conclusion) break;
  }
  if (!run || !run.conclusion) {
    console.log(`COULD-NOT-RUN: run ${RUN} was still ${status} after ${Math.round(WAIT_MS / 60000)} minute(s) of waiting, so it has not published or failed yet. The queue is the reason to wait longer, not to call it a failure.`);
    process.exit(3);
  }
}
if (!run || !run.conclusion) {
  console.log(`COULD-NOT-RUN: run ${RUN} answered without a conclusion and without a status this file knows, so nothing was measured.`);
  process.exit(3);
}
if (run.conclusion === 'success') {
  console.log(`run ${RUN} succeeded: ${run.head_sha}`);
  process.exit(0);
}
if (run.conclusion !== 'cancelled') {
  console.log(`FAIL: run ${RUN} ended ${run.conclusion}`);
  process.exit(1);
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
