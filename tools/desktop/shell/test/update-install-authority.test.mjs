import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';

const src = readFileSync(process.env.SHELL_MAIN || new URL('../main.js', import.meta.url), 'utf8');
const main = {};
const win = { webContents: { mainFrame: main }, isDestroyed: () => false };
const event = { sender: win.webContents, senderFrame: main };
const expected = Object.freeze({
  url: 'https://releases.example.invalid/fixture.exe', file: 'fixture.exe',
  version: '2.0.0', sha256: 'a'.repeat(64)
});

function shell(response) {
  const actions = [];
  let handler;
  vm.runInNewContext(src.slice(src.indexOf("ipcMain.handle('update:apply'"), src.indexOf('const lock =')), {
    ipcMain: { handle: (name, fn) => { assert.equal(name, 'update:apply'); handler = fn; } },
    win, UPDATE_BASE: 'https://feed.example.invalid', UPDATE_FEED: 'https://feed.example.invalid',
    SLUG: 'fixture', PRODUCT: 'Fixture', PLATFORM_KEY: 'windows', process: { platform: 'win32' },
    newerVersion: () => true, app: { getVersion: () => '1.0.0' }, ulog: () => {},
    // The slice consults the dismissal on every check, so the sandbox has to give it one. Without these the
    // first two cases died on a ReferenceError before judging anything: a case that throws is not a case that
    // failed, and a job that goes red for a broken test reads as a red about the shell.
    dismissedVersion: () => null, DISMISS_DAYS: 7, console: { log: () => {} },
    rememberDismissed: () => {}, fetchFeedRow: async () => { actions.push('feed'); return { ok: true, entry: expected }; },
    dialog: { showMessageBox: async () => { actions.push('confirmation'); return { response }; } },
    applyUpdate: async (row) => { actions.push(['install', row]); }
  });
  return { actions, handler };
}

const unrelatedMetadata = { url: 'https://unused.example.invalid/unused.exe', file: 'unused.exe', sha256: 'b'.repeat(64) };
test('IPC uses only the main process feed row and asks before installation', async () => {
  const { actions, handler } = shell(0);
  await handler(event, unrelatedMetadata);
  assert.deepEqual(actions, ['feed', 'confirmation', ['install', expected]]);
});
test('declining the native dialog prevents installation', async () => {
  const { actions, handler } = shell(1);
  await handler(event, unrelatedMetadata);
  assert.deepEqual(actions, ['feed', 'confirmation']);
});
test('a subframe cannot start a check or install', async () => {
  const { actions, handler } = shell(0);
  await assert.rejects(handler({ ...event, senderFrame: {} }, unrelatedMetadata), /main window/);
  assert.deepEqual(actions, []);
});
test('invalid installer metadata stops before download or launch', async () => {
  const run = vm.runInNewContext(`(${src.slice(src.indexOf('async function applyUpdate('), src.indexOf('/* The updater\'s own record.')).trim()})`, {
    path, process: { platform: 'win32' }, SLUG: 'fixture',
    fs: { mkdtempSync: () => { throw new Error('reached the filesystem'); } }
  });
  await assert.rejects(run({ ...expected, file: 'bad/name.exe' }), /safe installer filename/);
  await assert.rejects(run({ ...expected, sha256: 'not-a-hash' }), /no sha256/);
});
