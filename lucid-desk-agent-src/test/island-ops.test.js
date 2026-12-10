'use strict';
// The island's ops, on the one agent: timer and media answer, an unknown action
// answers accepted=false, and every reply carries the request's own id.
const test = require('node:test');
const assert = require('node:assert');
const net = require('net');
const os = require('os');
const path = require('path');
const { createAgent } = require('../src/index');
const { Timer } = require('../src/timer');
const { MockMedia } = require('../src/media');

function makeAgent(extra) {
  const events = [];
  const timer = new Timer({ onChange: (t) => events.push({ event: 'timer', data: t }) });
  const media = new MockMedia({ onChange: (np) => events.push({ event: 'media', data: np }) });
  const agent = createAgent(Object.assign({
    emit: (e) => events.push(e),
    timer,
    media,
    workspace: process.cwd()
  }, extra || {}));
  return { agent, events, timer };
}

test('timer start takes minutes and answers the running timer', async () => {
  const { agent, timer } = makeAgent();
  const r = await agent.handle({ op: 'timer', action: 'start', minutes: 25 });
  assert.strictEqual(r.accepted, true);
  assert.strictEqual(r.timer.status, 'running');
  assert.strictEqual(Math.round(r.timer.durationMs / 60000), 25);
  timer.stopTicking();
});

test('timer stop cancels instead of answering ok over a running countdown', async () => {
  const { agent, timer } = makeAgent();
  await agent.handle({ op: 'timer', action: 'start', seconds: 1500 });
  const r = await agent.handle({ op: 'timer', action: 'stop' });
  assert.strictEqual(r.accepted, true);
  assert.strictEqual(r.timer.status, 'idle');
  assert.strictEqual(r.timer.remainingMs, 0);
  timer.stopTicking();
});

test('an action the timer does not have answers accepted=false and names itself', async () => {
  const { agent, timer } = makeAgent();
  const r = await agent.handle({ op: 'timer', action: 'explode' });
  assert.strictEqual(r.accepted, false);
  assert.strictEqual(r.error, 'unknown_timer_action');
  assert.strictEqual(r.action, 'explode');
  timer.stopTicking();
});

test('an op the agent does not have answers instead of going quiet', async () => {
  const { agent, timer } = makeAgent();
  const r = await agent.handle({ op: 'teleport' });
  assert.strictEqual(r.accepted, false);
  assert.strictEqual(r.error, 'unknown_op');
  timer.stopTicking();
});

test('media transport changes the session it reports', async () => {
  const { agent, timer } = makeAgent();
  const pause = await agent.handle({ op: 'media', action: 'pause' });
  assert.strictEqual(pause.accepted, true);
  assert.strictEqual(pause.playing, false);
  const next = await agent.handle({ op: 'media', action: 'next' });
  assert.strictEqual(next.accepted, true);
  assert.strictEqual(next.playing, true);
  timer.stopTicking();
});

test('a reply over the pipe carries the id it was asked with', async () => {
  const { startServer } = require('../src/index');
  const pipePath = process.platform === 'win32'
    ? '\\\\.\\pipe\\lucid-agent-id-check-' + process.pid
    : path.join(os.tmpdir(), 'lucid-agent-id-check-' + process.pid + '.sock');
  const started = await startServer({ pipePath, hotkeys: false, mediaMock: true });
  const replies = [];
  const sock = net.connect(pipePath);
  const done = new Promise((resolve) => {
    sock.setEncoding('utf8');
    let buf = '';
    sock.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id) replies.push(msg);
        if (msg.id === 'want-this-id' && msg.ok) resolve();
      }
    });
  });
  await new Promise((r) => sock.once('connect', r));
  sock.write(JSON.stringify({ v: 1, id: 'want-this-id', op: 'timer', action: 'start', minutes: 5 }) + '\n');
  await Promise.race([done, new Promise((r) => setTimeout(r, 3000))]);
  sock.destroy();
  await started.bridge.close();
  const reply = replies.find((m) => m.id === 'want-this-id');
  assert.ok(reply, 'the timer op answered');
  assert.strictEqual(reply.ok, true);
  assert.strictEqual(reply.result.accepted, true);
});
