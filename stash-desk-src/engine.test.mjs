/* The engine's rules, proved with node --test and no Electron, no network and no download. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const engine = require('./engine.js');

test('the binary is named for the platform', () => {
  assert.equal(engine.engineName('win32'), 'yt-dlp.exe');
  assert.equal(engine.engineName('linux'), 'yt-dlp');
  assert.equal(engine.enginePath('/app/engine', 'win32'), '/app/engine/yt-dlp.exe');
});

test('the url is the last argument, behind --, so a link cannot become a flag', () => {
  const args = engine.argsFor('--exec=rm -rf /', '/downloads/STASH');
  assert.equal(args[args.length - 2], '--');
  assert.equal(args[args.length - 1], '--exec=rm -rf /');
});

test('every job saves into the folder it was given', () => {
  const args = engine.argsFor('https://example.com/v', '/home/p/Downloads/STASH');
  const i = args.indexOf('-o');
  assert.ok(i >= 0);
  assert.ok(args[i + 1].startsWith('/home/p/Downloads/STASH/'));
});

test('a progress line is read into numbers', () => {
  const p = engine.parseProgress('[download]  12.3% of 10.00MiB at 1.20MiB/s ETA 00:07');
  assert.equal(p.percent, 12.3);
  assert.equal(p.total, 10);
  assert.equal(p.totalUnit, 'MiB');
  assert.equal(p.speed, 1.2);
  assert.equal(p.eta, '00:07');
});

test('a line that is not progress is not read as progress', () => {
  assert.equal(engine.parseProgress('[youtube] aqz: Downloading webpage'), null);
  assert.equal(engine.parseProgress(''), null);
  assert.equal(engine.parseProgress(undefined), null);
});

test('three outcomes: done, failed, and stopped is not failed', () => {
  assert.equal(engine.classify(0, null, true), 'done');
  assert.equal(engine.classify(1, null, false), 'failed');
  assert.equal(engine.classify(null, 'SIGTERM', false), 'stopped');
  assert.equal(engine.classify(0, null, false), 'empty');
});

test('the file a run wrote is read from the line that names it', () => {
  assert.equal(engine.parseDestination('[download] Destination: /d/STASH/a.mp4'), '/d/STASH/a.mp4');
  assert.equal(engine.parseDestination('[download] /d/STASH/a.mp4 has already been downloaded'), '/d/STASH/a.mp4');
  assert.equal(engine.parseDestination('[download]  1.0% of 1MiB'), '');
});

test('a run a person stopped is not a run that failed, with a real signal', async () => {
  const { spawn } = await import('node:child_process');
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  const closed = new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal })));
  await new Promise((r) => setTimeout(r, 150));
  child.kill('SIGTERM');
  const { code, signal } = await closed;
  assert.equal(signal, 'SIGTERM');
  assert.equal(engine.classify(code, signal, false), 'stopped');
  assert.notEqual(engine.classify(code, signal, false), 'failed');
});
