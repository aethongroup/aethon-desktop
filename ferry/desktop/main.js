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

/* The update feed, asked for by the page and answered in the page's own words through window.__upd -
 * the same contract the phone uses, so there is one update path rather than a second one per
 * platform. The frame that asked is the one that hears the answer, because the page runs in the
 * shell's iframe. */
ipcMain.on('ferry:update', async (e, url) => {
  const reply = (code) => { try { e.senderFrame.executeJavaScript(code); } catch (err) {} };
  if (!url || !/^https?:\/\//i.test(String(url))) return reply("window.__upd && window.__upd('nofeed')");
  try {
    const res = await fetch(String(url), { redirect: 'follow' });
    if (!res.ok) return reply("window.__upd && window.__upd('nofeed')");
    const body = await res.text();
    JSON.parse(body);
    reply('window.__upd && window.__upd(\'feed\', ' + JSON.stringify(JSON.stringify(JSON.parse(body))) + ')');
  } catch (err) {
    reply("window.__upd && window.__upd('nofeed')");
  }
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
