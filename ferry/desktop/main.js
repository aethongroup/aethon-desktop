'use strict';
/*
 * FERRY on the desktop.
 *
 * The window is a frame around the same product page the phone serves, with the same engine
 * underneath: two computers on one hotspot do exactly what a phone and a computer do. The shell
 * adds the three things a page cannot do for itself on a computer: the title bar, the window
 * buttons, and the native file picker for "offer these files".
 */

const { app, BrowserWindow, ipcMain, dialog, Menu, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const os = require('os');
const { spawn } = require('child_process');
/* The fleet's own updater, vendored beside this file byte-identical to tools/desktop/shared/ - the
 * cadence and the ETag in update-check.cjs are what keep a launch from costing a request, the hash in
 * download-installer.cjs is what makes "verified" mean something, and apply-update.cjs is the handoff
 * that waits for the installer instead of quitting on a timer. */
const { check: checkFeed, rememberedRow } = require('./update-check.cjs');
const { downloadInstaller } = require('./download-installer.cjs');
const { applyWindowsUpdate } = require('./apply-update.cjs');
const { platformKey, validateRow, feedUrl } = require('./update-target.js');

// packaged, the engine and the page live in resources/ferry; unpackaged they are the parent tree
const ROOT = require('electron').app.isPackaged
  ? path.join(process.resourcesPath, 'ferry')
  : path.resolve(__dirname, '..');

function freePort(start) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(freePort(start + 1)));
    srv.once('listening', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
    srv.listen(start, '0.0.0.0');
  });
}

let win = null;
let port = 0;

async function startEngine() {
  port = await freePort(8080);
  process.env.FERRY_PORT = String(port);
  process.env.FERRY_DEVICE = require('os').hostname();
  if (!process.env.FERRY_DATA) {
    process.env.FERRY_DATA = path.join(app.getPath('userData'), 'ferry');
  }
  // the engine is the same file the terminal build runs; requiring it starts it
  require(path.join(ROOT, 'engine', 'node', 'ferry-server.js'));
}

/* Nothing on a computer is asked for and then granted by us.
 *
 * Electron's default answers yes to whatever the page asks for: with no handler set, a page in this
 * window that calls getUserMedia gets a camera with no operating-system prompt at all on Linux, and
 * no record that anyone agreed. FERRY on a computer needs one permission and no others - writing the
 * address to the clipboard when a person presses copy - so that is the only one granted, and the rest
 * are refused here, which is what makes the page's own refusal path the one that runs. The camera
 * belongs to the phone's scan button; a computer shows a code, it does not read one. */
function installPermissionPolicy() {
  const ses = session.defaultSession;
  const allowed = new Set(['clipboard-sanitized-write']);
  ses.setPermissionRequestHandler((wc, permission, callback) => { callback(allowed.has(permission)); });
  ses.setPermissionCheckHandler((wc, permission) => allowed.has(permission));
}

function createWindow() {
  installPermissionPolicy();
  win = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 420,
    minHeight: 560,
    frame: false,
    show: false,
    backgroundColor: '#071018',
    title: 'FERRY by DATUM',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      /* The page runs in an iframe, and a preload script only reaches the main frame unless this is
       * set - which is why the bridge was undefined inside FERRY's own page and the native file
       * picker, the settings save and the update check could not run on a computer at all. Node
       * stays off in every frame and context isolation stays on: a subframe gets the same four
       * bridge calls the shell page gets, and nothing else. */
      nodeIntegrationInSubFrames: true
    }
  });
  win.setTitle('FERRY by DATUM');
  win.loadFile(path.join(__dirname, 'shell.html'), { query: { port: String(port) } });
  win.once('ready-to-show', () => {
    win.show();
    // every DATUM app opens full screen by itself, with no button for it
    win.setFullScreen(true);
    // FERRY_SHOT=<png> captures the real window and quits: how the shell is checked without a person
    if (process.env.FERRY_SHOT) {
      setTimeout(() => {
        win.webContents.capturePage().then((img) => {
          require('fs').writeFileSync(process.env.FERRY_SHOT, img.toPNG());
          app.quit();
        });
      }, 4000);
    }
  });
  win.on('page-title-updated', (e) => { e.preventDefault(); win.setTitle('FERRY by DATUM'); });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

