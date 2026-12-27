/* An uncaught exception in the main process is a modal alert by default: Electron shows "A JavaScript
   error occurred in the main process" and waits for a click. On a person's machine that is visible, if
   useless; on any headless runner it is invisible and indistinguishable from a hang. Run 48700017198
   is the evidence - a main thread sampled sitting in -[NSAlert runModal], process alive, no window, no
   debug port and 0 bytes on stderr, so telling a throw from a hang took a sample of a live process.
   This writes the stack to a file first and then exits non-zero, so the same defect reports itself.
   fs, os and path only, and above the Electron import, so a throw in that import is caught too. The
   same block is in every Electron app we ship; lucid-desk-src/main.js carries the original, 9848c9be. */
try {
  const _fs0 = require('fs'), _os0 = require('os'), _path0 = require('path');
  const _crashLog = process.env.CORTEX_CRASH_LOG || _path0.join(_os0.tmpdir(), 'cortex-main-crash.log');
  process.on('uncaughtException', (e) => {
    const line = JSON.stringify({
      at: new Date().toISOString(), pid: process.pid, platform: process.platform, arch: process.arch,
      argv: process.argv.slice(1), message: String((e && e.message) || e), stack: String((e && e.stack) || '')
    }) + '\n';
    try { _fs0.appendFileSync(_crashLog, line); } catch (_) { /* a crash log that cannot be written must not change the crash */ }
    try { process.stderr.write('[cortex] main process threw: ' + line); } catch (_) {}
    process.exit(1);
  });
} catch (e) { /* nothing here may stop the app from starting */ }
const {app, BaseWindow, WebContentsView, Menu, protocol, net, shell, ipcMain, session, systemPreferences} = require('electron');

/* THE LANGUAGE THIS PRODUCT IS, SET BEFORE ANY WINDOW EXISTS. Main's rule, 2026-12-25: no app detects the device's
   language - each opens in the one it declares and the person changes it in Settings. Without this line Chromium inherits
   the operating system's language, which is the device detection the rule removed; with it, --lang is a fact about the
   product, declared beside its name in package.json. A package that names no language is refused rather than defaulted,
   because a silent default is how English crept back into an Arabic app. */
