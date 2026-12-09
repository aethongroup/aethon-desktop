'use strict';
const test = require('node:test');
const assert = require('node:assert');
const net = require('net');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { startServer } = require('../src/index');
const { defaultPipePath } = require('../src/pipe-path');
const { fakeWin } = require('./helpers');

// Windows has no Unix domain socket: the name has to be a named pipe there.
function socketPath() {
  return defaultPipePath({ name: 'lucid-pipe-' + process.pid + '-' + Date.now() });
}

function connect(p) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(p, () => resolve(sock));
    sock.on('error', reject);
  });
}

function reader(sock) {
  const queue = [];
  const waiters = [];
  let buf = '';
  sock.setEncoding('utf8');
  sock.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (waiters.length) waiters.shift()(msg); else queue.push(msg);
    }
  });
  // A bounded read: a message that never arrives must fail the test with its own
  // name, not hang the runner until the job times out.
  return (ms) => {
    if (queue.length) return Promise.resolve(queue.shift());
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no message within ' + (ms || 5000) + 'ms')), ms || 5000);
      waiters.push((msg) => { clearTimeout(timer); resolve(msg); });
    });
  };
}

test('a server starts no global keyboard hook unless it is asked to', async () => {
  // The hook is a child process that never exits. A server that always started
  // one kept the test process alive on Windows until the whole job timed out.
  const pipePath = socketPath();
  const server = await startServer({ pipePath, win: fakeWin(), workspace: os.tmpdir(), contactsFile: null });
  try {
    assert.strictEqual(server.hotkeys.running, false);
    assert.strictEqual(server.hotkeys.reason, 'not_requested');
  } finally {
    await server.bridge.close();
  }
});

test('the shell gets a handshake, then plans and events over one pipe', async () => {
  const pipePath = socketPath();
  const server = await startServer({ pipePath, win: fakeWin(), workspace: os.tmpdir(), contactsFile: null });
  const sock = await connect(pipePath);
  const next = reader(sock);
  try {

  const hello = await next();
  assert.strictEqual(hello.v, 1);
  assert.strictEqual(hello.app, 'lucid-agent');
  assert.ok(hello.caps.includes('plan'));
  assert.ok(hello.caps.includes('permissions'));

  sock.write(JSON.stringify({ v: 1, op: 'state' }) + '\n');
  const state = await next();
  assert.strictEqual(state.event, 'state');
  assert.strictEqual(state.state, 'idle');

  sock.write('this is not json\n');
  sock.write(JSON.stringify({ v: 1, op: 'nonsense_op' }) + '\n');
  sock.write(JSON.stringify({ v: 9, op: 'task', instruction: 'افتح الوورد' }) + '\n');
  sock.write(JSON.stringify({ v: 1, op: 'task', instruction: 'افتح الوورد' }) + '\n');
  let plan = await next();
  while (plan.event !== 'plan') plan = await next();
  assert.strictEqual(plan.event, 'plan');
  assert.strictEqual(plan.steps[0].kind, 'open_app');

  sock.write(JSON.stringify({ v: 1, op: 'approve', planId: plan.planId }) + '\n');
  let msg = await next();
  while (msg.event !== 'result') msg = await next();
  assert.strictEqual(msg.ok, true);

  } finally {
    sock.destroy();
    await server.bridge.close();
  }
});

test('a second shell connection also gets a handshake and can drive a task', async () => {
  const pipePath = socketPath();
  const server = await startServer({ pipePath, win: fakeWin(), workspace: os.tmpdir(), contactsFile: null });
  const a = await connect(pipePath);
  const ra = reader(a);
  await ra();
  const b = await connect(pipePath);
  const rb = reader(b);
  try {
  const hello = await rb();
  assert.strictEqual(hello.app, 'lucid-agent');
  b.write(JSON.stringify({ v: 1, op: 'task', instruction: 'شوف الشاشة' }) + '\n');
  let plan = await rb();
  while (plan.event !== 'plan') plan = await rb();
  assert.strictEqual(plan.steps[0].kind, 'screenshot');
  } finally {
    a.destroy(); b.destroy();
    await server.bridge.close();
  }
});
