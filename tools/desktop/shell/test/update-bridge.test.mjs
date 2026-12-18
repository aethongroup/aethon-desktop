#!/usr/bin/env node
// The update row must never be a no-op.
//
// Al-Hayat's page draws its update row only when the shell reports a feed answer through window.__upd.
// On the shipped 2.6.21 desktop package the preload exposed aethonDesktop and nothing else, so the page's
// nativeUpd() returned null and pressing Update did nothing at all - in both shapes, phone and desktop,
// the update went silent. This test holds the bridge to one rule: for every answer the shell can give,
// the page is told something, and "nothing newer" carries the number.
//
// It reads the real preload and the real page, so it fails on the old pair and passes on the fixed one.
// Run: node tools/desktop/shell/test/update-bridge.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../..');
const PRELOAD = process.env.PRELOAD || path.join(repo, 'tools/desktop/shell/preload.js');
const PAGE = process.env.PAGE || path.join(repo, 'alhayat-room/app/app.js');

let failures = 0;
const ok = (name, cond, detail) => {
  if (cond) { console.log('ok   ' + name); return; }
  failures++;
  console.log('FAIL ' + name + (detail ? '\n     ' + detail : ''));
};

// Load the preload the way Electron does: one module scope, a stubbed electron, a window and a document.
function loadPreload(ipc) {
  const src = fs.readFileSync(PRELOAD, 'utf8');
  const calls = [];
  const win = {
    addEventListener() {},
    __upd: (kind, a, b, c) => calls.push({ kind, a, b, c })
  };
  const doc = {
    readyState: 'loading',
    addEventListener() {},
    getElementById: () => null,
    createElement: () => ({ style: {}, appendChild() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} } }),
    head: { appendChild() {} },
    body: { appendChild() {}, classList: { toggle() {} } }
  };
  const req = (m) => {
    if (m === 'electron') return { ipcRenderer: ipc };
    throw new Error('the preload asked for ' + m + ', which this test does not stub');
  };
  // eslint-disable-next-line no-new-func
  new Function('require', 'window', 'document', 'process', src)(req, win, doc, process);
  return { win, calls };
}

const row = { url: 'https://example.invalid/Al-Hayat-2.7.7-x64.exe', sha256: 'a'.repeat(64), size: 81234567, version: '2.7.7' };
const answers = {
  available: { state: 'available', current: '2.6.21', entry: row },
  uptodate: { state: 'uptodate', current: '2.6.21', version: '2.6.21', entry: { url: 'https://example.invalid/Al-Hayat-2.6.21-x64.exe', sha256: 'b'.repeat(64), size: 81000000, version: '2.6.21' } },
  none: { state: 'none', current: '2.6.21', detail: 'the feed lists no build for win32-x64' },
  nofeed: { state: 'nofeed', current: '2.6.21', detail: 'this package was built without an update feed' },
  error: { state: 'error', current: '2.6.21', detail: 'the check timed out after 8s' }
};

// 1. The bridge exists at all. This is the assertion the shipped 2.6.21 failed.
{
  const { win } = loadPreload({ invoke: async () => answers.uptodate, on() {} });
  ok('the preload exposes window.AlHayatNative', !!(win.AlHayatNative && typeof win.AlHayatNative.checkUpdate === 'function'),
    'the page calls nativeUpd() -> window.AlHayatNative.checkUpdate(); without it the row never renders');
  ok('the preload exposes a version the page can compare',
    !!(win.AlHayatNative && typeof win.AlHayatNative.versionCode === 'function' && typeof win.AlHayatNative.armUpdate === 'function'),
    'nativeUpd() requires versionCode() to be a function before it will use the bridge at all');
}

// 2. Every answer reaches the page, and the page can act on it.
for (const [name, answer] of Object.entries(answers)) {
  const { win, calls } = loadPreload({ invoke: async () => answer, on() {} });
  if (!win.AlHayatNative) { ok('an answer of "' + name + '" is reported to the page', false, 'no bridge to report through'); continue; }
  await win.AlHayatNative.checkUpdate('https://aethon-dl.example/version/alhayat/win');
  ok('an answer of "' + name + '" is reported to the page', calls.length === 1, 'the page was told ' + calls.length + ' times');
  const c = calls[0] || {};
  if (name === 'available') {
    let f = null; try { f = JSON.parse(c.a); } catch {}
    ok('  a newer build arrives as a feed row the page can offer',
      c.kind === 'feed' && f && f.apk === row.url && f.sha256 === row.sha256 && Number(f.size) > 0 && f.versionCode === 20707,
      'got ' + JSON.stringify(c).slice(0, 240));
  } else if (name === 'uptodate') {
    /* The shell has the row it read, so the page is given the row and draws its own conclusion. That is the
       only shape that works on every generation of the page: measured 2026-12-18, the page inside the
       published 2.6.22 handles 'feed' and 'nofeed' and nothing else, so an 'uptodate' report was ignored. */
    let f = null; try { f = JSON.parse(c.a); } catch {}
    ok('  "nothing newer" arrives as the row the page can compare',
      c.kind === 'feed' && f && f.versionCode === 20621 && f.versionName === '2.6.21',
      'got ' + JSON.stringify(c).slice(0, 220));
  } else if (name === 'error') {
    ok('  a failed check says what failed', c.kind === 'failed' && String(c.a || '').includes('timed out'),
      'got ' + JSON.stringify(c).slice(0, 200));
  } else {
    ok('  an empty or absent feed is still said out loud', c.kind === 'nofeed', 'got ' + JSON.stringify(c).slice(0, 200));
  }
}

// 2b. A shell that has no row to hand over still says the version, rather than nothing.
{
  const { win, calls } = loadPreload({ invoke: async () => ({ state: 'uptodate', current: '2.6.21', version: '2.6.21' }), on() {} });
  await win.AlHayatNative.checkUpdate('https://aethon-dl.example/version/alhayat/win');
  const c = calls[0] || {};
  ok('a "nothing newer" answer with no row is still reported', c.kind === 'uptodate' && (String(c.a) + String(c.b)).includes('2.6.21'),
    'got ' + JSON.stringify(c).slice(0, 200));
}

// 3. Page-supplied metadata does not cross the IPC boundary.
{
  const invocations = [];
  const { win } = loadPreload({ invoke: async (...args) => {
    invocations.push(args);
    return { ok: false, state: 'declined' };
  }, on() {} });
  win.AlHayatNative.armUpdate();
  const accepted = await win.AlHayatNative.installUpdate(row.url, row.sha256, row.size, row.version);
  const sent = invocations.find(([channel]) => channel === 'update:apply');
  ok('preload sends only an install request, not renderer data', sent && sent.length === 1);
  ok('declining the native dialog does not report success', accepted === false);
}

// 4. The page answers both desktop-only answers instead of ignoring them.
{
  const page = fs.readFileSync(PAGE, 'utf8');
  ok('the page handles "uptodate"', /kind === "uptodate"/.test(page), PAGE + ' has no branch for it, so a check with nothing newer still ends in silence');
  ok('the page handles "failed"', /kind === "failed"/.test(page), PAGE + ' has no branch for it, so a failed check still ends in silence');
}

console.log(failures ? '\n' + failures + ' FAILED' : '\nall green');
process.exit(failures ? 1 : 0);
