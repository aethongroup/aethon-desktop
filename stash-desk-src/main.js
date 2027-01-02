/* An uncaught exception in the main process is a modal alert by default: Electron shows "A JavaScript
   error occurred in the main process" and waits for a click. On a person's machine that is visible, if
   useless; on any headless runner it is invisible and indistinguishable from a hang. This writes the
   stack to a file first and then exits non-zero, so the same defect reports itself. The same block is in
   every Electron app we ship; lucid-desk-src/main.js carries the original. */
try {
  const _fs0 = require('fs'), _os0 = require('os'), _path0 = require('path');
  const _crashLog = process.env.STASH_CRASH_LOG || _path0.join(_os0.tmpdir(), 'stash-main-crash.log');
  process.on('uncaughtException', (e) => {
    const line = JSON.stringify({
      at: new Date().toISOString(), pid: process.pid, platform: process.platform, arch: process.arch,
      argv: process.argv.slice(1), message: String((e && e.message) || e), stack: String((e && e.stack) || '')
    }) + '\n';
    try { _fs0.appendFileSync(_crashLog, line); } catch (_) { /* a crash log that cannot be written must not change the crash */ }
    try { process.stderr.write('[stash] main process threw: ' + line); } catch (_) {}
    process.exit(1);
  });
} catch (e) { /* nothing here may stop the app from starting */ }

/* STASH's desktop shell. It differs from the other shells we ship in one way that matters: they load a
   live site, and STASH is an app. The window loads a page from this tree and the work happens here, in
   the main process, because the engine is a child process and the folder it writes to is a path only the
   main process may choose. The rules the engine obeys are in engine.js, where a Node test can read them. */
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const engine = require('./engine.js');
const { createUpdateLog } = require('./updatelog.cjs');

const ulog = createUpdateLog({ app, product: 'STASH' });
let win = null;
const jobs = new Map();
let seq = 0;

/** The folder downloads land in: the person's choice, else STASH in Downloads. */
function outDir() {
  const chosen = app.getPath('downloads');
  const dir = path.join(chosen, 'STASH');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* a folder that cannot be made is reported by the job, not here */ }
  return dir;
}

/** The engine: beside the app when packaged, in this tree when run from source. */
function engineDir() {
  return app.isPackaged ? path.join(process.resourcesPath, 'engine') : path.join(__dirname, 'engine');
}

function send(id, event) {
  if (win && !win.isDestroyed()) win.webContents.send('stash:job', Object.assign({ id }, event));
}

function start(url) {
  const id = ++seq;
  const dir = outDir();
  const bin = engine.enginePath(engineDir(), process.platform);
  const job = { id, url, dir, child: null, state: 'starting' };
  jobs.set(id, job);
  if (!fs.existsSync(bin)) {
    job.state = 'failed';
    send(id, { state: 'failed', why: 'engine-missing', path: bin });
    return id;
  }
  const child = spawn(bin, engine.argsFor(url, dir), { windowsHide: true });
  job.child = child;
  job.state = 'running';
  send(id, { state: 'running', dir });
  let buf = '', saved = '';
  const line = (l) => {
    const dest = engine.parseDestination(l);
    if (dest) saved = dest;
    const p = engine.parseProgress(l);
    if (p) send(id, { state: 'progress', percent: p.percent, total: p.total, totalUnit: p.totalUnit, speed: p.speed, speedUnit: p.speedUnit, eta: p.eta });
  };
  child.stdout.on('data', (d) => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
  });
  child.stderr.on('data', (d) => { job.lastError = d.toString().slice(0, 500); });
  child.on('close', (code, signal) => {
    job.state = engine.classify(code, signal, !!saved);
    send(id, { state: job.state, file: saved, why: job.lastError || '' });
    ulog.note && ulog.note('job ' + id + ' ' + job.state);
  });
  return id;
}

function createWindow() {
  win = new BrowserWindow({
    width: 980, height: 700, minWidth: 720, minHeight: 520,
    backgroundColor: '#0e0f12',
    title: 'STASH',
    webPreferences: { preload: path.join(__dirname, 'app', 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  ulog.start && ulog.start();
  ipcMain.handle('stash:start', (_e, url) => start(String(url || '')));
  ipcMain.handle('stash:folder', () => outDir());
  ipcMain.handle('stash:open', (_e, p) => { if (p && fs.existsSync(p)) shell.showItemInFolder(p); });
  ipcMain.handle('stash:choose', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? '' : r.filePaths[0];
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
