'use strict';
const { app, BrowserWindow, Menu, Tray, ipcMain, dialog, safeStorage, shell, nativeImage, systemPreferences, session, Notification } = require('electron');
const path = require('path'), fs = require('fs');
const { isAllowedApiPath } = require('./api-paths');
const API_BASE = 'https://aethon-eon.pages.dev';       // server features only (think, sync, market, keys)
const AUTH_BASE = 'https://aethongroup.pages.dev';      // shared AETHON sign-in
const SECRET = /^(eon_keys_v1|aethon_auth_v1)$/;         // encrypted at rest with the OS keystore
let win, tray, store = {}, file, dirty = null;

function load() {
  file = path.join(app.getPath('userData'), 'eon-store.json');
  try { store = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { store = {}; }
  // First launch after install: use the language picked in the installer wizard.
  try {
    if (!store.eon_lang) {
      let c = fs.readFileSync(path.join(path.dirname(process.execPath), 'setup-language.txt'), 'utf8').trim();
      if (c === 'zh-CN') c = 'zh';
      if (/^[a-zA-Z-]{2,6}$/.test(c) && (c === 'en' || fs.existsSync(path.join(__dirname, 'renderer', 'i18n', c + '.js')))) { store.eon_lang = { p: c }; flush(); }
    }
  } catch (e) {}
}
function flush() {
  dirty = null;
  try { const t = file + '.tmp'; fs.writeFileSync(t, JSON.stringify(store)); fs.renameSync(t, file); } catch (e) {}
}
function enc(k, v) {
  if (SECRET.test(k) && safeStorage.isEncryptionAvailable()) return { e: safeStorage.encryptString(v).toString('base64') };
  return { p: v };
}
function dec(o) {
  if (!o) return null;
  if (o.e) { try { return safeStorage.decryptString(Buffer.from(o.e, 'base64')); } catch (e) { return null; } }
  return o.p;
}
ipcMain.on('store:all', ev => { const o = {}; for (const k of Object.keys(store)) { const v = dec(store[k]); if (v != null) o[k] = v; } ev.returnValue = o; });
ipcMain.on('store:set', (ev, k, v) => { if (typeof k !== 'string' || typeof v !== 'string') return; store[k] = enc(k, v); clearTimeout(dirty); dirty = setTimeout(flush, 300); });
ipcMain.on('store:del', (ev, k) => { delete store[k]; clearTimeout(dirty); dirty = setTimeout(flush, 300); });

// Server calls: only EON API paths (see api-paths.js), only our own server.
ipcMain.handle('api', async (ev, p, method, headers, body) => {
  if (!isAllowedApiPath(p)) return { status: 400, text: '{"error":"bad_path"}' };
  try {
    const h = { 'content-type': 'application/json', origin: API_BASE };
    if (headers && typeof headers.authorization === 'string') h.authorization = headers.authorization;
    const r = await fetch(API_BASE + p, { method: method || 'GET', headers: h, body: method && method !== 'GET' && method !== 'HEAD' ? body : undefined, signal: AbortSignal.timeout(30000) });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 0, text: '{"error":"offline"}' }; }
});
ipcMain.handle('auth:fetch', async (ev, url, method, auth, body) => {
  if (!url.startsWith(AUTH_BASE + '/api/auth/')) return { status: 400, text: '{}' };
  try {
    const h = {}; if (body) h['content-type'] = 'application/json'; if (auth) h.authorization = 'Bearer ' + auth;
    const r = await fetch(url, { method, headers: h, body: body || undefined, signal: AbortSignal.timeout(20000) });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 0, text: '{}' }; }
});
ipcMain.handle('auth:begin', () => new Promise(res => {
  const ret = 'eon://auth';
  const w = new BrowserWindow({ width: 460, height: 640, parent: win, modal: true, autoHideMenuBar: true, webPreferences: { sandbox: true } });
  let done = false;
  const grab = (e, u) => { if (u.startsWith(ret)) { if (e) e.preventDefault(); let c = null; try { c = new URL(u).searchParams.get('code'); } catch (x) {} done = true; res(c); w.close(); } };
  w.webContents.on('will-redirect', grab); w.webContents.on('will-navigate', grab);
  w.on('closed', () => { if (!done) res(null); });
  w.loadURL(AUTH_BASE + '/?return=' + encodeURIComponent(ret));
}));

// ---- in-app updates (AETHON): check the shared version endpoint, download, apply ----
const https = require('https');
const http = require('http');
const { spawn } = require('child_process');
const UPDATE_BASE = 'https://aethon-dl.aethongroup.workers.dev';
const UPDATE_PRODUCT = 'eon';