const DECLARED_LANG = (() => {
  try { return String(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'package.json'), 'utf8')).lang || ''); }
  catch (e) { return ''; }
})();
if (!['ar', 'en', 'fr'].includes(DECLARED_LANG)) {
  console.error('FAIL: this package declares no language (package.json lang must be ar, en or fr), so Chromium would open in ' +
    'whatever language the machine speaks - the device detection this replaced');
  process.exit(1);
}
app.commandLine.appendSwitch('lang', DECLARED_LANG);
const path = require('path');
const fs = require('fs');
// Upgrading from OMNIVERSE 5.x: keep the existing user data (sign-in, settings, library).
const _oldData = path.join(app.getPath('appData'), 'OMNIVERSE');
app.setPath('userData', fs.existsSync(_oldData) ? _oldData : path.join(app.getPath('appData'), 'CORTEX'));
const {pathToFileURL} = require('url');
// ---- GPU rescue: a missing or dying GPU must not leave a blank window with no explanation ----
// A machine with no GPU, a VM, a remote-desktop session or a broken driver can stop the compositor
// from starting, or kill it mid-run. Either way, restart once in software rendering instead of
// showing an empty frame. The marker file stops it from looping if software rendering fails too.
const AETHON_BOOT = Date.now();
let aethonFirstFrame = false;
function aethonNote(line) {
  try {
    const p = path.join(app.getPath('userData'), 'gpu-rescue.log');
    fs.mkdirSync(path.dirname(p), {recursive: true});
    fs.appendFileSync(p, new Date().toISOString() + ' ' + line + '\n');
  } catch (e) {}
}
function aethonMarkFrame() {
  if (aethonFirstFrame) return;
  aethonFirstFrame = true;
  const ms = Date.now() - AETHON_BOOT;
  // Always recorded, never only when slow: this line is the app's own statement that it painted,
  // and the release gate pairs it with a screen sample so neither claim stands alone.
  aethonNote('first-frame ' + ms + 'ms' + (ms > 20000 ? ' (slow, no rescue)' : ''));
}
function aethonRescue(why) {
  if (process.argv.includes('--disable-gpu')) return;
  if (process.env.AETHON_NOGPU === '1') return;
  let marker = '';
  try { marker = path.join(app.getPath('userData'), 'gpu-rescue.txt'); } catch (e) {}
  try {
    if (marker && fs.existsSync(marker) && Date.now() - fs.statSync(marker).mtimeMs < 15 * 60 * 1000) { aethonNote('rescue suppressed, one already happened in the last 15 minutes: ' + why); return; }
    if (marker) { fs.mkdirSync(path.dirname(marker), {recursive: true}); fs.writeFileSync(marker, new Date().toISOString() + ' ' + why + '\n'); }
  } catch (e) {}
  aethonNote('rescue: ' + why);
  try { console.log('gpu-rescue: ' + why + ', restarting with software rendering'); } catch (e) {}
  try { app.relaunch({args: process.argv.slice(1).concat(['--disable-gpu'])}); } catch (e) { return; }
  app.exit(0);
}
app.on('child-process-gone', (e, d) => { if (d && d.type === 'GPU') aethonRescue('gpu-process-' + (d.reason || 'gone')); });
app.whenReady().then(() => {
  // 90s, not 15: a big project on a slow disk can honestly take that long to paint, and demoting a
  // healthy machine to software rendering would make everything after it slower with no explanation.
  const t = setTimeout(() => {
    if (!aethonFirstFrame) aethonRescue('no-first-frame after ' + Math.round((Date.now() - AETHON_BOOT) / 1000) + 's');
  }, 90000);
  if (t.unref) t.unref();
});
if (process.env.AETHON_TEST_GPU_RESCUE === '1') {
  app.whenReady().then(() => setTimeout(() => app.emit('child-process-gone', {}, {type: 'GPU', reason: 'crashed'}), 3000));
}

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
  // A launch size the release gate can set, so a test that clicks Maximize has a window with room to
// grow. Only read when the variable is present; a normal launch is unchanged. Clamped to the same
// minimums the window already declares, so a test cannot ask for a size the app would refuse.
const sizeEnv = process.env.AETHON_WINDOW_SIZE || '';
const sizeMatch = /^(\d{2,5})x(\d{2,5})$/.exec(sizeEnv.trim());
const winW = sizeMatch ? Math.max(900, Number(sizeMatch[1])) : 1280;
const winH = sizeMatch ? Math.max(600, Number(sizeMatch[2])) : 800;
// Window chrome, one bar on every platform. The window is frameless everywhere and our own three dots
// are the controls, so the bar looks and behaves the same on macOS, Windows and Linux and the name sits
// in the middle of a bar we own.
//
// It used to be `frame: isMac`, which gave macOS a native title bar - the OS traffic lights - while this
// same bar also drew our three dots underneath it. Two sets of controls on one window, on the only
// platform where it could happen. The comment above the line already said macOS was the frameless window
// with our dots; the code said otherwise. Now both say the same thing.
//
// ON WINDOWS THE CAPTION BUTTONS ARE THE SYSTEM'S, AND THE BAR LEAVES THEM THEIR SPACE.
//
// The rule is not "draw or do not draw": it is that on win32 the close, minimise and maximise a person
// clicks are the OS's own, and our bar keeps that corner clear. Measured 2026-12-27, run 52096166263:
// "FAIL CORTEX: the app still draws 3 macOS-style window dot(s) where the OS draws the caption buttons"
// and "FAIL CORTEX: the bar reserves only 0px on the right, so the system caption buttons would sit on top
// of the CORTEX title". Before that the same run's gate had passed on the installer, the update over an
// OMNIVERSE folder and the updater registration, so the window chrome was the only thing left wrong.
//
// So win32 gets titleBarStyle: 'hidden' with titleBarOverlay, which is how Electron hands a frameless-looking
// window its native caption buttons back; the bar keeps 138px clear at the inline end for them (titlebar.html)
// and draws no dots of its own there. Linux and macOS keep the program's own three dots, because on those
// two the OS is not drawing anything for us to defer to. Snap Layouts and the window menu come back with the
// overlay on Windows, which is a gain, not a cost: they were only ever lost because the overlay was.
const isWin32 = process.platform === 'win32';
const winOpts = {width: winW, height: winH, minWidth: 900, minHeight: 600, backgroundColor: '#070b16', title: 'CORTEX', icon: path.join(__dirname, 'icon.png'), frame: false,
  ...(isWin32 ? {titleBarStyle: 'hidden', titleBarOverlay: {color: '#070b16', symbolColor: '#dbeeff', height: 36}} : {})};
