/* An uncaught exception in the main process is a modal alert by default: Electron shows "A JavaScript
   error occurred in the main process" and waits for a click. On a person's machine that is visible, if
   useless; on any headless runner it is invisible and indistinguishable from a hang. Run 48700017198
   is the evidence - 1.10.12's main thread sampled sitting in -[NSAlert runModal], process alive, no
   window, no debug port, and 0 bytes on stderr, so finding out took a sample of a live process. This
   writes the stack to a file first and then exits non-zero, so the same defect reports itself. fs, os
   and path only, and above the Electron import, so a throw in that import is caught too. */
try {
  const _fs0 = require('fs'), _os0 = require('os'), _path0 = require('path');
  const _crashLog = process.env.LUCID_CRASH_LOG || _path0.join(_os0.tmpdir(), 'lucid-main-crash.log');
  process.on('uncaughtException', (e) => {
    const line = JSON.stringify({
      at: new Date().toISOString(), pid: process.pid, platform: process.platform, arch: process.arch,
      argv: process.argv.slice(1), message: String((e && e.message) || e), stack: String((e && e.stack) || '')
    }) + '\n';
    try { _fs0.appendFileSync(_crashLog, line); } catch (_) { /* a crash log that cannot be written must not change the crash */ }
    try { process.stderr.write('[lucid] main process threw: ' + line); } catch (_) {}
    process.exit(1);
  });
} catch (e) { /* nothing here may stop the app from starting */ }
/* Proof of life, written before anything else loads.
   A mac probe that gets a live process, an empty app.log and no window cannot tell "main.js never ran"
   from "main.js ran and created nothing" - both look the same from outside, and one is a broken build
   while the other is a blocked main process. Run 48683378248 sat in exactly that gap: 20 seconds alive,
   0 bytes of output with Electron's own logging on, app.log 0 bytes, nothing listening. So the app now
   says it started, before it does anything else. fs and path only, above the Electron import on purpose:
   if Electron itself cannot load, this line is still written and the difference is visible. */
try {
  const _fs = require('fs'), _path = require('path'), _os = require('os');
  const _where = process.env.LUCID_MAIN_MARKER || _path.join(_os.tmpdir(), 'lucid-main-started.log');
  const _page = _path.join(__dirname, 'www', 'index.html');
  _fs.appendFileSync(_where, JSON.stringify({
    at: new Date().toISOString(), pid: process.pid, argv: process.argv.slice(1),
    dirname: __dirname, cwd: process.cwd(), page: _page,
    pagePresent: _fs.existsSync(_page), platform: process.platform, arch: process.arch,
    execPath: process.execPath
  }) + '\n');
} catch (e) { /* a marker that cannot be written must never stop the app */ }
/* LUCID desktop shell. The UI is bundled in www/ and loaded with loadFile: no remote start URL.
   Chat history, settings and the offline outbox live in the renderer's localStorage (userData). */
const { app, BrowserWindow, Menu, Tray, shell, ipcMain, nativeImage, net, session, systemPreferences } = require('electron');
const path = require('path');
/* The desk agent: the part that actually operates the machine. It is spawned as its own process and
   spoken to over a named pipe; the shell never imports its internals. Before this existed the agent
   was a program in the tree that nothing started, so a person installing LUCID could not reach any
   of it. Windows only for now - its win/ layer is UI Automation and PowerShell. */
const { createAgentClient } = require('./agent-client');
let agentClient = null;
const BASE = 'https://aethongroup.pages.dev';
/* The auth API is not on the sign-in page's host. aethongroup answers /api/auth/* with a 301 to
   datumhq, and a 301 turns the handoff POST into a GET, so the exchange has to be made against
   datumhq itself. Both hosts are allowed below on purpose: a renderer still running an older
   cached script asks aethongroup, and that request must reach the network and fail where it can be
   seen, not be dropped silently here with status 0. */
const API = 'https://datumhq.pages.dev';
let win = null, tray = null, quitting = false;

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

const icon = () => nativeImage.createFromPath(path.join(__dirname, 'www', 'icon-512.png'));

