#!/usr/bin/env node
// The cases for the auto-resume guard, run against the same decision the engine's constructor uses.
//
// The defect these exist for: a crash left a run "running", the next start marked it interrupted and resumed it,
// and a run that had already sent an email sent it again. The guard is only worth having if it is red on that
// case, so the first case below is the defect itself.
const { autoResumeDecision, isSideEffecting } = require('./src/engine');

const wf = (nodes) => ({ graph: { nodes } });
const run = (steps) => ({ id: 'r1', status: 'interrupted', steps });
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
const total = cases.length + classifier.length;
console.log(`auto-resume self-test: ${passed}/${total}`);
process.exit(passed === total ? 0 : 1);