win = new BaseWindow(winOpts);
  bar = new WebContentsView({webPreferences: {preload: path.join(__dirname, 'tb-preload.js'), contextIsolation: true, nodeIntegration: false}});
  content = new WebContentsView({webPreferences: {preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false}});
  win.contentView.addChildView(content);
  win.contentView.addChildView(bar);
  bar.webContents.loadFile(path.join(__dirname, 'titlebar.html'), {query: {os: process.platform}});
  /* The page's own root scrollbar was drawn by Chromium down the far right, outside the app's
     layout, over the column the page leaves empty. Hiding the root bar is the wrapper's part: the
     content still scrolls with the wheel and the keyboard, and inner scroll areas keep their own
     bars. The reason the page is taller than the window at all is the home grid, which belongs to
     the web source and is fixed there. */
  content.webContents.on('did-finish-load', () => {
    content.webContents.insertCSS('html{scrollbar-width:none}html::-webkit-scrollbar{width:0;height:0}').catch(() => {});
  });
  content.webContents.setWindowOpenHandler(({url}) => { shell.openExternal(url); return {action: 'deny'}; });
  /* A subresource that never arrives is the whole page: measured 2026-12-16, a copy missing app.js opened
     this window and left it empty, the renderer printed only the CSP warning, and the only trace was
     net::ERR_FILE_NOT_FOUND in the main process - which is not a console line anyone watching the page sees.
     Name it where a person reads it. */
  try {
    content.webContents.session.webRequest.onErrorOccurred({urls: ['app://*/*']}, (d) => {
      try { console.log('FAIL [desk]: ' + d.url + ' did not load (' + d.error + ') - the page cannot paint without it'); } catch (e) {}
    });
  } catch (e) {}
  content.webContents.loadURL('app://omniverse/index.html');
  // First launch after install: use the language picked in the installer wizard.
  content.webContents.once('did-finish-load', () => {
    aethonMarkFrame();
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
  // In-app updates: check the shared version route, verify the checksum, then hand off. The module
  // reports and the caller decides; it never applies on its own.
  const updater = require('./updater.cjs');
  updater.installUpdater({app, ipcMain, getWindow: () => content});
  // The startup line: every product says what it is, in a file, from the moment it runs.
  try { updater.logStartup(app, app.getVersion(), process.platform + '-' + process.arch); } catch (e) {}
  // Test hook, same idea as AETHON_TEST_GPU_RESCUE: run the real check in the real app process and
  // print what it reports, then exit. AETHON_UPDATE_SELFTEST can name the version to pretend to be.
  if (process.env.AETHON_UPDATE_SELFTEST) {
    const fake = process.env.AETHON_UPDATE_SELFTEST === '1' ? null : process.env.AETHON_UPDATE_SELFTEST;
    const fakeApp = fake ? {getVersion: () => fake} : app;
    updater.updateCheck(fakeApp).then(v => {
      console.log('update-selftest ' + JSON.stringify(v));
      setTimeout(() => app.exit(0), 300);
    }).catch(e => { console.log('update-selftest error ' + String(e && e.message)); app.exit(1); });
  }
  app.on('activate', () => { if (BaseWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { app.quit(); });