function createWindow() {
  win = new BrowserWindow({
    width: 1100, height: 780, minWidth: 380, minHeight: 520,
    title: 'LUCID', backgroundColor: '#07070c', icon: icon(), show: false,
    /* macOS keeps its own traffic lights. Windows and Linux run frameless and the page draws the
       mac-style dots, so the controls look the same on every platform (his standing pick). */
    frame: process.platform === 'darwin',
    /* On macOS frame:true keeps the native window, and hiddenInset is what puts the traffic lights
       on top of our own bar instead of under a full native title bar. Without it the window draws
       both bars: double chrome. trafficLightPosition only has an effect alongside it. */
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 12 } } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  /* A SECOND LAUNCH MUST NEVER SHOW HIM A CHROMIUM ERROR PAGE. Measured on the second-launch rig (run
     50816264690): the second start's navigation came back as protocol=chrome-error:, title empty, 39 bytes of
     html - what a person would see is the browser's own error page inside the app's window. Whatever makes a
     navigation fail, the shell's job is to get its own page on the glass: it loads the app by file URL, and if
     a load fails it tries again with a cache-busting query, up to three times, logging every attempt. The one
     reload that used to follow a failure is replaced by this, because a failed page counts as finished and
     the pair looped about fourteen times a second. */
  const indexPath = path.join(__dirname, 'www', 'index.html');
  let loadAttempts = 0;
  const loadApp = (why) => {
    loadAttempts += 1;
    const url = 'file://' + indexPath + (loadAttempts > 1 ? '?fallback=' + loadAttempts : '');
    try { updLog('window: loading the app (' + (why || 'first load') + '), attempt ' + loadAttempts + ': ' + url); } catch (e) {}
    return win.loadURL(url).catch((e) => { try { updLog('window: loadURL failed: ' + ((e && e.message) || e)); } catch (e2) {} });
  };
  loadApp('first load');
  /* THE PAGE ASKS ONCE AND LISTENS AFTERWARDS. Measured on run 50801340506: the update row was in the document
     with no text and hidden=true, because the page's single state() call landed while the check was still
     running and the push that carried the answer arrived before the page had a listener. A row that is only
     correct if an event beats a script is not correct. The current state is pushed again once the page is
     ready, so a listener that arrives late still gets the truth. */
  /* Once per window, not once per load: a page that fails and reloads fires this every time, and a log that
     repeats it fourteen times a second is noise, not evidence. */
  let finishedLogged = false;
  win.webContents.on('did-finish-load', () => {
    try {
      if (!finishedLogged) { finishedLogged = true; updLog('window: the page finished loading, pushing the updater state to it'); }
      updPush();
    } catch (e) {}
  });
  /* A WINDOW THAT LOADS NOTHING IS A WINDOW A PERSON STARES AT. Until now a failed load was silent: the window
     appeared, drew nothing, and no line anywhere said why. Two launches in a row on the same profile did
     exactly that on run 50801340506, with four processes alive and a blank body. This says why and reloads
     once, and a renderer that dies is recorded rather than inferred from a screenshot. */
  /* ONE reload, never a loop. Measured on the second-launch rig (run 50816264690): the page failed, the reload
     was issued, the failed page counted as finished, and the pair repeated about fourteen times a second - a
     shell burning a core on a blank window. The counter lives for the window, not the page, so a page that
     cannot load is reported once and left alone. */
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => {
    updLog('window: the page failed to load (' + code + ' ' + desc + ') for ' + url + (isMain ? '' : ' (not the main frame)'));
    if (!isMain) return;
    if (loadAttempts >= 3) {
      updLog('window: three attempts and the app still has no page; leaving this window as it is rather than looping, and this line is the record of why');
      return;
    }
    setTimeout(() => { loadApp('after a failed load'); }, 800);
  });
  win.webContents.on('render-process-gone', (e, d) => updLog('window: the renderer went away: ' + JSON.stringify(d)));
  // First launch after install: use the language picked in the installer wizard (UI is English or Arabic; reply language follows the pick).
  win.webContents.once('did-finish-load', () => {
    try {
      let c = require('fs').readFileSync(path.join(path.dirname(process.execPath), 'setup-language.txt'), 'utf8').trim();
      if (!/^[a-zA-Z-]{2,8}$/.test(c)) return;
      win.webContents.executeJavaScript('(function(c){try{if(localStorage.getItem("lucid.v1"))return false;var o={};if(/^ar/i.test(c))o.lang="ar";var L=window.LUCID_LANGS||[];for(var i=0;i<L.length;i++){if(L[i][0].toLowerCase()===c.toLowerCase()||L[i][0].split("-")[0].toLowerCase()===c.split("-")[0].toLowerCase()){o.reply=L[i][0];break;}}if(!o.lang&&!o.reply)return false;localStorage.setItem("lucid.v1",JSON.stringify(o));return true}catch(e){return false}})' + '(' + JSON.stringify(c) + ')').then(ch => { if (ch) win.webContents.reload(); }).catch(() => {});
    } catch (e) {}
  });
  win.once('ready-to-show', () => { try { updLog('window: ready to show, showing it'); } catch (e) {} win.show(); });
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
    const u = String(url);
    if (!u.startsWith(BASE + '/') && !u.startsWith(API + '/')) return { status: 0, text: '' };
    const headers = {}; if (body) headers['content-type'] = 'application/json'; if (auth) headers.authorization = 'Bearer ' + auth;
    const r = await net.fetch(url, { method: method || 'GET', headers, body: body || undefined });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 0, text: '' }; }
});

/* sign-in: the DATUM page in its own window; the aethonlucid://auth?code=... redirect is caught
   here. The scheme is aethonlucid, not lucid: the handoff endpoint refuses file:// returns
   outright and accepts the custom schemes, so this is the only return an installed app can
   use. Both spellings are caught so a link built before the rename still lands. */
