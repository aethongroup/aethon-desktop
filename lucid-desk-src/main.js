/* LUCID desktop shell. The UI is bundled in www/ and loaded with loadFile: no remote start URL.
   Chat history, settings and the offline outbox live in the renderer's localStorage (userData). */
const { app, BrowserWindow, Menu, Tray, shell, ipcMain, nativeImage, net, session, systemPreferences } = require('electron');
const path = require('path');
const https = require('https');
const http = require('http');
const fs2 = require('fs');
const {spawn} = require('child_process');
const BASE = 'https://aethongroup.pages.dev';
let win = null, tray = null, quitting = false;

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

const icon = () => nativeImage.createFromPath(path.join(__dirname, 'www', 'icon-512.png'));

function createWindow() {
  win = new BrowserWindow({
    width: 1100, height: 780, minWidth: 380, minHeight: 520,
    title: 'LUCID', backgroundColor: '#07070c', icon: icon(), show: false,
    frame: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  ipcMain.on('win:cmd', (_e, c) => { if (!win || win.isDestroyed()) return; if (c === 'min') win.minimize(); else if (c === 'max') { win.isMaximized() ? win.unmaximize() : win.maximize(); } else if (c === 'close') win.close(); });
  win.on('maximize', () => { try { win.webContents.send('win:state', true); } catch (e) {} });
  win.on('unmaximize', () => { try { win.webContents.send('win:state', false); } catch (e) {} });
  win.loadFile(path.join(__dirname, 'www', 'index.html'));
  // First launch after install: use the language picked in the installer wizard (UI is English or Arabic; reply language follows the pick).
  win.webContents.once('did-finish-load', () => {
    try {
      let c = require('fs').readFileSync(path.join(path.dirname(process.execPath), 'setup-language.txt'), 'utf8').trim();
      if (!/^[a-zA-Z-]{2,8}$/.test(c)) return;
      win.webContents.executeJavaScript('(function(c){try{if(localStorage.getItem("lucid.v1"))return false;var o={};if(/^ar/i.test(c))o.lang="ar";var L=window.LUCID_LANGS||[];for(var i=0;i<L.length;i++){if(L[i][0].toLowerCase()===c.toLowerCase()||L[i][0].split("-")[0].toLowerCase()===c.split("-")[0].toLowerCase()){o.reply=L[i][0];break;}}if(!o.lang&&!o.reply)return false;localStorage.setItem("lucid.v1",JSON.stringify(o));return true}catch(e){return false}})' + '(' + JSON.stringify(c) + ')').then(ch => { if (ch) win.webContents.reload(); }).catch(() => {});
    } catch (e) {}
  });
  win.once('ready-to-show', () => win.show());
  win.on('page-title-updated', (e) => { e.preventDefault(); win.setTitle('LUCID'); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  const send = (js) => win && win.webContents.executeJavaScript(js).catch(() => {});
  const tpl = [
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'New chat', accelerator: 'CmdOrCtrl+N', click: () => send("document.getElementById('newChat').click()") },
      { label: 'Settings', accelerator: 'CmdOrCtrl+,', click: () => send("document.getElementById('settingsBtn').click()") },
      { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit' } ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { label: 'Toggle theme', accelerator: 'CmdOrCtrl+Shift+L', click: () => send("document.getElementById('themeBtn').click()") },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' } ] },
    { role: 'windowMenu' },
    { label: 'Help', submenu: [ { label: 'LUCID website', click: () => shell.openExternal('https://lucid-aethon.pages.dev') }, { label: 'AETHON', click: () => shell.openExternal(BASE) } ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

function buildTray() {
  if (process.platform === 'darwin') return;
  try {
    tray = new Tray(icon().resize({ width: 24, height: 24 }));
    tray.setToolTip('LUCID');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open LUCID', click: () => { win.show(); win.focus(); } },
      { label: 'Quit', click: () => { quitting = true; app.quit(); } } ]));
    tray.on('click', () => { win.isVisible() ? win.focus() : win.show(); });
  } catch (e) { tray = null; }
}

/* native HTTP for the AETHON sign-in calls (no CORS from file://) */
ipcMain.handle('aethon:fetch', async (_e, { url, method, auth, body }) => {
  try {
    if (!String(url).startsWith(BASE + '/')) return { status: 0, text: '' };
    const headers = {}; if (body) headers['content-type'] = 'application/json'; if (auth) headers.authorization = 'Bearer ' + auth;
    const r = await net.fetch(url, { method: method || 'GET', headers, body: body || undefined });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 0, text: '' }; }
});

/* sign-in: AETHON page in its own window; the lucid://auth?code=... redirect is caught here */
ipcMain.handle('aethon:beginAuth', () => new Promise((resolve) => {
  const aw = new BrowserWindow({ width: 480, height: 720, parent: win, modal: false, title: 'LUCID sign-in', backgroundColor: '#06060d', autoHideMenuBar: true,
    webPreferences: { partition: 'persist:aethon-auth', contextIsolation: true, nodeIntegration: false, sandbox: true } });
  let done = false;
  const finish = (code) => { if (done) return; done = true; resolve(code || null); if (!aw.isDestroyed()) aw.destroy(); };
  const check = (e, url) => {
    if (typeof url === 'string' && url.startsWith('lucid://')) { if (e && e.preventDefault) e.preventDefault(); const m = url.match(/([0-9a-fA-F]{64})/); finish(m ? m[1] : null); }
  };
  aw.webContents.on('will-redirect', check); aw.webContents.on('will-navigate', check);
  aw.webContents.setWindowOpenHandler(({ url }) => { check(null, url); return { action: 'deny' }; });
  aw.on('closed', () => finish(null));
  aw.loadURL(BASE + '/?return=' + encodeURIComponent('lucid://auth'));
}));

/* device layer: window theme + OS-level microphone access */
ipcMain.handle('lucid:theme', (_e, th) => { return true; });
ipcMain.handle('lucid:micStatus', () => { try { return systemPreferences.getMediaAccessStatus ? systemPreferences.getMediaAccessStatus('microphone') : 'granted'; } catch (e) { return 'granted'; } });
ipcMain.handle('lucid:askMic', async () => {
  try {
    if (process.platform === 'darwin') { const ok = await systemPreferences.askForMediaAccess('microphone'); return ok ? 'granted' : 'denied'; }
    return systemPreferences.getMediaAccessStatus ? systemPreferences.getMediaAccessStatus('microphone') : 'granted';
  } catch (e) { return 'denied'; }
});
ipcMain.handle('lucid:openPrivacy', async () => {
  try {
    if (process.platform === 'darwin') { await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone'); return true; }
    if (process.platform === 'win32') { await shell.openExternal('ms-settings:privacy-microphone'); return true; }
  } catch (e) {}
  return false;
});

// ---- in-app updates (AETHON): check the shared version endpoint, download, verify, install over ----
const UPDATE_BASE = 'https://aethon-dl.aethongroup.workers.dev';
const UPDATE_PRODUCT = 'lucid';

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
    const req = mod.get(url, {headers: {'user-agent': 'aethon-updater'}}, res => {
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
    if (!j || !j.version) return {available: false, current: app.getVersion(), noRelease: true};
    if (cmpVer(j.version, app.getVersion()) > 0) return {available: true, version: j.version, url: j.url, sha256: j.sha256, file: j.file};
    return {available: false, current: app.getVersion(), latest: j.version};
  } catch (e) {
    const msg = String(e && e.message);
    // A 404 means this OS has no published build on the newest release, not that the network failed.
    if (/http 404/.test(msg)) return {available: false, current: app.getVersion(), noRelease: true};
    return {available: false, offline: true, error: msg};
  }
}

function downloadFile(url, dest, onPct, depth) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, {headers: {'user-agent': 'aethon-updater'}}, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && (depth || 0) < 5) {
        res.resume();
        return resolve(downloadFile(new URL(res.headers.location, url).toString(), dest, onPct, (depth || 0) + 1));
      }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error('http ' + res.statusCode)); }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      const out = fs2.createWriteStream(dest);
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
  const h = require('crypto').createHash('sha256');
  h.update(fs2.readFileSync(file));
  return h.digest('hex');
}

