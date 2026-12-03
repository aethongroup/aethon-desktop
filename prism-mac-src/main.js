const {app, BrowserWindow, Menu, session, desktopCapturer, systemPreferences, ipcMain} = require('electron');
const path = require('path');
const fs = require('fs');
const ALLOWED = ['media','mediaKeySystem','display-capture','clipboard-read','clipboard-sanitized-write','fullscreen','notifications','persistent-storage'];
function setupPermissions(){
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler(async (wc, perm, cb, details) => {
    if (!ALLOWED.includes(perm)) return cb(false);
    // Real OS prompt at first use (macOS). Windows/Linux have no per-app prompt: the OS privacy switch decides.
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
  ses.setPermissionCheckHandler((wc, perm) => ALLOWED.includes(perm));
  try {
    ses.setDisplayMediaRequestHandler((req, cb) => {
      desktopCapturer.getSources({types: ['screen', 'window']}).then(src => {
        if (!src.length) return cb({});
        cb({video: src[0], audio: 'loopback'});
      }).catch(() => cb({}));
    }, {useSystemPicker: true});
  } catch (e) {}
}
async function askOsAccess(){
  // macOS only: Windows/Linux have no per-app prompt here, the OS privacy settings decide.
  if (process.platform !== 'darwin' || !systemPreferences.askForMediaAccess) return;
  try { await systemPreferences.askForMediaAccess('microphone'); await systemPreferences.askForMediaAccess('camera'); } catch (e) {}
}
function createWindow(){
  const opts = {
    width: 1280, height: 800,
    minWidth: 480, minHeight: 380,
    backgroundColor: '#07040a',
    title: 'PRISM',
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    show: false,
    webPreferences: {contextIsolation: true, nodeIntegration: false, webSecurity: false}
  };
  // v53: frameless window; the app draws the full AETHON title bar (no OS buttons, no mac dots).
  opts.frame = false;
  opts.webPreferences.preload = path.join(__dirname, 'preload.js');
  const win = new BrowserWindow(opts);
  ipcMain.on('win:cmd', (ev, c) => { if (win.isDestroyed()) return; if (c === 'min') win.minimize(); else if (c === 'max') { win.isMaximized() ? win.unmaximize() : win.maximize(); } else if (c === 'close') win.close(); });
  Menu.setApplicationMenu(null);
  if (win.setMenuBarVisibility) win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  // First launch: use the language chosen in the installer (setup-language.txt), only if the user has no language saved yet.
  win.webContents.once('did-finish-load', () => {
    const wizardLang = readWizardLang();
    if (!wizardLang) return;
    win.webContents.executeJavaScript(
      "(function(){try{if(localStorage.getItem('prism-lang'))return 'kept';var c=" + JSON.stringify(wizardLang) +
      ";if(typeof WL!=='undefined'&&WL.indexOf(c)<0)return 'unsupported';if(typeof setLang==='function'){setLang(c);return 'set';}localStorage.setItem('prism-lang',c);return 'stored';}catch(e){return 'err';}})()"
    ).then(r => { console.log('setup-language:', r); }).catch(() => {});
  });
  return win;
}
function readWizardLang(){
  const dirs = [];
  try { dirs.push(app.getPath('userData')); } catch (e) {}
  try { dirs.push(path.dirname(process.execPath)); } catch (e) {}
  if (process.resourcesPath) dirs.push(process.resourcesPath);
  dirs.push(__dirname);
  for (const d of dirs) {
    try {
      const t = fs.readFileSync(path.join(d, 'setup-language.txt'), 'utf8').trim().split(/\s+/)[0];
      if (/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(t)) return t;
    } catch (e) {}
  }
  return null;
}
app.whenReady().then(async () => {
  setupPermissions();
  createWindow();
  app.on('activate', ()=>{ if(BrowserWindow.getAllWindows().length===0) createWindow(); });
});
app.on('window-all-closed', ()=>{ if(process.platform!=='darwin') app.quit(); });