ipcMain.handle('aethon:beginAuth', () => new Promise((resolve) => {
  const aw = new BrowserWindow({ width: 480, height: 720, parent: win, modal: false, title: 'LUCID sign-in', backgroundColor: '#06060d', autoHideMenuBar: true,
    webPreferences: { partition: 'persist:aethon-auth', contextIsolation: true, nodeIntegration: false, sandbox: true } });
  let done = false;
  const finish = (code) => { if (done) return; done = true; resolve(code || null); if (!aw.isDestroyed()) aw.destroy(); };
  const check = (e, url) => {
    if (typeof url === 'string' && /^(?:aethon)?lucid:\/\//.test(url)) { if (e && e.preventDefault) e.preventDefault(); const m = url.match(/([0-9a-fA-F]{64})/); finish(m ? m[1] : null); }
  };
  aw.webContents.on('will-redirect', check); aw.webContents.on('will-navigate', check);
  aw.webContents.setWindowOpenHandler(({ url }) => { check(null, url); return { action: 'deny' }; });
  aw.on('closed', () => finish(null));
  aw.loadURL(BASE + '/?return=' + encodeURIComponent('aethonlucid://auth'));
}));

/* device layer: window theme + OS-level microphone access */
ipcMain.handle('lucid:theme', () => true);

/* Window controls for the mac-style dots drawn by the page. macOS never calls these: it keeps its
   own traffic lights, and the page draws no dots there. */
ipcMain.on('lucid:winClose', () => { if (win) win.close(); });
ipcMain.on('lucid:winMinimize', () => { if (win) win.minimize(); });
ipcMain.on('lucid:winToggleMax', () => { if (!win) return; if (win.isMaximized()) win.unmaximize(); else win.maximize(); });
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


/* ---- updater -----------------------------------------------------------------------------
   The UI is file://, so a service worker can never register and the page cannot update itself.
   The check runs here instead: main asks datum-dl for /version/lucid/<os>, compares with
   app.getVersion(), and only offers an update when the route is strictly newer. Nothing is
   downloaded until the user clicks, the bytes are checked against the route's own .sha256, and
   only then is the file handed to the OS. LUCID_UPDATE_BASE and LUCID_UPDATE_DRYRUN exist so the
   e2e can drive the same code against a stub without installing anything. */
/* Test hooks, gated on an unpackaged build. In a packaged app both are ignored: the route also
   serves the .sha256 the download is checked against, so letting the environment move the base
   would make the checksum check decoration for anyone who can set a variable. */
const UPD_PACKAGED = app.isPackaged === true;
const UPD_BASE = (!UPD_PACKAGED && process.env.LUCID_UPDATE_BASE) || 'https://datum-dl.pages.dev';
const UPD_DRYRUN = !UPD_PACKAGED && process.env.LUCID_UPDATE_DRYRUN === '1';
/* The OS segment comes from what is actually running, not from the common case: an AppImage install
   sets APPIMAGE and must be offered the AppImage, or the app downloads a .deb and hands it to the OS
   instead of replacing itself. Routes in use: windows, mac (arm64), mac-intel (x64), linux
   (AppImage), linux-deb. */
const updOS = () => process.platform === 'win32' ? 'windows'
  : process.platform === 'darwin' ? (process.arch === 'arm64' ? 'mac' : 'mac-intel')
  : (process.env.APPIMAGE ? 'linux' : 'linux-deb');
/* Which package this process is running inside, so the page never offers an action the format cannot
   deliver. An AppImage replaces its own file and reopens; a .deb cannot replace itself without a
   privilege prompt, which is the opposite of an update that arrives without him doing anything; a
   Windows build hands off to NSIS; a Mac dmg is mounted by the user. The card reads this and says
   something true for each. */
const UPD_PKG = process.platform === 'win32' ? 'exe'
  : process.platform === 'darwin' ? 'dmg'
  : (process.env.APPIMAGE ? 'appimage' : 'deb');

/* What the updater did, in the app's own words, in its own data directory.
   An app that cannot say what it did when updating cannot be debugged from a user's machine: on
   1.10.17 a Windows proof could only read the shared shell's update.log, which this product does not
   write, and concluded "the app never reached the update code" from the absence of a file that was
   never going to exist. This writes one line per step - which feed was asked, what it answered, what
   was offered, the sha256 computed against the one the row named, and the handoff - and it is capped
   so a long-lived install cannot grow it without bound. A log that cannot be written never changes
   what the updater does. */
const UPD_LOG_MAX = 200 * 1024;
const { createUpdateLog } = require('./updatelog.cjs');
const lucidLog = createUpdateLog({ app, product: 'LUCID' });
function updLog(line) { lucidLog.write(line); }

/* THE STATIC DOCUMENT AND THE POLICY THAT KEEPS THE FLEET OFF THE COUNTER.
   LUCID used to ask /version/lucid/<os> on every launch. That route is a Worker invocation, and on 22 Dec the
   account's free Workers allowance ran out - aethon-dl was 89.4% of the account's requests and the rest of the
   fleet paid for it in 429s. versions.json is static: it costs no Worker request, it carries every product and
   platform row with version, url, size and sha256, and it answers a real ETag and a 304. update-check.cjs is
   the shared policy (four-hour floor, If-None-Match, never retry a 429) and update-doc.cjs turns its answer
   into the card's verdict.
   BOTH ARE REQUIRED, NOT ASSUMED. If a packaging change ever leaves one out, this says so and makes no check
   at all - the one outcome that is neither "current" nor a check on every launch. */
const UPD_DOC = UPD_BASE + '/versions.json';
let updPolicy = null, updDoc = null;
try { updPolicy = require('./update-check.cjs'); updDoc = require('./update-doc.cjs'); }
catch (e) { updLog('updater: the shared policy or the document reader is missing from this package (' + ((e && e.message) || e) + '), so no check will be made rather than one on every launch'); }

/* THE ROW THE LAST 200 ANSWERED, KEPT SO A 304 HAS SOMETHING TO MEAN. A 304 says the document has not changed;
   on a launch where this process has never read it, that sentence alone decides nothing, and reporting "could
   not check" for four hours would be the instrument-that-lies problem in reverse. The cached row is what the
   last 200 said, with the document's own generated stamp, and it is only ever used to answer a 304. */
const updRowFile = () => path.join(app.getPath('userData'), 'update-row.json');
function updReadCachedRow() {
  try { const j = JSON.parse(require('fs').readFileSync(updRowFile(), 'utf8')); return (j && j.row) || null; } catch (e) { return null; }
}
function updWriteCachedRow(row, generated) {
  try { require('fs').writeFileSync(updRowFile(), JSON.stringify({ generated: generated || null, at: new Date().toISOString(), row })); }
  catch (e) { updLog('check: the row could not be cached: ' + ((e && e.message) || e)); }
}

/* WHETHER THE UPDATE CAME BACK. The Windows self-update sweep on 2026-12-21 (1.10.104 -> 1.10.106) found the
   download, the checksum, the install and the version bump all working, and then "FAIL: the version moved but
   the app is not running again, so the update did not reopen it". A person presses Update, the app disappears,
   and nothing tells them whether it is coming back - on Windows they conclude it broke and stop using it.
   Two halves to the fix, and this is the second: the handoff writes a marker naming the version it expects to
   come back as, and the next start reads it and says whether it did. A marker that cannot be written never
   changes what the updater does; it only means the next start has nothing to answer with. */
const relaunchMarker = () => path.join(app.getPath('userData'), 'relaunch.json');
function writeRelaunchMarker(from, to) {
  try {
    require('fs').writeFileSync(relaunchMarker(), JSON.stringify({ from: String(from || ''), to: String(to || ''), at: new Date().toISOString() }));
    updLog('handoff: wrote the relaunch marker ' + from + ' -> ' + to + ', so the next start can say whether the update brought the app back');
  } catch (e) { updLog('handoff: could not write the relaunch marker: ' + ((e && e.message) || e)); }
}
function readRelaunchMarker() {
  try {
    const f = relaunchMarker();
    if (!require('fs').existsSync(f)) return null;
    const j = JSON.parse(require('fs').readFileSync(f, 'utf8'));
    require('fs').unlinkSync(f);
    return j;
  } catch (e) { updLog('relaunch: the marker could not be read: ' + ((e && e.message) || e)); return null; }
}
function reportRelaunch() {
  const back = readRelaunchMarker();
  if (!back) return;
  const now = app.getVersion();
  if (String(back.to) === String(now)) {
    updLog('relaunch: came back as ' + now + ' after handing ' + back.from + ' -> ' + back.to + '; the update reopened the app and the marker is cleared');
    return;
  }
  updLog('relaunch: came back as ' + now + ' but the update it handed over was ' + back.to + ' (from ' + back.from + ') - the installer did not bring the new build back, so what is running is not what was installed');
}

const upd = { app: 'lucid', os: null, current: null, status: 'idle', version: null, url: null,
  sha256Url: null, checks: 0, lastCheck: null, error: null, errorKind: null, target: null, file: null, sha256: null,
  verified: false, handed: false, progress: 0, base: UPD_BASE, packaged: UPD_PACKAGED, dryrun: UPD_DRYRUN,
  /* the version the handoff expects to come back as; null until an update is handed over */
  relaunchExpected: null,
  pkg: UPD_PKG };

function updPush() { if (win && !win.isDestroyed()) { try { win.webContents.send('lucid:update:state', Object.assign({}, upd)); } catch (e) {} } }
function verParts(v) { return String(v || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0); }
function verNewer(a, b) { const x = verParts(a), y = verParts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const p = x[i] || 0, q = y[i] || 0; if (p !== q) return p > q; } return false; }

