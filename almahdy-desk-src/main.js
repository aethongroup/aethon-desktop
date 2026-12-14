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
  const _crashLog = process.env.ALMAHDY_CRASH_LOG || _path0.join(_os0.tmpdir(), 'almahdy-main-crash.log');
  process.on('uncaughtException', (e) => {
    const line = JSON.stringify({
      at: new Date().toISOString(), pid: process.pid, platform: process.platform, arch: process.arch,
      argv: process.argv.slice(1), message: String((e && e.message) || e), stack: String((e && e.stack) || '')
    }) + '\n';
    try { _fs0.appendFileSync(_crashLog, line); } catch (_) { /* a crash log that cannot be written must not change the crash */ }
    try { process.stderr.write('[almahdy] main process threw: ' + line); } catch (_) {}
    process.exit(1);
  });
} catch (e) { /* nothing here may stop the app from starting */ }
/* المهدي desktop shell.
   The window loads the live store, the same way the Android wrapper does: nothing
   is bundled, so every launch shows what the site is serving at that moment. */
const { app, BrowserWindow, Menu, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');
/* The one shared update log, the same file every product writes (tools/desktop/shell/updatelog.cjs).
   desk.log stays what it was - the shell's own record for the build gate - but the startup line now
   lands in update.log at the path the resolver already knows, so this product can be measured the way
   the others are: one line saying what it is, from the moment it runs. */
const { createUpdateLog } = require('./updatelog.cjs');
const ulog = createUpdateLog({ app, product: 'ALMAHDY' });

const SITE = 'https://almahdy-store.pages.dev/';
const HOST = 'almahdy-store.pages.dev';
const TITLE = 'المهدي';
const PROBE = process.env.ALMAHDY_DESK_PROBE === '1';

let win = null;
const started = Date.now();

/* Every launch leaves a line saying what it did and how long it took to paint.
   The build gate pairs that with a photograph of the window, so neither the log
   nor the picture has to stand alone. */
function note(line) {
  if (PROBE) {
    try { console.log('desk=' + line); } catch (e) {}
  }
  try {
    const p = path.join(app.getPath('userData'), 'desk.log');
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.appendFileSync(p, new Date().toISOString() + ' ' + line + '\n');
  } catch (e) {}
}

function hostOf(u) {
  try { return new URL(u).host; } catch (e) { return ''; }
}

function openOut(u) {
  if (/^https?:/i.test(u)) shell.openExternal(u);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
}
app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
});

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 380,
    minHeight: 520,
    title: TITLE,
    backgroundColor: '#0f3b8c',
    icon: path.join(__dirname, 'icon.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => {
    win.show();
    note('shown ms=' + (Date.now() - started));
  });
  win.webContents.once('did-finish-load', () => {
    note('loaded url=' + win.webContents.getURL() + ' ms=' + (Date.now() - started));
  });
  win.webContents.on('did-fail-load', (e, code, desc, url, main) => {
    if (main) note('failed code=' + code + ' ' + desc + ' url=' + url);
  });
  /* The store's own name is the window's name: a page title change must not
     rename the window in the task bar. */
  win.on('page-title-updated', (e) => {
    e.preventDefault();
    win.setTitle(TITLE);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    openOut(url);
    return { action: 'deny' };
  });
  /* The window is the store. Anything else is a link and belongs in the
     browser, not in a frame with no address bar to get back from. */
  win.webContents.on('will-navigate', (e, url) => {
    if (hostOf(url) !== HOST) {
      e.preventDefault();
      openOut(url);
    }
  });
  win.on('closed', () => {
    win = null;
  });
  win.loadURL(SITE);
}

app.whenReady().then(() => {
  /* The camera and the microphone are what the app is for: it photographs paper
     and it takes dictation. They are granted to the store's own host and to
     nothing else. */
  const allowed = ['media', 'audioCapture', 'videoCapture', 'notifications', 'clipboard-sanitized-write'];
  const allow = (wc, perm) => {
    if (!allowed.includes(perm)) return false;
    try { return hostOf(wc.getURL()) === HOST; } catch (e) { return false; }
  };
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(allow(wc, perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => allow(wc, perm));
  createWindow();
  note('start site=' + SITE);
  ulog.start(process.platform + '-' + process.arch);
});

app.on('window-all-closed', () => app.quit());
