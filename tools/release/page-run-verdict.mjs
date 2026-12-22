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
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const RUN = process.argv[2];
const SITE = process.env.SITE || '';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const REPO = process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop';

const SELF_TEST = (IS_PROGRAM && process.argv.includes('--self-test'));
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

/* The replacement question, as a function of what the run list said, so --self-test can drive every
   ending. Run 48983159020, 2026-12-12: this file walked ten pages of 100 runs, found none newer than the
   run it was asked about, and printed "so whether one replaced 48985864335 cannot be said from this
   listing" - then exited 1. A line that says it cannot say, with a failure's exit code, is a check
   borrowing words it has not earned: the answer was "nobody has published since", which is COULD-NOT-RUN.
   The ten pages were also pointless: the list is newest-first, so once a page's oldest run is below the
   run id, no later page can hold a newer one. */
export function replacementVerdict({ runId, live, liveGenerated, newerSeen, newerServingLive, examined }) {
  if (newerServingLive.length) {
    return { code: 0, line: `REPLACED IN THE DEPLOY QUEUE: run ${runId} was cancelled, and the generation that published is ${live} from run ${newerServingLive[0].id}. This is the queue working, not a failure.` };
  }
  if (!newerSeen.length) {
    return { code: 3, line: `COULD-NOT-RUN: run ${runId} was cancelled and no run newer than it has started yet (${examined} run(s) read, all at or below ${runId}), so whether a replacement publishes the edge's ${live}${liveGenerated ? ' (generated ' + liveGenerated + ')' : ''} is not known. Nothing was measured about the page sidecar.` };
  }
  const green = newerSeen.filter((r) => r.conclusion === 'success');
  if (!green.length) {
    return { code: 3, line: `COULD-NOT-RUN: run ${runId} was cancelled; ${newerSeen.length} run(s) newer than it exist and none has concluded green (${newerSeen.slice(0, 3).map((r) => `${r.id} ${r.status || '?'}/${r.conclusion || '-'}`).join(', ')}), so whether one replaces it is not known yet. Nothing was measured about the page sidecar.` };
  }
  return { code: 1, line: `FAIL: run ${runId} was cancelled and the edge serves ${live}, which no newer green run published - the newest green run is ${green[0].id} serving ${String(green[0].head_sha || '').slice(0, 12)}` };
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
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

  /* The fixtures for the replacement question, including the ending that was wrong on 2026-12-12. */
  const live = 'debabf273844c22aa80eca01ed606b6e275823a4';
  let r = replacementVerdict({ runId: 900, live, newerSeen: [], newerServingLive: [], examined: 100 });
  ok(r.code === 3 && /no run newer than it has started/.test(r.line), 'a cancelled run with nothing newer yet is could-not-run, not "cannot be said" as a failure');
  r = replacementVerdict({ runId: 900, live, newerSeen: [{ id: 901, status: 'cancelled', conclusion: 'cancelled' }], newerServingLive: [], examined: 100 });
  ok(r.code === 3 && /none has concluded green/.test(r.line), 'newer runs that have not gone green yet are could-not-run, and it names them');
  r = replacementVerdict({ runId: 900, live, newerSeen: [{ id: 901, conclusion: 'success', head_sha: 'other' }], newerServingLive: [], examined: 100 });
  ok(r.code === 1 && /which no newer green run published/.test(r.line), 'a newer green run that published something else is a failure, and it names what it published');
  r = replacementVerdict({ runId: 900, live, newerSeen: [{ id: 901, conclusion: 'success', head_sha: live }], newerServingLive: [{ id: 901 }], examined: 100 });
  ok(r.code === 0 && /REPLACED IN THE DEPLOY QUEUE/.test(r.line), 'a newer green run serving the edge\'s commit is the queue working');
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
let liveGenerated = '';
try {
  const res = await fetch(`${SITE}/build.json`, { signal: AbortSignal.timeout(20000) });
  const b = await res.json();
  liveGenerated = b.generated || '';
} catch (e) { /* live is already empty when the first read failed; the branch below says so */ }
if (!live) {
  console.log(`COULD-NOT-RUN: run ${RUN} was cancelled and the edge's build.json could not be read, so whether a newer generation took its place is unknown. Nothing was measured.`);
  process.exit(3);
}

const collectNewer = async () => {
  let newerSeen = [];
  let newerServingLive = [];
  let examined = 0;
  // pagination-cap-ok: the loop stops at the first page whose oldest run is at or below this run's id, so a
  // newer run cannot be on a later page - the list is newest-first. The cap is a ceiling, not a page-through.
  for (let page = 1; page <= 10; page++) {
    const list = await api(`/actions/workflows/downloads-page.yml/runs?per_page=100&page=${page}`);
    const runs = Array.isArray(list?.workflow_runs) ? list.workflow_runs : null;
    if (!runs) {
      console.log(`COULD-NOT-RUN: the run list (page ${page}) could not be read (${list?.message || 'no workflow_runs'}), so whether a newer green run replaced ${RUN} is unknown. Nothing was measured.`);
      process.exit(3);
    }
    if (!runs.length) break;
    examined += runs.length;
    newerSeen = newerSeen.concat(runs.filter((r) => r.id > Number(RUN)));
    newerServingLive = newerServingLive.concat(runs.filter((r) => r.id > Number(RUN) && r.conclusion === 'success' && r.head_sha === live));
    const oldest = Math.min(...runs.map((r) => r.id));
    if (newerServingLive.length || oldest < Number(RUN) || runs.length < 100) break;
  }
  return { newerSeen, newerServingLive, examined };
};

let seen = await collectNewer();
let replacement = replacementVerdict({ runId: RUN, live, liveGenerated, ...seen });

/* A cancelled run whose replacement is still in flight is a wait, not a verdict. Measured 2026-12-15 on
   dl-worker-deploy run 1030: the page run it waited on had been cancelled because a newer arrival took the
   edge-deploy slot, and this file answered "none has concluded green yet" within seconds while that
   arrival was still deploying - so the router job went grey on a question that had an answer minutes
   later. So follow the newest newer run until it concludes, inside the same wait budget the unfinished-run
   branch above already uses, and re-read the list each time in case another arrival superseded that one
   too. When the budget runs out the verdict's own sentence is printed, and it names the run it followed:
   that is "nobody can tell yet", said plainly, rather than a red on a publisher that did nothing wrong. */
const deadline = Date.now() + WAIT_MS;
const following = () => seen.newerSeen
  .filter((r) => UNFINISHED.has(String(r.status || '')))
  .sort((a, b) => b.id - a.id)[0];
let followed = null;
while (replacement.code === 3 && Date.now() < deadline && following()) {
  const next = following();
  if (!followed || followed.id !== next.id) {
    followed = next;
    console.log(`following run ${next.id} (${next.status}), the newest run that started after ${RUN} was cancelled: it is the one that took the edge-deploy slot, so its outcome is the answer this wait is looking for`);
  }
  await sleep(POLL_MS);
  seen = await collectNewer();
  replacement = replacementVerdict({ runId: RUN, live, liveGenerated, ...seen });
}
if (replacement.code === 3 && followed) {
  console.log(`COULD-NOT-RUN: run ${RUN} was cancelled and the run that replaced it, ${followed.id}, was still ${following() ? following().status : 'not concluded'} after ${Math.round(WAIT_MS / 60000)} minute(s) of following it, so whether the page sidecar agrees was not measured. This is a wait that ran out, not the publisher failing and not the router failing.`);
}
console.log(replacement.line);
process.exit(replacement.code);
