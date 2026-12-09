'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawn } = require('child_process');
const { defaultPipePath, isNamedPipe } = require('../src/pipe-path');
const { createBridge } = require('../src/bridge');

// A bounded wait. Every branch settles: the signal arrived, the child died, or
// the clock ran out. A test that can only be cancelled by the parent tells you
// nothing about the code under it, so a timeout is a failure that names itself.
function waitForSignal(child, stream, ms, label) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      stream.removeListener('data', onData);
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
      resolve(result);
    };
    const onData = () => finish({ ok: true, reason: '' });
    const onExit = (code, signal) => finish({ ok: false, reason: 'the child exited (' + code + '/' + signal + ') before it bound' });
    const onError = (err) => finish({ ok: false, reason: 'the child could not start: ' + err.message });
    const timer = setTimeout(() => finish({ ok: false, reason: label + ' never bound within ' + ms + 'ms' }), ms);
    stream.on('data', onData);
    child.once('exit', onExit);
    child.once('error', onError);
  });
}

test('win32 always gets a named pipe, never a filesystem path', () => {
  const p = defaultPipePath({ platform: 'win32', name: 'lucid-agent-v1' });
  assert.strictEqual(p, '\\\\.\\pipe\\lucid-agent-v1');
  assert.ok(isNamedPipe(p));
  assert.ok(!p.includes('.sock'));
  assert.ok(!p.includes(os.tmpdir()));
});

test('darwin and linux keep the unix socket path', () => {
  for (const platform of ['darwin', 'linux']) {
    const p = defaultPipePath({ platform, name: 'lucid-agent-v1', dir: '/tmp' });
    assert.strictEqual(p, path.join('/tmp', 'lucid-agent-v1.sock'));
    assert.ok(!isNamedPipe(p));
  }
});

test('the production default matches the helper on this machine', () => {
  const { DEFAULT_PIPE } = require('../src/index');
  assert.strictEqual(DEFAULT_PIPE, defaultPipePath());
});

test('bridge refuses a filesystem path on win32 with a clear message', async () => {
  const bridge = createBridge({ handshake: { app: 'x' }, onMessage: () => {} });
  await assert.rejects(
    () => bridge.listen(path.join(os.tmpdir(), 'nope.sock'), { platform: 'win32' }),
    /named pipe/
  );
});

// The wait itself has to settle, so it gets its own test: a child that starts
// and never speaks must produce a named failure, not a cancelled test.
test('the bounded wait reports a child that never binds instead of hanging', async () => {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: ['ignore', 'pipe', 'ignore'] });
  const started = Date.now();
  const result = await waitForSignal(child, child.stdout, 300, 'the silent child');
  const waited = Date.now() - started;
  child.kill('SIGKILL');
  assert.strictEqual(result.ok, false);
  assert.match(result.reason, /never bound/);
  assert.ok(waited < 5000, 'the wait was bounded, it took ' + waited + 'ms');
});

// Windows named pipes vanish with the process, so there is no leftover socket
// file to bind over. The unix case is the one with a stale file to survive.
test('a socket left behind by a killed process does not block the next bind', { skip: process.platform === 'win32' ? 'unix socket files do not exist on Windows; a named pipe disappears with the process that made it' : false }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-stale-'));
  const p = path.join(dir, 'agent.sock');
  const child = spawn(process.execPath, ['-e', "require('net').createServer().listen(" + JSON.stringify(p) + ", () => process.stdout.write('up'))"], { stdio: ['ignore', 'pipe', 'pipe'] });
  const up = await waitForSignal(child, child.stdout, 5000, 'the stale-socket child');
  assert.ok(up.ok, up.reason);
  child.kill('SIGKILL');
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(fs.existsSync(p), 'the killed process leaves its socket file behind');
  const bridge = createBridge({ handshake: { app: 'x' }, onMessage: () => {} });
  await bridge.listen(p);
  await bridge.close();
});
