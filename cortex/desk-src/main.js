const {app, BaseWindow, WebContentsView, Menu, protocol, net, shell, ipcMain, session, systemPreferences} = require('electron');
const path = require('path');
const fs = require('fs');
// Upgrading from OMNIVERSE 5.x: keep the existing user data (sign-in, settings, library).
const _oldData = path.join(app.getPath('appData'), 'OMNIVERSE');
app.setPath('userData', fs.existsSync(_oldData) ? _oldData : path.join(app.getPath('appData'), 'CORTEX'));
const {pathToFileURL} = require('url');
protocol.registerSchemesAsPrivileged([{scheme: 'app', privileges: {standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true}}]);
const ROOT = path.join(__dirname, 'app');
const TB = 36;
let win, bar, content;
function layout(){
  const [w, h] = win.getContentSize();
  bar.setBounds({x: 0, y: 0, width: w, height: TB});
  content.setBounds({x: 0, y: TB, width: w, height: Math.max(0, h - TB)});
}
function createWindow(){
  win = new BaseWindow({width: 1280, height: 800, minWidth: 900, minHeight: 600, backgroundColor: '#070b16', title: 'CORTEX', frame: false, icon: path.join(__dirname, 'icon.png')});
  bar = new WebContentsView({webPreferences: {preload: path.join(__dirname, 'tb-preload.js'), contextIsolation: true, nodeIntegration: false}});
  content = new WebContentsView({webPreferences: {preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false}});
  win.contentView.addChildView(content);
  win.contentView.addChildView(bar);
  bar.webContents.loadFile(path.join(__dirname, 'titlebar.html'));
  content.webContents.setWindowOpenHandler(({url}) => { shell.openExternal(url); return {action: 'deny'}; });
  content.webContents.loadURL('app://omniverse/index.html');
  // First launch after install: use the language picked in the installer wizard.
  content.webContents.once('did-finish-load', () => {
    try {
      let c = require('fs').readFileSync(path.join(path.dirname(process.execPath), 'setup-language.txt'), 'utf8').trim();
      if (c === 'zh-CN') c = 'zh';
      if (!/^[a-zA-Z-]{2,6}$/.test(c)) return;
      content.webContents.executeJavaScript('(function(){if(localStorage.getItem("omni.lang"))return false;localStorage.setItem("omni.lang",' + JSON.stringify(c) + ');return true})()').then(ch => { if (ch) content.webContents.reload(); }).catch(() => {});
    } catch (e) {}
  });
  layout();
  win.on('resize', layout); win.on('maximize', layout); win.on('unmaximize', layout);
  win.on('closed', () => { win = null; });
}
ipcMain.on('tb:min', () => win && win.minimize());
ipcMain.on('tb:max', () => { if (!win) return; win.isMaximized() ? win.unmaximize() : win.maximize(); });
ipcMain.on('tb:close', () => win && win.close());
app.whenReady().then(() => {
  require('./auth-main').setup();
  protocol.handle('app', (req) => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/' || p === '') p = '/index.html';
    const f = path.normalize(path.join(ROOT, p));
    if (!f.startsWith(ROOT)) return new Response('Forbidden', {status: 403});
    return net.fetch(pathToFileURL(f).toString());
  });
  // Real permission handling: first use of camera, microphone or location asks the OS where it can (macOS), otherwise the OS privacy switch decides.
  const ALLOWED = ['media', 'geolocation', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'persistent-storage'];
  session.defaultSession.setPermissionRequestHandler(async (wc, perm, cb, details) => {
    if (!ALLOWED.includes(perm)) return cb(false);
    if (perm === 'media' && process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
      try {
        const t = (details && details.mediaTypes) || ['audio', 'video'];
        let ok = true;
        if (t.includes('audio')) ok = (await systemPreferences.askForMediaAccess('microphone')) && ok;
        if (t.includes('video')) ok = (await systemPreferences.askForMediaAccess('camera')) && ok;
        return cb(ok);
      } catch (e) { return cb(false); }
    }
    cb(true);
  });
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ALLOWED.includes(perm));
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => { if (BaseWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { app.quit(); });
