/* المهدي desktop shell.
   The window loads the live store, the same way the Android wrapper does: nothing
   is bundled, so every launch shows what the site is serving at that moment. */
const { app, BrowserWindow, Menu, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');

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
});

app.on('window-all-closed', () => app.quit());