ipcMain.handle('update:check', () => updateCheck());

ipcMain.handle('update:apply', async () => {
  const info = await updateCheck();
  if (!info.available) return {ok: false, reason: 'none'};
  const name = (info.file || 'aethon-update').replace(/[^\w.\-]/g, '_');
  const dest = path.join(app.getPath('temp'), name);
  const send = pct => { try { if (win && !win.isDestroyed()) win.webContents.send('update:progress', {pct}); } catch (e) {} };
  try {
    send(0);
    await downloadFile(info.url, dest, send);
    send(100);
    if (info.sha256) {
      let want = '';
      try { want = (await getText(info.sha256)).trim().split(/\s+/)[0].toLowerCase(); } catch (e) {}
      const got = sha256File(dest);
      if (want && want !== got) { try { fs2.unlinkSync(dest); } catch (e) {} return {ok: false, reason: 'checksum'}; }
    }
    if (process.platform === 'win32') {
      spawn(dest, [], {detached: true, stdio: 'ignore'}).unref();
      setTimeout(() => app.quit(), 1200);
      return {ok: true, restarting: true};
    }
    if (process.platform === 'linux' && process.env.APPIMAGE) {
      const cur = process.env.APPIMAGE;
      const tmp = cur + '.new';
      fs2.copyFileSync(dest, tmp);
      fs2.chmodSync(tmp, 0o755);
      fs2.renameSync(tmp, cur);
      spawn(cur, [], {detached: true, stdio: 'ignore'}).unref();
      setTimeout(() => app.quit(), 800);
      return {ok: true, restarting: true};
    }
    await shell.openPath(dest);
    return {ok: true, manual: true};
  } catch (e) {
    return {ok: false, reason: String(e && e.message)};
  }
});

app.whenReady().then(() => {
  const ours = (wc) => { try { return wc.getURL().startsWith('file://'); } catch (e) { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(ours(wc) && ['media', 'clipboard-sanitized-write'].includes(perm) && (perm !== 'media' || !details || !details.mediaTypes || details.mediaTypes.every((t) => t === 'audio'))));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ours(wc) && ['media', 'clipboard-sanitized-write'].includes(perm));
  buildMenu(); createWindow(); buildTray();
  app.on('activate', () => { if (!win || win.isDestroyed()) createWindow(); else win.show(); });
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
