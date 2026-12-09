'use strict';
// One desktop shell for every DATUM product.
//
// EON, CORTEX, LUCID, FORGE and PRISM each grew their own Electron project, and each one
// was a version-pinned copy: 158 hardcoded lines per product per release. This is the
// single pattern they migrate onto. Everything product-specific arrives in
// app-config.json, which assemble.mjs writes from the workflow inputs.
const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, 'app-config.json'), 'utf8'));
const PRODUCT = CONFIG.product || 'DATUM';
const BACKGROUND = CONFIG.background || '#05070f';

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
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // The window shows the bundled shell and nothing else; links leave for the system browser.
  win.webContents.on('will-navigate', (e, u) => {
    if (!u.startsWith('file://')) { e.preventDefault(); if (/^https:/.test(u)) shell.openExternal(u); }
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
