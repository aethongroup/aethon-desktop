/* LUCID desktop shell. The UI is bundled in www/ and loaded with loadFile: no remote start URL.
   Chat history, settings and the offline outbox live in the renderer's localStorage (userData). */
const { app, BrowserWindow, Menu, Tray, shell, ipcMain, nativeImage, net, session, systemPreferences } = require('electron');
const path = require('path');
const BASE = 'https://aethongroup.pages.dev';
let win = null, tray = null, quitting = false;

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

const icon = () => nativeImage.createFromPath(path.join(__dirname, 'www', 'icon-512.png'));

function createWindow() {
  win = new BrowserWindow({
    width: 1100, height: 780, minWidth: 380, minHeight: 520,
    title: 'LUCID', backgroundColor: '#07070c', icon: icon(), show: false,
    /* mac keeps its own traffic lights (top left); windows and linux draw the same three dots in the app bar */
    frame: process.platform === 'darwin',
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 12 } } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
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

/* window controls for the custom title bar (windows and linux are frameless) */
ipcMain.handle('win:close', () => { if (win) win.close(); });
ipcMain.handle('win:minimize', () => { if (win) win.minimize(); });
ipcMain.handle('win:toggleMax', () => { if (!win) return false; if (win.isMaximized()) win.unmaximize(); else win.maximize(); return win.isMaximized(); });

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
    { label: 'Help', submenu: [ { label: 'LUCID website', click: () => shell.openExternal('https://lucid-aethon.pages.dev') }, { label: 'DATUM', click: () => shell.openExternal(BASE) } ] }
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
ipcMain.handle('lucid:theme', (_e, th) => { try { if (process.platform !== 'darwin' && win && win.setTitleBarOverlay) win.setTitleBarOverlay(th === 'light' ? { color: '#F6F6FA', symbolColor: '#2a2350', height: 40 } : { color: '#07070c', symbolColor: '#cfc6ff', height: 40 }); } catch (e) {} return true; });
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

app.whenReady().then(() => {
  const ours = (wc) => { try { return wc.getURL().startsWith('file://'); } catch (e) { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(ours(wc) && ['media', 'clipboard-sanitized-write'].includes(perm) && (perm !== 'media' || !details || !details.mediaTypes || details.mediaTypes.every((t) => t === 'audio'))));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ours(wc) && ['media', 'clipboard-sanitized-write'].includes(perm));
  buildMenu(); createWindow(); buildTray();
  app.on('activate', () => { if (!win || win.isDestroyed()) createWindow(); else win.show(); });
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