ipcMain.handle('ferry:pick', async () => {
  const res = await dialog.showOpenDialog(win, {
    title: 'Choose files to offer',
    properties: ['openFile', 'multiSelections']
  });
  if (res.canceled || !res.filePaths) return 0;
  const shareDir = path.join(process.env.FERRY_DATA || app.getPath('userData'), 'share');
  fs.mkdirSync(shareDir, { recursive: true });
  let n = 0;
  for (const src of res.filePaths) {
    try {
      fs.copyFileSync(src, path.join(shareDir, path.basename(src)));
      n++;
    } catch (e) { /* a file we cannot copy is not offered */ }
  }
  return n;
});

/* The settings file the page offers to save, written where the app keeps its data and named back to
 * the person in the toast. Synchronous because the page prints the answer as a string. */
ipcMain.on('ferry:settings', (e, json) => {
  try {
    const dir = process.env.FERRY_DATA || path.join(app.getPath('userData'), 'ferry');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'settings.json');
    fs.writeFileSync(file, String(json || '{}'));
    e.returnValue = file;
  } catch (err) {
    e.returnValue = '';
  }
});

/* THE FEED IS THE SHELL'S TO ASK, AND THE INSTALL IS THE SHELL'S TO CHOOSE.
 *
 * Measured 2026-12-23 on the published 0.1.23 desktop: its page called the bridge's installUpdate with
 * the url, hash and file it had read, the bridge carried no such member, and the shipped app could
 * therefore check for updates and never install one. The page also named the feed it asked, and that
 * feed was the ANDROID route - so the row a computer was offered named an apk.
 *
 * Both arguments are gone. checkUpdate() takes nothing and installUpdate() takes nothing: the shell
 * reads its own route for its own platform, remembers the row it read, and installs only the bytes
 * that row names, after hashing them. Answers still travel through window.__upd in the page's own
 * words, because that is the one update path the page has on every platform.
 */
const FEED_BASE = 'https://aethon-dl.aethongroup.workers.dev/version/ferry/';
const PLATFORM_KEY = platformKey(process.platform, !!process.env.APPIMAGE);
const FEED_URL = feedUrl(FEED_BASE, PLATFORM_KEY);

function replyTo(frame, kind, a) {
  try {
    const args = [JSON.stringify(kind)];
    if (a !== undefined) args.push(JSON.stringify(a));
    frame.executeJavaScript('window.__upd && window.__upd(' + args.join(', ') + ')');
  } catch (err) { /* the page's own error, not the shell's */ }
}

/* The row this shell last read. Kept in memory only, on purpose: a row that outlived the process
 * would be a row nobody re-read, and installing yesterday's offer tomorrow is the "installed what I
 * was told" problem in slow motion. */
let verifiedRow = null;

function rowOf(r) {
  return (r && r.row) || rememberedRow(app) || verifiedRow || null;
}

/* THE CADENCE IS THE POINT. A launch that asks the feed costs a request on the account's Worker
 * allowance, and the page asks on every start and every time the settings sheet opens. So the check
 * path goes through update-check.cjs's four-hour floor: a skipped check hands back the row the last
 * real read left behind, which is an answer the page can compare against, not a claim of freshness.
 * Only the install path forces a read (manual), because there the row has to be the one on the wire
 * now - installing a remembered offer is the "installed what I was told" problem with a delay on it. */
async function askFeed(manual) {
  if (!FEED_URL) return { kind: 'noplatform', why: 'this platform has no route on the feed' };
  try {
    return await checkFeed({ app: app, url: FEED_URL, manual: !!manual, userAgent: 'FERRY/' + app.getVersion() });
  } catch (err) {
    return { kind: 'error', why: String((err && err.message) || err) };
  }
}

