'use strict';
// The dispatch log is what a packaged build is read through, so it has to be proved to say the three
// things the verdict rests on: that execute was entered, that a step was handed to the runner, and what
// that step returned or threw. A log that goes quiet on the failure path is the one case we need it for.
const test = require('node:test');
const assert = require('node:assert');
const { Agent } = require('../src/agent.js');

function capture() {
  const lines = [];
  const orig = process.stdout.write.bind(process.stdout);
  process.stdout.write = (chunk, enc, cb) => {
    lines.push(String(chunk));
    if (typeof cb === 'function') cb();
    return true;
  };
  return {
    lines,
    restore() { process.stdout.write = orig; },
    text() { return lines.join(''); }
  };
}

function makeAgent(executorsOverride) {
  const events = [];
  const deps = {
    emit: (e) => events.push(e),
    workspace: '/tmp',
    perms: { request: async () => 'allow', grants: [], onceTokens: new Set(), decide: () => {}, denyAllPending: () => {}, list: () => [] },
    executors: executorsOverride
  };
  return { agent: new Agent(deps), events };
}

test('a step that throws is named in the dispatch log with its reason, and the row sees a failed step', async () => {
  const { agent, events } = makeAgent();
  // The executor throws the way a real step does: a message_ar and a code.
  const executors = require('../src/executors');
  const origRun = executors.run;
  executors.run = async () => {
    const e = new Error('the screen could not be read');
    e.message_ar = 'مش قادر أقرأ الشاشة';
    e.code = 'screen_read_failed';
    throw e;
  };
  const cap = capture();
  try {
    await agent.execute({ planId: 'plthrow', steps: [{ id: 's1', kind: 'screenshot', label_ar: 'قراءة الشاشة' }] });
  } finally {
    cap.restore();
    executors.run = origRun;
  }
  const text = cap.text();
  assert.match(text, /dispatch: execute entered plan=plthrow steps=s1:screenshot/, 'execute entry names the plan and its steps');
  assert.match(text, /dispatch: running step=s1 kind=screenshot/, 'the step is named just before it runs');
  assert.match(text, /dispatch: step=s1 threw code=screen_read_failed message=the screen could not be read/, 'the throw carries its code and message');
  const step = events.filter((e) => e.event === 'step' && e.status === 'failed').pop();
  assert.ok(step, 'a failed step event was emitted');
  assert.strictEqual(step.code, 'screen_read_failed');
  assert.strictEqual(step.summary_ar, 'مش قادر أقرأ الشاشة');
});

test('a step that returns a failure names its reason in the dispatch log', async () => {
  const { agent } = makeAgent();
  const executors = require('../src/executors');
  const origRun = executors.run;
  executors.run = async () => ({ ok: false, reason: 'no_screen', summary_ar: 'مش لاقي شاشة' });
  const cap = capture();
  try {
    await agent.execute({ planId: 'plfail', steps: [{ id: 's2', kind: 'screenshot', label_ar: 'قراءة الشاشة' }] });
  } finally {
    cap.restore();
    executors.run = origRun;
  }
  assert.match(cap.text(), /dispatch: step=s2 returned ok=false reason=no_screen/);
});

test('execute with no steps still announces that it was entered', async () => {
  const { agent } = makeAgent();
  const cap = capture();
  try {
    await agent.execute({ planId: 'plnone', steps: [] });
  } finally {
    cap.restore();
  }
  assert.match(cap.text(), /dispatch: execute entered plan=plnone steps=\n/);
});

test('a step that produced a file names it in the done event, so a reader outside the app can check it', async () => {
  const { agent, events } = makeAgent();
  const executors = require('../src/executors');
  const origRun = executors.run;
  const shot = require('node:path').join(require('node:os').tmpdir(), 'lucid-shot-test.png');
  executors.run = async () => ({ ok: true, summary_ar: 'شوفت الشاشة', data: { path: shot, width: 1280 } });
  try {
    await agent.execute({ planId: 'plfile', steps: [{ id: 's3', kind: 'screenshot', label_ar: 'قراءة الشاشة' }] });
  } finally {
    executors.run = origRun;
  }
  const done = events.filter((e) => e.event === 'step' && e.status === 'done').pop();
  assert.ok(done, 'a done step event was emitted');
  assert.strictEqual(done.path, shot, 'the done event carries the path the step wrote');
});
