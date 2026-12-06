#!/usr/bin/env electron
/* Window-controls end-to-end check for the desktop build.
 *
 * Run from the app directory with a display available:
 *     xvfb-run -a node_modules/.bin/electron qa/window-controls-e2e.js
 * or on a desktop machine:
 *     node_modules/.bin/electron qa/window-controls-e2e.js
 *
 * It loads the real main.js, waits for the window, then clicks the three dots in the page and
 * asserts what actually happened to the OS window: minimise, maximise/unmaximise, close. Exit 0
 * only when every click produced its effect; exit 1 otherwise, printing what did not happen.
 */
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

const results = [];
const log = (k, ok, detail) => { results.push({ k, ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + k + (detail ? '  ' + detail : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
let win = null;

app.commandLine.appendSwitch('remote-debugging-port', '0');
app.on('browser-window-created', (_e, w) => { if (!win) win = w; });

function done(code) {
  const out = path.join(__dirname, 'window-controls-e2e.json');
  try { fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), platform: process.platform, results }, null, 1)); } catch (e) {}
  const failed = results.filter(r => !r.ok).length;
  console.log('\n' + (failed ? failed + ' check(s) failed' : 'all ' + results.length + ' checks passed') + ' - ' + out);
  app.exit(failed ? 1 : 0);
}

(async () => {
  await app.whenReady();
  require(path.join(__dirname, '..', 'main.js'));
  for (let i = 0; i < 100 && !win; i++) await wait(100);
  if (!win) { log('window created', false, 'no BrowserWindow appeared'); return done(1); }
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await wait(1200);

  const mac = process.platform === 'darwin';
  const dots = await win.webContents.executeJavaScript("document.querySelectorAll('#appbar .ab-dot').length");
  if (mac) {
    log('no dots on macOS (traffic lights stay)', dots === 0, 'dots=' + dots);
    return done(dots === 0 ? 0 : 1);
  }
  log('three dots rendered', dots === 3, 'dots=' + dots);
  if (dots !== 3) return done(1);

  win.webContents.executeJavaScript("document.querySelector('#appbar .ab-min').click()");
  await wait(900);
  log('minimise dot minimises the window', win.isMinimized() === true, 'isMinimized=' + win.isMinimized());
  win.restore(); await wait(700);

  win.webContents.executeJavaScript("document.querySelector('#appbar .ab-max').click()");
  await wait(900);
  log('maximise dot maximises the window', win.isMaximized() === true, 'isMaximized=' + win.isMaximized());
  win.webContents.executeJavaScript("document.querySelector('#appbar .ab-max').click()");
  await wait(900);
  log('second click restores the window', win.isMaximized() === false, 'isMaximized=' + win.isMaximized());

  /* Close is the awkward one: Electron quits when its last window closes, so anything written
     after the click never runs. Record the click first, keep the app alive by handling
     window-all-closed ourselves, and write the verdict from the closed event. */
  let closed = false;
  win.once('closed', () => { closed = true; });
  app.on('window-all-closed', () => {
    log('close dot closes the window', closed, 'closed=' + closed + ' (recorded after the last window went)');
    done(closed ? 0 : 1);
  });
  log('close dot clicked', true, 'waiting for the closed event');
  win.webContents.executeJavaScript("document.querySelector('#appbar .ab-close').click()");
  await wait(4000);
  log('close dot closes the window', closed, 'closed=' + closed + ' (fallback path, 4s after the click)');
  done(closed ? 0 : 1);
})().catch(e => { log('harness ran', false, e.message); done(1); });
