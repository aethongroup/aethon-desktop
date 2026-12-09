'use strict';
// One desktop shell for every DATUM product.
//
// EON, CORTEX, LUCID, FORGE and PRISM each grew their own Electron project, and each one
// was a version-pinned copy: 158 hardcoded lines per product per release. This is the
// single pattern they migrate onto. Everything product-specific arrives in
// app-config.json, which assemble.mjs writes from the workflow inputs.
const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, shell, protocol } = require('electron');
const path = require('path');
const fs = require('fs');

const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, 'app-config.json'), 'utf8'));
const PRODUCT = CONFIG.product || 'DATUM';
const BACKGROUND = CONFIG.background || '#05070f';

// A product whose page fetches local files or starts a Worker cannot do it on file://: Chromium refuses
// fetch() of a file:// URL and refuses new Worker() there outright. Nur's hadith screen does both, so a
// package that loads the shell with loadFile ships a screen that fails offline - the one thing the
// desktop build exists to do. A product that needs it sets serveScheme in app-config.json and the shell
// is then served from a privileged custom scheme instead. Empty, which is the default and every product
// today, keeps loadFile and nothing about those packages changes.
const SCHEME = String(CONFIG.serveScheme || '').trim().replace(/:$/, '');
const RENDERER = path.join(__dirname, 'renderer');
if (SCHEME) {
  // registerSchemesAsPrivileged must run before the app is ready, which is why it is here and not
  // inside the ready handler. standard + supportFetchAPI are the two that make fetch() and Worker work;
  // secure keeps it a secure context, so the page's own APIs behave as they do on https.
  protocol.registerSchemesAsPrivileged([{
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true }
  }]);
}

// Serve the packaged shell from the custom scheme, refusing anything outside the renderer directory.
function installScheme() {
  protocol.handle(SCHEME, async (request) => {
    const url = new URL(request.url);
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (!rel) rel = 'index.html';
    const full = path.normalize(path.join(RENDERER, rel));
    if (full !== RENDERER && !full.startsWith(RENDERER + path.sep)) {
      return new Response('forbidden: ' + rel, { status: 403 });
    }
    const TYPES = {
      '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
      '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
      '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
      '.gz': 'application/gzip', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
      '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
      '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm'
    };
    try {
      const body = await fs.promises.readFile(full);
      return new Response(body, {
        status: 200,
        headers: { 'content-type': TYPES[path.extname(full).toLowerCase()] || 'application/octet-stream' }
      });
    } catch (e) {
      return new Response('not found: ' + rel, { status: 404 });
    }
  });
}

let win = null;
let tray = null;

ipcMain.on('win:cmd', (ev, c) => {
  if (!win) return;
  if (c === 'min') win.minimize();
  else if (c === 'max') { win.isMaximized() ? win.unmaximize() : win.maximize(); }
  else if (c === 'close') win.close();
});
ipcMain.handle('app:info', () => ({
  product: PRODUCT,
  version: app.getVersion(),
  platform: process.platform,
  dataDir: app.getPath('userData')
}));
ipcMain.handle('app:open', (ev, u) => {
  if (typeof u === 'string' && /^https:\/\//.test(u) && u.length <= 2048) shell.openExternal(u);
});

function create() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 420, minHeight: 600,
    backgroundColor: BACKGROUND, title: PRODUCT,
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 11 } }
      : { frame: false }),
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: false,
      nodeIntegration: false,
      sandbox: false
    }
  });
  if (SCHEME) {
    if (!global.__aethonSchemeInstalled) { global.__aethonSchemeInstalled = true; installScheme(); }
    win.loadURL(SCHEME + '://bundle/index.html');
  } else {
    win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  }
  // The window shows the bundled shell and nothing else; links leave for the system browser.
  win.webContents.on('will-navigate', (e, u) => {
    const internal = u.startsWith('file://') || (SCHEME && u.startsWith(SCHEME + '://'));
    if (!internal) { e.preventDefault(); if (/^https:/.test(u)) shell.openExternal(u); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('maximize', () => win.webContents.send('win:state', true));
  win.on('unmaximize', () => win.webContents.send('win:state', false));
}

function menu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: PRODUCT, submenu: [{ role: 'quit' }] },
    { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }
  ]));
}

const lock = app.requestSingleInstanceLock();
if (!lock) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    menu();
    create();
    if (process.platform === 'darwin' && app.dock) {
      try { app.dock.setIcon(nativeImage.createFromPath(path.join(__dirname, 'icon.png'))); } catch (e) {}
    }
    try {
      const icon = path.join(__dirname, 'tray.png');
      if (fs.existsSync(icon)) {
        tray = new Tray(nativeImage.createFromPath(icon));
        tray.setToolTip(PRODUCT);
        tray.on('click', () => { if (win) { win.show(); win.focus(); } });
      }
    } catch (e) {}
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) create(); });
}
