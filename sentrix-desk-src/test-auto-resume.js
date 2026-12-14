#!/usr/bin/env node
// The cases for the auto-resume guard, run against the same decision the engine's constructor uses.
//
// The defect these exist for: a crash left a run "running", the next start marked it interrupted and resumed it,
// and a run that had already sent an email sent it again. The guard is only worth having if it is red on that
// case, so the first case below is the defect itself.
const { autoResumeDecision, isSideEffecting, graphFor } = require('./src/engine');

// The shape the store holds, not a shape that is convenient: a workflow record carries its graphs in `versions`
// and has no top-level `graph`. A case written against `{ graph }` would pass while the shipped app resumed
// nothing, which is what happened to the first version of this guard.
const wf = (nodes, v = 1) => ({ id: 'w1', name: 'w', active: false, version: v, versions: [{ v, graph: { nodes }, createdAt: '2026-12-12T00:00:00.000Z' }] });
const run = (steps, version = 1) => ({ id: 'r1', status: 'interrupted', version, steps });
const ok = (nodeId) => ({ nodeId, status: 'ok' });

const cases = [
  ['a completed send is not resumed', run([ok('n1')]), wf([{ id: 'n1', type: 'gmail.send' }]), false],
  ['a completed http call is not resumed', run([ok('n1')]), wf([{ id: 'n1', type: 'http.request' }]), false],
  ['a completed slack post is not resumed', run([ok('n1')]), wf([{ id: 'n1', type: 'slack.webhook' }]), false],
  ['an unknown node type counts as side-effecting', run([ok('n1')]), wf([{ id: 'n1', type: 'some.new.connector' }]), false],
  ['a sub-workflow call counts as side-effecting', run([ok('n1')]), wf([{ id: 'n1', type: 'flow.call' }]), false],
  ['a run that only completed logic is resumed', run([ok('n1'), ok('n2')]), wf([{ id: 'n1', type: 'logic.if' }, { id: 'n2', type: 'data.json' }]), true],
  ['a trigger alone is resumed', run([ok('n1')]), wf([{ id: 'n1', type: 'trigger.webhook' }]), true],
  ['a failed step does not block resuming', run([{ nodeId: 'n1', status: 'failed' }]), wf([{ id: 'n1', type: 'gmail.send' }]), true],
  ['a run already resumed is not resumed again', { ...run([ok('n1')]), resumedBy: 'r2' }, wf([{ id: 'n1', type: 'logic.if' }]), false],
  ['a run whose workflow is gone is not resumed', run([ok('n1')]), null, false],
  ['a run whose version is gone is not resumed, because its nodes cannot be classified', run([ok('n1')], 1), wf([{ id: 'n1', type: 'logic.if' }], 2), false],
  ['a run that recorded no version is classified against the latest one', { id: 'r1', status: 'interrupted', steps: [ok('n1')] }, wf([{ id: 'n1', type: 'logic.if' }], 3), true],
  ['the older record that carries the graph directly still works', run([ok('n1')]), { id: 'w1', graph: { nodes: [{ id: 'n1', type: 'logic.if' }] } }, true],
];

let passed = 0;
for (const [label, r, w, want] of cases) {
  const d = autoResumeDecision(r, w);
  const good = d.resume === want;
  if (good) passed++;
  console.log(`${good ? 'PASS' : 'FAIL'} ${label}${good ? '' : ` - got resume=${d.resume} (${d.why})`}`);
}
const classifier = [
  ['logic.if is safe', isSideEffecting('logic.if') === false],
  ['data.csv is safe', isSideEffecting('data.csv') === false],
  ['trigger.cron is safe', isSideEffecting('trigger.cron') === false],
  ['gmail.send is not safe', isSideEffecting('gmail.send') === true],
  ['http.request is not safe', isSideEffecting('http.request') === true],
  ['an empty type is not safe', isSideEffecting('') === true],
];
for (const [label, good] of classifier) {
  if (good) passed++;
  console.log(`${good ? 'PASS' : 'FAIL'} ${label}`);
}
const graphCases = [
  ['graphFor reads the version the run named', (graphFor(wf([{ id: 'n1', type: 'logic.if' }], 2), 2) || {}).nodes?.[0]?.type === 'logic.if'],
  ['graphFor refuses a version the workflow does not have', graphFor(wf([{ id: 'n1', type: 'logic.if' }], 2), 1) === null],
  ['graphFor falls back to the latest when the run names none', (graphFor(wf([{ id: 'n1', type: 'logic.if' }], 2), undefined) || {}).nodes?.length === 1],
  ['graphFor answers null for a missing workflow', graphFor(null, 1) === null],
];
for (const [label, good] of graphCases) {
  if (good) passed++;
  console.log(`${good ? 'PASS' : 'FAIL'} ${label}`);
}
const total = cases.length + classifier.length + graphCases.length;
console.log(`auto-resume self-test: ${passed}/${total}`);
process.exit(passed === total ? 0 : 1);
