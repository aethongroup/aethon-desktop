const {app, BrowserWindow, Menu, session, desktopCapturer, systemPreferences} = require('electron');
const path = require('path');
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

// Read the language the setup wizard wrote on install (setup-language.txt next to the exe).
function wizardLang(){
  try {
    const fs = require('fs');
    const dirs = [];
    try { dirs.push(path.dirname(process.execPath)); } catch (e) {}
    if (process.resourcesPath) { try { dirs.push(path.join(process.resourcesPath, '..')); } catch (e) {} }
    for (const d of dirs) {
      try {
        const f = path.join(d, 'setup-language.txt');
        if (fs.existsSync(f)) {
          const v = fs.readFileSync(f, 'utf8').trim();
          if (/^[a-z]{2}(-[a-zA-Z]{2,})?$/.test(v)) return v;
        }
      } catch (e) {}
    }
  } catch (e) {}
  return null;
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
  // v52: custom title bar. The app draws the bar and keeps the OS window buttons.
  if (process.platform === 'win32') {
    opts.titleBarStyle = 'hidden';
    opts.titleBarOverlay = {color: '#0b080d', symbolColor: '#ff8a3d', height: 38};
  } else if (process.platform === 'darwin') {
    opts.titleBarStyle = 'hiddenInset';
    opts.trafficLightPosition = {x: 14, y: 14};
  }
  const win = new BrowserWindow(opts);
  Menu.setApplicationMenu(null);
  if (win.setMenuBarVisibility) win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.on('did-finish-load', () => {
    const wl = wizardLang();
    if (!wl) return;
    win.webContents.executeJavaScript("(function(){try{if(!localStorage.getItem('prism-lang')){localStorage.setItem('prism-lang'," + JSON.stringify(wl) + ");location.reload();return 'applied'}return 'kept'}catch(e){return 'err'}})()").then(r => console.log('setup-language:', r)).catch(() => {});
  });
  return win;
}
app.whenReady().then(async () => {
  setupPermissions();
  createWindow();
  app.on('activate', ()=>{ if(BrowserWindow.getAllWindows().length===0) createWindow(); });
});
app.on('window-all-closed', ()=>{ if(process.platform!=='darwin') app.quit(); });