ipcMain.on('ferry:update', async (e) => {
  // THE PAGE'S ARGUMENT IS NOT READ, and the signature above is what makes that true.
  const frame = e.senderFrame;
  const r = await askFeed(false);
  const row = rowOf(r);
  if (!row) return replyTo(frame, 'nofeed');
  verifiedRow = row;
  replyTo(frame, 'feed', JSON.stringify(row));
});

ipcMain.handle('ferry:update-install', async (e) => {
  // EVERY ARGUMENT THE PAGE SENDS IS IGNORED. The feed is asked again here, because the row that
  // matters is the one the shell reads now - not the one a renderer says it saw a minute ago.
  const frame = e.senderFrame;
  const row = rowOf(await askFeed(true));
  const target = validateRow(row, process.platform);
  if (!target.ok) { replyTo(frame, 'failed', target.reason); return { ok: false, reason: target.reason }; }
  replyTo(frame, 'transfer');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ferry-update-'));
  const dest = path.join(dir, target.file);
  let got = null;
  try {
    got = await downloadInstaller({ url: target.url, dest: dest, userAgent: 'FERRY/' + app.getVersion(), log: function (m) { console.log('update: ' + m); } });
  } catch (err) {
    const why = 'the download stopped: ' + String((err && err.message) || err);
    replyTo(frame, 'failed', why);
    return { ok: false, reason: why };
  }
  const gotSha = String((got && got.sha256) || '').toLowerCase();
  if (gotSha !== target.sha256) {
    try { fs.unlinkSync(dest); } catch (err) { /* already gone */ }
    const why = 'the downloaded bytes hash to ' + (gotSha || 'nothing') + ' and the feed names ' + target.sha256 + '; the file was deleted and nothing was installed';
    replyTo(frame, 'badhash', why);
    return { ok: false, reason: why };
  }
  replyTo(frame, 'installing');
  if (process.platform === 'win32') {
    try {
      applyWindowsUpdate({ installerPath: dest, appPath: process.execPath, log: function (m) { console.log('update: ' + m); } });
    } catch (err) {
      const why = 'the installer could not be handed over: ' + String((err && err.message) || err);
      replyTo(frame, 'failed', why);
      return { ok: false, reason: why };
    }
    replyTo(frame, 'installed');
    setTimeout(function () { app.quit(); }, 1200);
    return { ok: true, restarting: true };
  }
  if (process.platform === 'linux' && process.env.APPIMAGE) {
    /* The running AppImage is replaced by the verified one and started again: on linux the file can
     * be swapped under a running process, which is why this platform updates in place instead of
     * asking a person to run an installer. */
    const cur = process.env.APPIMAGE;
    const tmp = cur + '.new';
    try {
      fs.copyFileSync(dest, tmp);
      fs.chmodSync(tmp, 0o755);
      fs.renameSync(tmp, cur);
    } catch (err) {
      const why = 'the verified build could not replace ' + cur + ': ' + String((err && err.message) || err);
      replyTo(frame, 'failed', why);
      return { ok: false, reason: why };
    }
    const child = spawn(cur, [], { detached: true, stdio: 'ignore' });
    child.unref();
    replyTo(frame, 'installed');
    setTimeout(function () { app.quit(); }, 800);
    return { ok: true, restarting: true };
  }
  const why = process.platform === 'linux'
    ? 'this build was installed from a package (a .deb), so the package manager owns its files and it cannot replace itself; download ' + target.file + ' and install it the same way'
    : 'this shell has no way to install on ' + process.platform;
  replyTo(frame, 'failed', why);
  return { ok: false, reason: why };
});

ipcMain.handle('ferry:port', () => port);
ipcMain.handle('ferry:version', () => {
  try { return fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim(); } catch (e) { return 'v0'; }
});

ipcMain.on('ferry:window', (e, action) => {
  if (!win) return;
  if (action === 'close') win.close();
  else if (action === 'min') win.minimize();
  else if (action === 'max') win.setFullScreen(!win.isFullScreen());
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  await startEngine();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { app.quit(); });