function updateOs() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'linux') return process.env.APPIMAGE ? 'linux' : 'linux-deb';
  return process.arch === 'arm64' ? 'mac' : 'mac-intel';
}

function cmpVer(a, b) {
  const x = String(a || '0').split(/[.\-+]/), y = String(b || '0').split(/[.\-+]/);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const xi = parseInt((x[i] || '0').replace(/\D/g, ''), 10) || 0;
    const yi = parseInt((y[i] || '0').replace(/\D/g, ''), 10) || 0;
    if (xi !== yi) return xi < yi ? -1 : 1;
  }
  return 0;
}

function getText(url, depth) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { headers: { 'user-agent': 'aethon-updater' } }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && (depth || 0) < 5) {
        res.resume();
        return resolve(getText(new URL(res.headers.location, url).toString(), (depth || 0) + 1));
      }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error('http ' + res.statusCode)); }
      let d = '';
      res.setEncoding('utf8');
      res.on('data', c => { d += c; });
      res.on('end', () => resolve(d));
    });
    req.on('error', reject);
    req.setTimeout(20000, () => { req.destroy(new Error('timeout')); });
  });
}

async function updateCheck() {
  try {
    const j = JSON.parse(await getText(UPDATE_BASE + '/version/' + UPDATE_PRODUCT + '/' + updateOs()));
    if (!j || !j.version) return { available: false };
    if (cmpVer(j.version, app.getVersion()) > 0) {
      return { available: true, version: j.version, url: j.url, sha256: j.sha256, file: j.file };
    }
    return { available: false, current: app.getVersion(), latest: j.version };
  } catch (e) {
    return { available: false, offline: true, error: String(e && e.message) };
  }
}

function downloadFile(url, dest, onPct, depth) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { headers: { 'user-agent': 'aethon-updater' } }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && (depth || 0) < 5) {
        res.resume();
        return resolve(downloadFile(new URL(res.headers.location, url).toString(), dest, onPct, (depth || 0) + 1));
      }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error('http ' + res.statusCode)); }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      const out = fs.createWriteStream(dest);
      let done = 0, lastPct = -1;
      res.on('data', c => {
        done += c.length;
        if (total > 0) { const pct = Math.min(99, Math.floor(done * 100 / total)); if (pct !== lastPct) { lastPct = pct; onPct && onPct(pct); } }
      });
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(dest)));
      out.on('error', reject);
    });
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error('timeout')));
  });
}

function sha256File(file) {
  const crypto = require('crypto');
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(file));
  return h.digest('hex');
}

ipcMain.handle('update:check', () => updateCheck());

ipcMain.handle('update:apply', async () => {
  const info = await updateCheck();
  if (!info.available) return { ok: false, reason: 'none' };
  const os = updateOs();
  const name = (info.file || 'aethon-update').replace(/[^\w.\-]/g, '_');
  const dest = path.join(app.getPath('temp'), name);
  const send = pct => { try { if (win && !win.isDestroyed()) win.webContents.send('update:progress', { pct }); } catch (e) {} };
  try {
    send(0);
    await downloadFile(info.url, dest, send);
    send(100);
    if (info.sha256) {
      let want = '';
      try { want = (await getText(info.sha256)).trim().split(/\s+/)[0].toLowerCase(); } catch (e) {}
      const got = sha256File(dest);
      if (want && want !== got) { try { fs.unlinkSync(dest); } catch (e) {} return { ok: false, reason: 'checksum' }; }
    }
    if (process.platform === 'win32') {
      spawn(dest, [], { detached: true, stdio: 'ignore' }).unref();
      setTimeout(() => app.quit(), 1200);
      return { ok: true, restarting: true };
    }
    if (process.platform === 'linux' && process.env.APPIMAGE) {
      const cur = process.env.APPIMAGE;
      const tmp = cur + '.new';
      fs.copyFileSync(dest, tmp);
      fs.chmodSync(tmp, 0o755);
      fs.renameSync(tmp, cur);
      spawn(cur, [], { detached: true, stdio: 'ignore' }).unref();
      setTimeout(() => app.quit(), 800);
      return { ok: true, restarting: true };
    }
    await shell.openPath(dest);
    return { ok: true, manual: true };
  } catch (e) {
    return { ok: false, reason: String(e && e.message) };
  }
});

