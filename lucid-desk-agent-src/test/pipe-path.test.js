'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const os = require('os');
const { defaultPipePath, isNamedPipe } = require('../src/pipe-path');
const { createBridge } = require('../src/bridge');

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

test('a socket left behind by a killed process does not block the next bind', async () => {
  const fs = require('fs');
  const { spawn } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-stale-'));
  const p = path.join(dir, 'agent.sock');
  const child = spawn(process.execPath, ['-e', "require('net').createServer().listen(" + JSON.stringify(p) + ", () => process.stdout.write('up'))"]);
  await new Promise((resolve, reject) => {
    child.stdout.once('data', resolve);
    setTimeout(() => reject(new Error('child never listened')), 5000).unref();
  });
  child.kill('SIGKILL');
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(fs.existsSync(p), 'the killed process leaves its socket file behind');
  const bridge = createBridge({ handshake: { app: 'x' }, onMessage: () => {} });
  await bridge.listen(p);
  await bridge.close();
});