/* ONE DOCUMENT, ONE VERDICT, AND THE THREE ANSWERS KEPT APART.
   decideFromCheck() in update-doc.cjs does the reading and is pure, so every branch below has a test without a
   window or a network. This function is only the part that touches Electron: the policy call, the log and the
   state the card paints.
   A CHECK THE CADENCE SKIPPED HAS NO VERDICT - it measured nothing, so the previous answer stands and the log
   says why it did not look. That is the difference between an updater a person trusts and one that says "up to
   date" because it never asked. */
async function updCheck(manual) {
  /* THE ANSWER THAT STANDS IS THE ONE TO PUT BACK. Everything a check writes is remembered here, because a
     check the cadence skips measured nothing and must leave the previous answer exactly as it was - see
     stateAfterSkip in update-doc.cjs for the measurement that cost this the update card. */
  const before = { status: upd.status, version: upd.version, url: upd.url, sha256Url: upd.sha256Url, error: upd.error, errorKind: upd.errorKind };
  upd.checks++; upd.lastCheck = new Date().toISOString(); upd.status = 'checking'; upd.error = null; updPush();
  upd.os = updOS(); upd.current = app.getVersion();
  if (!updPolicy || !updDoc) {
    upd.status = 'unknown'; upd.errorKind = 'instrument';
    upd.error = 'this package does not carry the shared update policy, so no check was made';
    updLog('check: not made - ' + upd.error); updPush(); return Object.assign({}, upd);
  }
  let r;
  try {
    updLog('check: asking ' + UPD_DOC + ' as version ' + app.getVersion() + (manual ? ' (the person asked)' : ' (startup, cadence applies)'));
    r = await updPolicy.check({ app, url: UPD_DOC, manual: !!manual, userAgent: 'lucid/' + app.getVersion() });
  } catch (e) {
    /* The policy does not throw, and this is here so a defect in it cannot take the updater down either. */
    r = { kind: 'error', message: String((e && e.message) || e) };
  }
  updLog('check: the policy returned ' + r.kind + (r.why ? ' (' + r.why + ')' : '') + (r.status ? ' ' + r.status : ''));
  const v = updDoc.decideFromCheck(r, updReadCachedRow(), app.getVersion(), { product: 'lucid', os: updOS() });
  if (v.status === 'skipped') {
    /* NOTHING WAS MEASURED, SO NOTHING CHANGES - and the log says what the card now says, so the two cannot
       disagree. This used to fall to 'idle' whenever the status was 'checking' (it always was, having just been
       set), which erased an available version and left a person on 1.10.156 with no way to update. */
    Object.assign(upd, updDoc.stateAfterSkip(before));
    updLog('check: skipped by the cadence (' + v.why + '), so nothing was measured and the previous answer stands: the card says ' + upd.status + (upd.version ? ' ' + upd.version : '') + (upd.error ? ' (' + upd.error + ')' : ''));
    updPush(); return Object.assign({}, upd);
  }
  if (v.row) updWriteCachedRow(v.row, v.generated);
  upd.status = v.status;
  upd.version = v.version || null;
  upd.url = v.url || null;
  upd.sha256Url = v.sha256Url || null;
  upd.errorKind = v.errorKind || null;
  upd.error = v.error || null;
  updLog('check: ' + v.status + (v.version ? ' version ' + v.version : '') + (v.errorKind ? ' (' + v.errorKind + ': ' + v.error + ')' : '') + (v.notModified ? ' from the cached row, because the document answered 304' : '') + (v.generated ? ' document generated ' + v.generated : ''));
  updPush(); return Object.assign({}, upd);
}