// Real file import/export of the user's own entities.
ipcMain.handle('file:export', async (ev, text, name) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name || 'eon-backup.json', filters: [{ name: 'EON backup', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return false; fs.writeFileSync(r.filePath, text); return true;
});
ipcMain.handle('file:import', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'EON backup', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const st = fs.statSync(r.filePaths[0]); if (st.size > 20 * 1024 * 1024) return null;
  return fs.readFileSync(r.filePaths[0], 'utf8');
});
ipcMain.on('win:cmd', (ev, c) => { if (!win) return; if (c === 'min') win.minimize(); else if (c === 'max') { win.isMaximized() ? win.unmaximize() : win.maximize(); } else if (c === 'close') win.close(); });
const SETTINGS = {
  win32: { notif: 'ms-settings:notifications', camera: 'ms-settings:privacy-webcam', mic: 'ms-settings:privacy-microphone', geo: 'ms-settings:privacy-location' },
  darwin: { notif: 'x-apple.systempreferences:com.apple.preference.notifications', camera: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Camera', mic: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone', geo: 'x-apple.systempreferences:com.apple.preference.security?Privacy_LocationServices' }
};
function openSettings(id) {
  const u = (SETTINGS[process.platform] || {})[id || 'notif'];
  if (u) shell.openExternal(u); else shell.openPath(app.getPath('userData'));
}
ipcMain.on('perm:settings', (ev, id) => openSettings(id));
function media(t) { try { const s = systemPreferences.getMediaAccessStatus(t); return s === 'granted' ? 'granted' : s === 'denied' || s === 'restricted' ? 'denied' : 'default'; } catch (e) { return 'granted'; } }
ipcMain.handle('perm:status', () => ({ camera: media('camera'), mic: media('microphone'), geo: process.platform === 'darwin' ? 'default' : 'granted' }));
ipcMain.handle('perm:request', async (ev, id) => {
  try {
    if (process.platform === 'darwin' && (id === 'camera' || id === 'mic')) await systemPreferences.askForMediaAccess(id === 'camera' ? 'camera' : 'microphone');
    else if (id === 'camera' || id === 'mic' || id === 'geo') openSettings(id);
  } catch (e) {}
  return true;
});
ipcMain.on('notify', (ev, t, b) => { try { if (Notification.isSupported()) new Notification({ title: String(t).slice(0, 80), body: String(b).slice(0, 200) }).show(); } catch (e) {} });
ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, dataDir: app.getPath('userData') }));

function create() {
  win = new BrowserWindow({ width: 1280, height: 820, minWidth: 420, minHeight: 600, backgroundColor: '#030c1b', title: 'EON', frame: false, titleBarStyle: 'hidden', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: false, nodeIntegration: false, sandbox: false } });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // Never navigate away from the bundled app; links go to the system browser.
  win.webContents.on('will-navigate', (e, u) => { if (!u.startsWith('file://')) { e.preventDefault(); if (/^https:/.test(u)) shell.openExternal(u); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.on('maximize', () => win.webContents.send('win:state', true)); win.on('unmaximize', () => win.webContents.send('win:state', false));
  win.on('close', () => { if (dirty) { clearTimeout(dirty); flush(); } });
}
function menu() {
  const send = c => () => win && win.webContents.executeJavaScript(c);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'EON', submenu: [
      { label: 'New entity', accelerator: 'CmdOrCtrl+N', click: send("location.hash='#/new'") },
      { label: 'All entities', accelerator: 'CmdOrCtrl+E', click: send("location.hash='#/entities'") },
      { label: 'Marketplace', click: send("location.hash='#/market'") },
      { type: 'separator' },
      { label: 'Export backup...', click: send('window.eonDesktopExport&&window.eonDesktopExport()') },
      { label: 'Import backup...', click: send('window.eonDesktopImport&&window.eonDesktopImport()') },
      { label: 'Open data folder', click: () => shell.openPath(app.getPath('userData')) },
      { type: 'separator' }, { role: 'quit' }] },
    { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }]));
}
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit(); else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    load(); menu(); create();
    if (process.platform === 'darwin' && app.dock) { try { app.dock.setIcon(nativeImage.createFromPath(path.join(__dirname, 'icon.png'))); } catch (e) {} }
    try { tray = new Tray((() => { const i = nativeImage.createFromPath(path.join(__dirname, 'tray.png')); i.addRepresentation({ scaleFactor: 2, buffer: fs.readFileSync(path.join(__dirname, 'tray@2x.png')) }); return i; })()); tray.setToolTip('EON'); tray.on('click', () => { win.show(); win.focus(); }); } catch (e) {}
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) create(); });
}
