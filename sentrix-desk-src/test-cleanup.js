#!/usr/bin/env node
// The deliberate-failure cleanup proof: a run that fails part way leaves nothing behind that looks finished.
//
// What this is for. The auto-resume guard answers "may this interrupted run be continued". This answers the
// other half: when a run dies in the middle, does the state it leaves say so, or does a half-done run sit in
// the store looking like a completed one? A run whose status is still "running" after the app closed, or a
// run that reports a later step as ok when the step before it threw, is a person believing work was done
// that was not.
//
// The failing step here is a real connection to a closed port, not a mocked throw: the proof is that the
// engine's own error path is what leaves the record, not that a stub can raise.
const { Engine } = require('./src/engine');
const net = require('net');

const wf = {
  id: 'w1', name: 'fails in the middle', active: false, version: 1,
  versions: [{
    v: 1, createdAt: '2026-12-14T00:00:00.000Z',
    graph: {
      nodes: [
        { id: 'n1', type: 'trigger.webhook', params: {} },
        { id: 'n2', type: 'http.request', params: { url: 'http://127.0.0.1:1/nothing-listens-here', method: 'GET' } },
        { id: 'n3', type: 'logic.if', params: {} },
      ],
      edges: [{ from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }],
    },
  }],
};

function fakeStore() {
  return { data: { runs: [], workflows: { w1: wf }, settings: {} }, save() {} };
}

const cases = [];
function case_(label, good, detail) { cases.push([label, good, detail]); }

(async () => {
  const store = fakeStore();
  const engine = new Engine({ store, allowPrivate: true, sleep: () => Promise.resolve() });
  const started = engine.startRun('w1', { triggerNodeId: 'n1', source: 'manual' });
  const run = await started.done;

  case_('the run is recorded as failed', run.status === 'failed', `status=${run.status}`);
  case_('the failure carries its reason', Boolean(run.error) && String(run.error).length > 0, `error=${run.error || '(none)'}`);
  case_('the run carries a finish time', Boolean(run.finishedAt), `finishedAt=${run.finishedAt || '(none)'}`);
  case_('the run is not left running or queued', !['running', 'queued'].includes(run.status), `status=${run.status}`);

  const stepOf = (id) => (run.steps || []).find((s) => s.nodeId === id);
  const after = stepOf('n3');
  case_('the step after the failure did not run', !after || after.status !== 'ok', `n3=${after ? after.status : 'absent'}`);
  const failing = stepOf('n2');
  case_('the failing step is not recorded as ok', !failing || failing.status !== 'ok', `n2=${failing ? failing.status : 'absent'}`);

  // A restart is where a half-done run is most likely to be dressed up as finished: the constructor sweeps
  // runs left running and marks them interrupted. A failed run must not be touched by that sweep.
  const before = JSON.stringify(run);
  const engine2 = new Engine({ store, allowPrivate: true, sleep: () => Promise.resolve() });
  const afterRestart = store.data.runs.find((r) => r.id === run.id);
  case_('a restart does not rewrite the failed run', JSON.stringify(afterRestart) === before, `status=${afterRestart.status}`);
  case_('the engine still sees one run, not a second phantom one', store.data.runs.length === 1, `runs=${store.data.runs.length}`);

  // And the view a person reads must say failed. The summary builder is the one the app uses for its cards.
  const listed = engine2.listWorkflows().find((w) => w.id === 'w1');
  case_('the workflow list shows the last run as failed', Boolean(listed && listed.lastRun && listed.lastRun.status === 'failed'), `lastRun=${listed && listed.lastRun ? listed.lastRun.status : '(none)'}`);
  case_('the failure is counted against the workflow', Boolean(listed && listed.failed24h >= 1), `failed24h=${listed && listed.failed24h}`);

  let passed = 0;
  for (const [label, good, detail] of cases) {
    if (good) passed++;
    console.log(`${good ? 'PASS' : 'FAIL'} ${label}${good ? '' : ' - ' + detail}`);
  }
  console.log(`${passed}/${cases.length} cases`);
  process.exit(passed === cases.length ? 0 : 1);
})();