async function updDownload() {
  /* WHAT THIS PRESS WAS ASKED TO DO, WRITTEN BEFORE ANYTHING CAN GO WRONG. Measured 2026-12-23 on run
     51310666549: the card was pressed, the page's own state never moved, and update.log had no line after
     "check: available version 1.10.139" - so the record could not say whether the press arrived, whether
     this function returned at the guard below, or whether the download started and died. A path whose first
     line is written only after it has succeeded cannot be read from outside. This line is the entry. */
  updLog('download: asked for (status ' + upd.status + ', url ' + (upd.url ? 'set' : 'none') + ', version ' + (upd.version || 'none') + ')');
  if (upd.status !== 'available' || !upd.url) {
    updLog('download: not started, because the updater state is ' + upd.status + (upd.url ? '' : ' and no url is known') + ' - the card asked for a download the state does not support');
    return Object.assign({}, upd);
  }
  upd.status = 'downloading'; upd.progress = 0; upd.error = null; upd.errorKind = null; updPush();
  // Every failure is written down. On run 50756013645 the download succeeded and the update then
  // died with "Failed to parse URL from 9a3021a1...", and nothing in update.log said so - the card
  // showed it and the file, which is what a proof reads, did not.
  const fail = (kind, msg) => { upd.errorKind = kind; updLog('failed: ' + kind + ': ' + msg); throw new Error(msg); };
  /* EVERY THROW IS WRITTEN DOWN, NOT ONLY THE ONES THAT GO THROUGH fail(). The try below had no catch, so a
     rejected net.fetch, a refused write, or anything else that threw skipped fail() entirely and left
     update.log with nothing at all - which is exactly what run 51310666549 shows. The catch writes the error
     with its code, marks the state, and rethrows so the page still sees the rejection. */
  try {
    const fs = require('fs'), crypto = require('crypto');
    const name = (upd.url.split('/').pop() || 'lucid-update').replace(/[^A-Za-z0-9._-]/g, '_');
    /* An AppImage update has to land on the file the user actually launches, or the next launch is
       the old version again and the version line lies. So the bytes are written beside that file and
       renamed over it, which stays atomic on one filesystem; the running process keeps its own inode. */
    const appimg = process.env.APPIMAGE || '';
    const dir = appimg ? path.dirname(appimg) : path.join(app.getPath('userData'), 'updates');
    fs.mkdirSync(dir, { recursive: true });
    const dest = appimg ? path.join(dir, '.' + path.basename(appimg) + '.lucid-new') : path.join(dir, name);
    upd.target = appimg || dest;
    updLog('download: fetching ' + upd.url + ' -> ' + dest);
    /* A TIMEOUT THAT DEPENDS ON THE FETCH HONOURING A SIGNAL IS NOT A TIMEOUT. Run 51310666549 pressed
       Update on 1.10.121, the page's state never moved, and update.log had nothing after the check for
       nineteen minutes: the only thing between "fetching" and the next line was net.fetch, and the card
       stayed on Update as if the press had not happened. So the wait is bounded from outside the fetch as
       well: an AbortController for the fetch itself, and a race that rejects on its own clock whether or
       not the signal is honoured. Whichever one ends it, the next line says which. */
    const ctl = new AbortController();
    const abortTimer = setTimeout(() => { try { ctl.abort(); } catch (e) {} }, 300000);
    let r;
    try {
      r = await Promise.race([
        net.fetch(upd.url, { signal: ctl.signal }),
        new Promise((_resolve, reject) => setTimeout(() => reject(new Error('the download did not answer within 300s (the fetch was aborted; this line means the abort did not end it)')), 310000)),
      ]);
    } finally { clearTimeout(abortTimer); }
    updLog('download: the route answered ' + (r && r.status) + ' after ' + 'the wait');
    if (!r.ok) fail('download', 'download ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    fs.writeFileSync(dest, buf);
    const got = crypto.createHash('sha256').update(buf).digest('hex');
    let want = '';
    if (upd.sha256Url) {
      /* The route names the digest itself - 64 hex characters - not a URL to it. Run 50756013645 fetched
         that string as an address and the update died with "Failed to parse URL from 9a3021a1..." after
         the download had already succeeded, so a build that could update could not. A route that names a
         URL to a checksum file still works: the two shapes are told apart by what they are. */
      const raw = String(upd.sha256Url).trim();
      if (/^[0-9a-f]{64}$/i.test(raw)) {
        want = raw.toLowerCase();
      } else {
        const s = await net.fetch(raw, { signal: AbortSignal.timeout(8000) });
        if (s.ok) want = (await s.text()).trim().split(/\s+/)[0].toLowerCase();
      }
    }
    upd.file = dest; upd.sha256 = got; upd.progress = 100;
    if (!want) fail('nochecksum', 'no published checksum for this artifact: not handing it to the OS');
    updLog('download: computed sha256 ' + got + ', route named ' + (want || 'nothing'));
    if (want !== got) fail('checksum', 'checksum mismatch: route says ' + want.slice(0, 12) + ', file is ' + got.slice(0, 12));
    upd.verified = true;
    if (UPD_DRYRUN) { upd.status = 'ready'; updPush(); return Object.assign({}, upd); }
    /* A downloaded file lands 0644, so an AppImage would verify and then refuse to run. Make it
       executable, put it where the user's launcher already points, and start that path. If the
       rename fails (read-only install dir, permissions) the old AppImage still works, so say so
       loudly and show the user the file rather than leaving a stale binary behind quietly. */
    if (appimg) {
      try { fs.chmodSync(dest, 0o755); fs.renameSync(dest, appimg); }
      catch (e) {
        upd.file = dest;
        try { shell.showItemInFolder(dest); } catch (e2) {}
        fail('replace', 'could not replace ' + appimg + ': ' + ((e && e.message) || e) + '. The update is saved at ' + dest);
      }
      upd.file = appimg;
      writeRelaunchMarker(app.getVersion(), upd.version);
      require('child_process').spawn(appimg, [], { detached: true, stdio: 'ignore' }).unref(); upd.handed = true; upd.relaunchExpected = upd.version || null;
    }
    else if (process.platform === 'win32') {
      updLog('handoff: starting the verified installer ' + dest + ' with /S');
      /* /S, not an empty argument list. Without it the NSIS installer opens its own window and
         waits for a person, so an update nobody clicks never lands: IDENT's proof sat on 2.2.69
         for ten minutes after a verified handoff on run 50755988683 for exactly this reason. */
      /* --updated, because /S alone installs the new build and then leaves nothing running: electron-builder's
         NSIS relaunches the app after a silent update only when it is told this is an update. That is the
         sweep's finding, measured - the version moved and no window came back. */
      /* THE INSTALLER IS NOT ASKED TO BRING THE APP BACK. It was, until 2026-12-23: this spawned LUCID's own
         installer with --updated and quit, trusting electron-builder's NSIS to relaunch. Measured on run
         51348483946 (1.10.139 -> 1.10.140): the download, the sha and the install all landed - version before
         1.10.139, after 1.10.140 - and the app never came back; no start line for the new build, sixty-three
         seconds after the handoff, and the relaunch marker written before quitting had nothing alive to read it.
         Every other product in the fleet hands the install to tools/desktop/shared/apply-update.cjs, which writes
         a detached command that WAITS for this process to exit, runs the installer with /wait /S, records its exit
         code, and then starts the app again itself. This is that call. */
      try {
        const { applyWindowsUpdate } = require('./apply-update.cjs');
        applyWindowsUpdate({ installerPath: dest, appPath: process.execPath, log: (m) => updLog(m) });
        upd.handed = true;
        upd.relaunchExpected = upd.version || null;
        /* The marker stays, and it is no longer the mechanism: it is how the next start knows to say the update
           came back, and the shared command is what makes a next start happen at all. */
        writeRelaunchMarker(app.getVersion(), upd.version);
        updLog('handoff: the shared apply-update command will wait for this process to exit, run the installer with /wait /S, record its exit code, and start ' + (upd.version || 'the new build') + ' again itself');
        setTimeout(() => { try { app.quit(); } catch (e) {} }, 600);
      } catch (e) {
        fail('installer', 'could not hand the install over: ' + ((e && e.message) || e));
      }
    }
    else {
      /* openPath returns an error string when nothing is registered to handle the file. Discarding
         it made a machine with no package handler look like a successful install. It can also never
         come back at all when the desktop has no handler, so the wait is bounded and reported. */
      const e = await Promise.race([shell.openPath(dest), new Promise((r) => setTimeout(() => r('the system did not answer'), 20000))]);
      if (e) { try { shell.showItemInFolder(dest); } catch (e2) {} fail('installer', 'could not start the installer: ' + e + '. The update is saved at ' + dest); }
      upd.handed = true;
    }
    upd.status = 'handed';
  } catch (e) {
    upd.status = 'error'; upd.errorKind = upd.errorKind || 'other'; upd.error = String((e && e.message) || e);
    /* THE CATCH THAT SAID NOTHING. This branch has always set the state the card renders, and never wrote a
       line to update.log - so every failure that did not come through fail() was invisible to the one file
       a proof reads, and the run above could not say what happened after the press. Now it can. */
    updLog('failed: ' + (upd.errorKind || 'other') + ': ' + upd.error);
  }
  updPush(); return Object.assign({}, upd);
}

ipcMain.handle('lucid:update:state', () => Object.assign({}, upd));
ipcMain.handle('lucid:update:check', () => updCheck(true));
ipcMain.handle('lucid:update:download', () => updDownload());
/* A package that cannot install itself still has to be able to say where the new one is. This opens
   the route's own download in the system browser and does nothing else: no file is fetched here, no
   installer is started, and nothing claims the update happened. */
ipcMain.handle('lucid:update:open', () => {
  try { if (upd.url) shell.openExternal(upd.url); } catch (e) { updLog('open: could not open ' + upd.url + ': ' + ((e && e.message) || e)); }
  return Object.assign({}, upd);
});

ipcMain.handle('lucid:agent:state', () => (agentClient ? agentClient.state() : { connected: false, started: false, reason: 'not_created' }));
ipcMain.handle('lucid:agent:start', async () => {
  if (process.platform !== 'win32') return { ok: false, reason: 'unsupported_platform', platform: process.platform };
  if (!agentClient) agentClient = createAgentClient();
  return agentClient.start();
});
/* One command, one answer. The renderer asks for an op and gets whatever the agent replies, including
   a refusal - this handler does not invent a success and does not retry a dead pipe. */
ipcMain.handle('lucid:agent:request', async (_e, { op, payload, timeoutMs } = {}) => {
  /* THE MIDDLE HOP, SAID OUT LOUD. The page can see it sent and the agent can see what arrives; nothing recorded the shell in
     between, so a command that vanished had no witness. These two events go to the window, where the page keeps every agent
     event in its trace, so the probe reads them in the same count it already prints. */
  const hop = (what, extra) => {
    try {
      for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('lucid:agent:event', Object.assign({ event: 'deny_hop', hop: what, op: op, planId: (payload && payload.planId) || null }, extra || {}));
    } catch (e) {}
  };
  if (op === 'deny') hop('main-in');
  if (!agentClient) { if (op === 'deny') hop('main-out', { ok: false, reason: 'agent_not_running' }); return { ok: false, reason: 'agent_not_running' }; }
  if (typeof op !== 'string' || !op) return { ok: false, reason: 'no_op' };
  const answer = await agentClient.request(op, payload, timeoutMs);
  if (op === 'deny') hop('main-out', { ok: !!(answer && answer.ok), reason: (answer && (answer.reason || answer.code)) || null });
  return answer;
});

app.whenReady().then(() => {
  // The startup line, so a proof can tell "it never started" from "it started and never offered". The
  // 1.10.20 run could not: the app left no update.log at all, and nothing here said whether it ran.
  updLog('start LUCID ' + app.getVersion() + ' build ' + (process.env.BUILD_ID || 'unlabelled') + ' on ' + process.platform + '-' + process.arch);
  /* Answers the question the sweep asked, on the first start after a handoff. */
  reportRelaunch();
  const ours = (wc) => { try { return wc.getURL().startsWith('file://'); } catch (e) { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(ours(wc) && ['media', 'clipboard-sanitized-write'].includes(perm) && (perm !== 'media' || !details || !details.mediaTypes || details.mediaTypes.every((t) => t === 'audio'))));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ours(wc) && ['media', 'clipboard-sanitized-write'].includes(perm));
  buildMenu(); createWindow(); buildTray();
  /* The agent starts with the shell, not on the first command: a pipe that is only opened when the
     person asks for something makes the first request the slow and fragile one. A failure here is
     reported through lucid:agent:state rather than swallowed - 'not running' is an answer. */
  if (process.platform === 'win32') {
    /* Every event the agent emits goes to the window as it arrives, not only the one that answers the
       op: a plan, then a step, then a result is the product's whole visible loop, and a shell that
       forwarded only the last one would show a card that appears finished with no steps in it. */
    agentClient = createAgentClient({
      onEvent: (evt) => {
        try { for (const w of BrowserWindow.getAllWindows()) { if (!w.isDestroyed()) w.webContents.send('lucid:agent:event', evt); } } catch (e) {}
      }
    });
    agentClient.start().then((r) => { if (!r.ok) console.error('[lucid] agent did not start: ' + (r.reason || '') + ' ' + (r.detail || '')); })
      .catch((e) => console.error('[lucid] agent start threw: ' + e.message));
  }
  /* one check shortly after start, and nothing after that. A failure is silent here and visible in
     the card's state, never a modal on launch.
     The six-hour interval that used to sit here was removed on 2026-12-20: nothing runs in the
     background on his machine, and a timer that asks the download router every six hours is a
     request nobody asked for on a clock nobody set. The check that matters still happens when the
     app opens and whenever the person asks for it (ipcMain.handle('lucid:update:check') below). */
  setTimeout(() => { updCheck(false).catch(() => {}); }, 2500);
  app.on('activate', () => { if (!win || win.isDestroyed()) createWindow(); else win.show(); });
});
/* A QUIT A PERSON ASKED FOR IS NOT A PLACE TO BE THOROUGH.
   Measured on 2026-12-22 in the second-launch rig: the harness sent SIGTERM, the app's renderer exited cleanly
   - update.log has "the renderer went away: clean-exit, exitCode 0" - and the main process stayed alive for
   the full ten seconds until the harness escalated to SIGKILL. So the first fix here handled SIGTERM in this
   process and gave every quit a two-second deadline before app.exit(0).
   THAT FIX DID NOT HOLD, and the rig said so in its own words: run 50971627025, on 1.10.118, still logged
   "the app did not exit on SIGTERM after 10s; escalating" twice, and update.log carried "quit: before-quit"
   with no "quit: SIGTERM" line at all. Two facts follow, and both matter:
     - this process never receives the signal as a Node signal. Electron's browser process installs its own
       handler, the app starts quitting, and before-quit fires - which is why the log shows before-quit.
     - a timer set inside before-quit never fires either: the main loop is already stalled waiting for windows
       whose renderers are gone, so a two-second deadline is a promise nothing here can keep.
   So the deadline is gone and the exit is immediate. Quitting is not a place to be thorough: the agent child
   is stopped synchronously and the process exits at once, because a quit somebody asked for has already cost
   them more than any flush is worth. What this gives up, said plainly: nothing in flight is finished - the
   window's pending writes are dropped. LUCID keeps its state in localStorage and IndexedDB on every change
   rather than at exit, so there is no flush at quit to lose. */
function quitNow(why) {
  if (quitting) return;
  quitting = true;
  try { updLog('quit: ' + why + ' - exiting now'); } catch (e) {}
  try { if (agentClient) agentClient.stop(); } catch (e) {}
  /* THIS EXITS WITHOUT FINISHING ANYTHING IN FLIGHT, AND IT IS ONLY SAFE BECAUSE OF ONE PROPERTY OF THIS APP:
     LUCID writes its state on every change - localStorage and IndexedDB, on the write, not on the way out -
     so there is no flush at quit to lose. Whoever changes the save path to defer work to exit has to change
     this line with it, because nothing here will wait for them: the exit is immediate by design, and the
     reason is that a quit somebody asked for has already cost them more than any flush is worth. */
  /* process.exit, NOT app.exit, and the difference is the whole point of this line. app.exit(0) posts the
     exit to Electron's message loop, and that loop is the thing already stalled waiting for windows whose
     renderers are gone - measured twice on 2026-12-22: 1.10.118 and then 1.10.119 both logged "quit:
     before-quit - exiting now" and both processes were still alive ten seconds later, when the rig escalated
     to SIGKILL. app.exit was called in both, from a before-quit that had already begun, and it did nothing.
     process.exit ends this process synchronously, in the frame that calls it, with no loop to wait for. */
  try { process.exit(0); } catch (e) { try { app.exit(0); } catch (e2) {} }
}
app.on('before-quit', () => quitNow('before-quit'));
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
  try { process.on(sig, () => quitNow(sig)); } catch (e) {}
}
/* PLATFORM MATTERS HERE, AND THE ANSWER IS NOT THE SAME ON ALL THREE. On Windows and Linux, closing the last
   window is quitting, so that path takes the immediate exit. On macOS closing the last window leaves the app
   running in the dock and quitting is a separate act - Command-Q, the menu, or a signal - and those all reach
   quitNow through before-quit. Taking the immediate path on window-all-closed on the Mac would make LUCID quit
   when its window closes, which is not how a Mac app behaves and which somebody would notice as wrong without
   being able to say why. */
app.on('window-all-closed', () => { if (process.platform !== 'darwin') quitNow('window-all-closed'); });
