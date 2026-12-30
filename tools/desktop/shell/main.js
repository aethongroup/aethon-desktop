'use strict';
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
  const _crashLog = process.env.DATUM_CRASH_LOG || _path0.join(_os0.tmpdir(), '__PRODUCT__-main-crash.log');
  // The start marker, written before anything else in this file can fail - including the crash handler
  // below. Every question about a blank window was ambiguous without it: a capture that shows twelve
  // blank seconds cannot tell "the app painted nothing" from "the app did not exist yet", and those are a
  // broken product and a broken harness. This file says when the process started, in the same clock the
  // capture uses, so a frame can be attributed instead of guessed at.
  try {
    _fs0.writeFileSync(_path0.join(__dirname, 'app-start.json'), JSON.stringify({
      t: Date.now(),
      uptime_ms: Math.round(process.uptime() * 1000),
      pid: process.pid,
      platform: process.platform,
      argv: process.argv.slice(1)
    }) + '\n');
  } catch (_) { /* a marker that cannot be written must not stop the app from starting */ }
  process.on('uncaughtException', (e) => {
    const line = JSON.stringify({
      at: new Date().toISOString(), pid: process.pid, platform: process.platform, arch: process.arch,
      argv: process.argv.slice(1), message: String((e && e.message) || e), stack: String((e && e.stack) || '')
    }) + '\n';
    try { _fs0.appendFileSync(_crashLog, line); } catch (_) { /* a crash log that cannot be written must not change the crash */ }
    try { process.stderr.write('[__PRODUCT__] main process threw: ' + line); } catch (_) {}
    process.exit(1);
  });
} catch (e) { /* nothing here may stop the app from starting */ }
// One desktop shell for every DATUM product.
//
// EON, CORTEX, LUCID, FORGE and PRISM each grew their own Electron project, and each one
// was a version-pinned copy: 158 hardcoded lines per product per release. This is the
// single pattern they migrate onto. Everything product-specific arrives in
// app-config.json, which assemble.mjs writes from the workflow inputs.
const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, shell, protocol, dialog, screen } = require('electron');
const https = require('https');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { aboutText } = require('./about.js');
/* THE PAGE CACHE, for a product whose page moves between cuts. Empty in every product's app-config.json today,
   so nothing below runs and every package behaves exactly as it did. See tools/release/PAGE-CACHE.md. */
const pageCache = require('./page-cache.js');

/* THE LANGUAGE THIS PRODUCT IS, SET BEFORE ANY WINDOW EXISTS. Main's rule, 2026-12-25: no app detects the device's
   language - each opens in its own default and the person changes it in Settings. Without this line Chromium inherits
   the operating system's language, which is the device detection the rule removed; with it, --lang is a fact about the
   product. The value comes from package.json, which assemble.mjs writes from the caller's declaration and refuses to
   write without one, so a package that reaches a machine has already said which language it is. */
const DECLARED_LANG = (() => {
  try { return String(JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).lang || ''); }
  catch (e) { return ''; }
})();
if (DECLARED_LANG) {
  app.commandLine.appendSwitch('lang', DECLARED_LANG);
  console.log('language: ' + DECLARED_LANG + ' (declared by the product, not read from this machine)');
} else {
  console.error('language: the package names no language, so Chromium will use this machine\'s - assemble.mjs refuses ' +
    'that, so a package without one was not built by it');
}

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
// A product that runs its own engine on this machine - FERRY does, because a computer on the hotspot is one
// of the devices it moves files between - names it in app-config.json and ships it as extraResources. The
// shell starts it in the main process and loads the page from the engine's own origin, which is the origin
// the page was written for. Empty, which is every product that does not name one, and this file behaves
// exactly as it did before: no require, no port, no different load path.
const ENGINE = CONFIG.engine && CONFIG.engine.entry ? CONFIG.engine : null;
let ENGINE_PORT = 0;
const RENDERER = path.join(__dirname, 'renderer');
/* The directory the window actually loads: the package's renderer unless a newer page was cached on a previous
   launch. Set once, in the ready handler, before anything reads it. */
let RENDER_DIR = RENDERER;
const PAGE_CACHE = CONFIG.pageCache && CONFIG.pageCache.site ? CONFIG.pageCache : null;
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
    const full = path.normalize(path.join(RENDER_DIR, rel));
    if (full !== RENDER_DIR && !full.startsWith(RENDER_DIR + path.sep)) {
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
  /* THE MIDDLE DOT PUTS THE APP IN FULL SCREEN, THE WAY A GAME DOES.
     His words, 2026-12-25: «عايز برنامج الحياة يكون لما اكبر الشاشة من الزرار اللي فرق من التلاتة يدخلني في ملئ الشاشة زي
     الالعاب بس التلات ازرار يفضلون موجودين في البرامج ودا افضل شئ». So the middle control is not a maximise toggle any
     more: it asks the window manager for true full screen - no title bar, no frame, the app filling the display - and the
     same control brings it back. The three dots stay where they are, because the shell draws them into the page rather than
     relying on the window frame, so there is nothing to lose when the frame goes; a fullscreen with no way out is a trap,
     and this one has the same exit it had before it was entered.
     DOUBLE-CLICKING THE DRAG STRIP ASKS THE SAME COMMAND, so the strip and the dot cannot disagree.
     PLATFORM NOTE: setFullScreen is the window manager's call. On Windows it is true full screen. On Linux it is whatever
     the running WM implements for _NET_WM_STATE_FULLSCREEN - every mainstream one does it, and a WM that does not will
     leave the window maximised instead, which is a smaller change than it sounds: the dots still work. */
  if (c === 'min') win.minimize();
  else if (c === 'max') win.setFullScreen(!win.isFullScreen());
  else if (c === 'close') win.close();
});
/* BRINGING A FILE OR A FOLDER IN FROM THE DEVICE. His words, 26 December 11:32: the file and folder controls in the code
   screen should also open what is already on the device and put it inside the program, a folder with its contents. The
   page cannot read a path in a packaged app, so the shell reads the bytes and hands over the name and the text - never a
   path the page would then fail to open. One dialog offers files and folders together, and several may be chosen.

   WHAT IT REFUSES, AND WHY. A workspace lives in localStorage, so a file is capped (WS_IMPORT_MAX) and anything that is
   not text is skipped rather than turned into mojibake: a 40 MB video in a 5 MB store would silently break the workspace
   for everything else. Skipped files are named in the answer so the page can say what did not come in. */
const WS_IMPORT_MAX = 512 * 1024;
ipcMain.handle('ws:pick', async () => {
  if (!win) return { items: [], skipped: [] };
  let r;
  try {
    r = await dialog.showOpenDialog(win, {
      title: 'Open a file or a folder',
      properties: ['openFile', 'openDirectory', 'multiSelections']
    });
  } catch (e) { return { items: [], skipped: [], error: String(e && e.message ? e.message : e) }; }
  if (!r || r.canceled || !r.filePaths || !r.filePaths.length) return { items: [], skipped: [] };
  const fs = require('fs'), path = require('path');
  const items = [], skipped = [];
  const walk = (abs, rel) => {
    let st; try { st = fs.statSync(abs); } catch (e) { skipped.push(rel); return; }
    if (st.isDirectory()) {
      items.push({ path: rel.replace(/\/*$/, '') + '/', dir: true });
      let names = []; try { names = fs.readdirSync(abs).sort(); } catch (e) { return; }
      names.forEach((n) => { if (n === '.git' || n === 'node_modules') return; walk(path.join(abs, n), rel.replace(/\/*$/, '') + '/' + n); });
      return;
    }
    if (st.size > WS_IMPORT_MAX) { skipped.push(rel + ' (' + Math.round(st.size / 1024) + ' KB)'); return; }
    let buf; try { buf = fs.readFileSync(abs); } catch (e) { skipped.push(rel); return; }
    if (buf.includes(0)) { skipped.push(rel + ' (not text)'); return; }
    items.push({ path: rel, text: buf.toString('utf8') });
  };
  r.filePaths.forEach((abs) => walk(abs, path.basename(abs)));
  return { items, skipped };
});
ipcMain.handle('app:info', () => ({
  product: PRODUCT,
  version: app.getVersion(),
  platform: process.platform,
  dataDir: app.getPath('userData'),
  /* The product's own accent, declared by the wrapper in app-config.json. The bar derives its three dot
     tones from it; empty means the product declared none and the bar says so rather than inventing one. */
  accent: CONFIG.accent || ''
}));
ipcMain.handle('app:open', (ev, u) => {
  if (typeof u === 'string' && /^https:\/\//.test(u) && u.length <= 2048) shell.openExternal(u);
});

// The opening screen.
//
// Every product that uses this shell opened on the window background with no mark at all - main.js
// read product, site, background and serveScheme and nothing else - while the Android half has had one
// for weeks. This is that half, in the shell, so every product that uses the shell gets it rather than
// each product growing its own again.
//
// It is the product's own icon.png - the same per-product icon the package already carries and the
// installer already gates - on the product's own background, at 29.6% of the short side, which is the
// proportion the Android launch drawable uses. Nothing new is invented and nothing is downloaded.
//
// Two rules make it safe to have at all. It never blocks: the main window is created hidden and the
// splash goes the moment that window has painted, so a fast page shows no splash worth noticing. And
// it never holds the product back: if the page has not painted by SPLASH_CAP_MS the splash is taken
// away and the window is shown anyway, because an opening screen that delays a product is worse than
// no opening screen.
const SPLASH_CAP_MS = 2500;
// The opening screen shows for at least this long, and never delays a product by more than this.
//
// The first version dropped it the moment the page had painted, which on a local page is under one
// frame - so on the path every real product takes, the thing the owner asked for was never seen. A
// splash that only appears on a slow machine is not a feature. 400ms is below the point where a person
// feels they are waiting, and long enough that the mark is seen; a slower page keeps it as long as it
// needs, up to the cap above.
const SPLASH_MIN_MS = 400;
let splash = null;
let splashShownAt = 0;

function showSplash() {
  // A packaged page, not a data: URL. The data URL did not render at all - run 48760922632 captured a
  // plain white rectangle with no mark - and a file with a relative <img src="icon.png"> cannot fail
  // that way, because it is the same icon the window and the installer already use.
  const iconPath = path.join(__dirname, 'icon.png');
  const splashPath = path.join(__dirname, 'splash.html');
  // Both files are named out loud before they are used. A splash that silently renders nothing is what
  // cost three runs: the window was there, the page was not, and nothing said which of the two files was
  // missing from the package.
  console.log('opening screen: splash=' + splashPath + ' exists=' + fs.existsSync(splashPath)
    + ' icon=' + iconPath + ' exists=' + fs.existsSync(iconPath));
  try { fs.accessSync(iconPath); fs.accessSync(splashPath); } catch (e) {
    console.error('opening screen: a file it needs is not in the package, so none is shown (' + e.message + ')');
    return;
  }
  const W = 360, H = 240;
  splash = new BrowserWindow({
    // Hidden until its own page has painted. Shown immediately, the window is a white surface for the
    // first second - the captured frames were white even though the page reported its background as
    // rgb(5, 7, 15) with the mark loaded (run 48763469633) - and a white flash on a dark product is the
    // exact defect this screen exists to prevent.
    width: W, height: H, frame: false, resizable: false, movable: true, show: false,
    center: true, skipTaskbar: true, backgroundColor: BACKGROUND, title: PRODUCT,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  splash.once('ready-to-show', () => {
    if (splash && !splash.isDestroyed()) { splash.show(); splashShownAt = Date.now(); }
  });
  // What Electron itself thinks this window looks like, written where the capture can fetch it. The X11
  // frame and this file disagreeing is the difference between "the window is white" and "the screen is
  // showing a white surface while the window is dark", and those have different fixes.
  splash.webContents.on('did-finish-load', () => {
    splash.webContents.capturePage().then((img) => {
      try { fs.writeFileSync(path.join(__dirname, 'splash-window.png'), img.toPNG()); } catch (e) {}
    }).catch(() => {});
    splash.webContents.executeJavaScript(
      "JSON.stringify({bg:getComputedStyle(document.body).backgroundColor,mark:(function(){var i=document.getElementById('mark');return i?{w:i.naturalWidth,h:i.naturalHeight}:null})()})"
    ).then((r) => console.log('opening screen painted: ' + r)).catch((e) => console.error('opening screen probe failed: ' + e.message));
  });
  splash.webContents.on('did-fail-load', (e, code, desc, url) => {
    console.error('opening screen failed to load: ' + code + ' ' + desc + ' ' + url);
    /* DO NOT DESTROY IT HERE. The load's own catch retries with the packaged splash, and destroying the window
       in this handler made that retry throw on a null splash instead: measured 2026-12-23 on run 51219936320,
       where the runtime copy answered ERR_FAILED (-2) and the app then logged "Cannot read properties of null
       (reading 'loadFile')" and opened with no opening screen at all - the check read that as "the splash
       painted but never reported its mark", which is the truth about the screen and a lie about the cause.
       The drop belongs to the path that has already tried both files. */
  });
  // The product's background is baked into a copy rather than handed over in the query string. A file
  // URL with a query failed to load in one dispatch out of two - ERR_FAILED (-2) on
  // splash.html?bg=%2305070f in run 48768113577, EON dark, while LUCID loaded and painted from the same
  // file in the same run - and the renderer page, which is a plain file URL with no query, loaded every
  // time. Baking it in leaves the splash loading the same shape as the page that never fails, and it
  // keeps this file one file.
  /* THE OPENING SCREEN IS ONE FILE IN THE PACKAGE, AND NOTHING IS WRITTEN AT LAUNCH.
   *
   * It used to be two: the packaged splash.html, and a copy of it written into userData on every launch so the
   * product's background colour could be handed over in a query string (a file URL with a query failed once, so the
   * colour was baked into the copy instead). Measured on the room's 1.5.322 cut, run 52199626895: that copy was
   * written with writeFileSync, stat-ed successfully, and then refused by the renderer twice - ERR_FAILED (-2) on the
   * path and again as an explicit file:// URL - so the launch fell back to the packaged splash, which is the screen a
   * person gets and the one that never proved its own mark drew. The file existed; the load failed anyway, for a
   * reason this process cannot see. A file that does not need to exist cannot fail to load, so
   * tools/desktop/assemble.mjs bakes the product's background into the packaged splash and this code loads that one
   * file. No pid in a filename, no sweep of old copies, no write on the path a person waits on.
   *
   * A load that fails is still tried the other way round before it is given up: loadFile resolves a path itself and
   * a file:// URL does not, and the two can disagree about the same file. Then the splash is dropped rather than
   * left as a white rectangle, because a white rectangle is worse than no opening screen. */
  const loadSplash = (file) => {
    if (!splash || splash.isDestroyed()) return Promise.resolve();
    return splash.loadFile(file);
  };
  loadSplash(splashPath)
    .catch((e) => {
      console.error('opening screen could not be loaded: ' + (e && e.message) + ' - retrying once as a file URL');
      if (!splash || splash.isDestroyed()) return Promise.resolve();
      return splash.loadURL(require('url').pathToFileURL(splashPath).href).catch((e2) => {
        console.error('opening screen could not be loaded twice: ' + (e2 && e2.message) + ', so none is shown');
        dropSplash();
      });
    });
}

function dropSplash() {
  if (splash) { try { splash.destroy(); } catch (e) { /* already gone */ } splash = null; }
}

function create() {
  // When the main window was created. The window-frame series and the handover line measure from this,
  // and they were written against a name that did not exist: a ReferenceError inside the capture timer
  // killed the main process, so the window never mapped and every product looked like it painted
  // nothing. The start marker and the crash log named it in one run.
  const createdMs = Date.now();
  showSplash();
  /* THE WINDOW IS THE DISPLAY'S SIZE, NOT A NUMBER SOMEBODY TYPED. Measured 2026-12-15 by the Al-Hayat lane:
     the window was 1280x820 whatever the screen, so on a 1366x768 laptop it was taller than the display and
     the bottom bar sat under the taskbar. Every product builds from this shell, so the defect was in all of
     them at once. The height is clamped to the work area (the screen minus the taskbar), the width follows the
     same 1280:820 ratio so the window keeps its shape, and both keep a floor so a very small screen still gets
     a usable window rather than a sliver. The margin leaves the window's own edge visible above the taskbar. */
  const _work = (() => {
    try { return screen.getPrimaryDisplay().workAreaSize; }
    catch (e) { console.error('window size: the display could not be read (' + e.message + '), so the window uses the sizes this file was written with'); return { width: 1280, height: 820 }; }
  })();
  const _RATIO = 1280 / 820, _MARGIN = 24;
  const _winH = Math.max(Math.min(820, _work.height - _MARGIN), Math.min(320, _work.height));
  const _winW = Math.max(Math.min(Math.round(_winH * _RATIO), _work.width - _MARGIN), Math.min(420, _work.width));
  console.log('window size: work area ' + _work.width + 'x' + _work.height + ', window ' + _winW + 'x' + _winH);
  win = new BrowserWindow({
    width: _winW, height: _winH,
    minWidth: Math.min(420, _work.width), minHeight: Math.min(600, _work.height),
    show: false,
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
  if (ENGINE && ENGINE_PORT) {
    // The page's own origin. FERRY's page fetches its engine's API; on file:// those calls have nowhere to go,
    // which is what threw at ferry.js:1312 and 1322 in 0.1.6. Nothing in the page is patched: it is given the
    // origin it was written for.
    win.loadURL('http://127.0.0.1:' + ENGINE_PORT + '/');
  } else if (SCHEME) {
    if (!global.__aethonSchemeInstalled) { global.__aethonSchemeInstalled = true; installScheme(); }
    win.loadURL(SCHEME + '://bundle/index.html');
  } else {
    win.loadFile(path.join(RENDER_DIR, 'index.html'));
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
  // The handover: the splash goes at the moment the window has something to show, not on a timer.
  // 'ready-to-show' is fired by Chromium after the first paint is ready, which is the gap a splash
  // exists to cover; showing the window first and closing the splash after would leave the blank
  // frame visible between the two.
  // Show first, drop second. The other order leaves one frame in which neither window is mapped, and
  // the capture caught it: run 48760159605 read the sequence splash x9, one blank, then page. Showing
  // the already-painted window before destroying the splash means the screen goes from the mark to the
  // page with nothing between them.
  // What the page did, in the page's own words. A window that never paints and a renderer that died look
  // identical from outside - LUCID's twelve seconds of blank with the process still alive is exactly
  // that ambiguity - and these three events tell them apart instead of leaving it to be inferred.
  win.webContents.on('did-fail-load', (e, code, desc, url, isMainFrame) => {
    console.error('page failed to load: ' + code + ' ' + desc + ' ' + url + (isMainFrame ? ' (main frame)' : ''));
  });
  win.webContents.on('render-process-gone', (e, details) => {
    console.error('page renderer gone: ' + JSON.stringify(details));
  });
  win.webContents.on('console-message', (e, level, message, line, source) => {
    console.log('page console [' + level + '] ' + source + ':' + line + ' ' + message);
  });
  win.webContents.on('did-finish-load', () => console.log('page finished loading'));
  // The handover waits out the minimum, then shows the page and drops the splash on the next tick, so
  // the screen goes from the mark to the page with nothing between them.
  const handover = () => {
    const held = splashShownAt ? Date.now() - splashShownAt : SPLASH_MIN_MS;
    const wait = Math.max(0, SPLASH_MIN_MS - held);
    setTimeout(() => {
      if (win.isDestroyed()) return;
      win.show();
      console.log('handover: window shown after ' + (Date.now() - createdMs) + 'ms, visible=' + win.isVisible());
      // Not on the next tick: the window has to reach the screen before the splash goes, and on a
      // software-rendered display that took about seven frames (350ms) in run 48765347132 - the screen
      // went splash, seven empty frames, page. The splash stays until the page has had time to appear
      // underneath it.
      setTimeout(dropSplash, 200);
    }, wait);
  };
  win.once('ready-to-show', () => {
    win.webContents.capturePage().then((img) => {
      try { fs.writeFileSync(path.join(__dirname, 'main-window-first.png'), img.toPNG()); } catch (e) {}
    }).catch(() => {});
    handover();
  });
  // The cap. A page that never paints still gets a window, because a splash that waits forever is a
  // product that never opens.
  const cap = setTimeout(() => { if (!win.isDestroyed() && !win.isVisible()) win.show(); setImmediate(dropSplash); }, SPLASH_CAP_MS);
  // A frame-by-frame picture of the window itself, not of the screen: a blank window with a live
  // renderer and a blank window with a dead one look the same in a screen recording, and this is the
  // instrument that tells them apart (LUCID stays blank for twelve seconds and nobody knows which yet).
  // Switchable, because a capture every 400ms is an instrument that touches the thing it measures.
  // DATUM_WIN_FRAMES=0 turns it off so a run can ask whether the window reaches the screen without the
  // capture in the way - the first run that had this series is also the first run where the window
  // stopped presenting, and one variable at a time is the only way to know which of the two did it.
  const shots = process.env.DATUM_WIN_FRAMES === '0' ? null : setInterval(() => {
    if (win.isDestroyed()) return;
    const n = String(Math.round((Date.now() - createdMs) / 400)).padStart(2, '0');
    win.webContents.capturePage().then((img) => {
      try { fs.writeFileSync(path.join(__dirname, 'win-' + n + '.png'), img.toPNG()); } catch (e) {}
    }).catch(() => {});
  }, 400);
  if (shots) setTimeout(() => clearInterval(shots), 8000);
  win.on('closed', () => { clearTimeout(cap); if (shots) clearInterval(shots); dropSplash(); });
  win.on('maximize', () => win.webContents.send('win:state', true));
  win.on('unmaximize', () => win.webContents.send('win:state', false));
  /* the same state line for full screen, so anything that reads it is told the truth about which one it is in */
  win.on('enter-full-screen', () => win.webContents.send('win:state', true));
  win.on('leave-full-screen', () => win.webContents.send('win:state', false));
}

function menu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: PRODUCT, submenu: [
      /* The product's own About, first, so it reads as the product's card rather than a menu of actions.
         It prints the app's version AND the page stamp the package carries, read at run time by about.js -
         the pair that would have shown a 1.5.17 wrapper wrapping a 1.5.18 page without anyone opening two
         files. Products that draw their own About inside their page (cortex, prism, lucid) keep theirs; the
         shell cannot see inside them, so they are left alone and this item is the shell-built products'. */
      { label: `About ${PRODUCT}`, click: () => dialog.showMessageBox(win, {
        type: 'info',
        title: `About ${PRODUCT}`,
        message: PRODUCT,
        detail: aboutText({ product: PRODUCT, appVersion: app.getVersion(), dir: __dirname, platform: process.platform })
      }) },
      { type: 'separator' },
      /* An explicit ask, so it ignores any dismissal and always answers: either the offer, or the sentence
         that this build is the newest. A person who pressed Later once needs a way back that is not "wait
         seven days", and a proof needs a path it can drive that is the same one a person uses. */
      { label: 'Check for updates…', accelerator: 'CommandOrControl+Shift+U', click: () => checkForUpdate({ quiet: false, force: true }) },
      { type: 'separator' },
      { role: 'quit' }
    ] },
    { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }
  ]));
}

// Updates: noticed, offered, and taken only when the person says so.
//
// The package carries the router's address and its own slug (app-config.json's updateBase and slug,
// which assemble.mjs writes). Once a launch it asks the router for this product's row on this platform
// - /version/<slug>/<platform>, one flat object - and if the version there is newer it says so in a
// dialog that names both versions.
//
// "Update now" is the whole point of this file, and it is a tap: the bytes are downloaded, hashed and
// compared against the sha256 the feed row publishes BEFORE anything runs, then the installer is run
// silently and the app relaunches on the new version. Nothing is replaced on its own - an update the
// person did not take is a change that happened under them - but nothing asks them to find and run an
// installer either, which is the other half of the same rule.
//
// A hash that does not match installs nothing, and every failure is said out loud: an update path that
// fails quietly is how an app stops updating and nobody finds out.
const UPDATE_BASE = String(CONFIG.updateBase || '').trim();
// How long the update check may take before it is reported as a timeout. The feed is one small JSON row;
// 20 seconds is generous for that and short enough that a person is not left guessing.
const CHECK_TIMEOUT_MS = 20000;
// The two failure messages below name the feed they could not read, and this symbol was never defined -
// measured 2026-12-15 on room desktop 1.5.16 (run 49606655235), whose log read "UPDATE_FEED is not defined"
// on the very path that was trying to report a failed update check. One name, defined once.
const UPDATE_FEED = UPDATE_BASE;
// The shared update-check policy, vendored byte-identically from tools/desktop/shared/update-check.cjs: how
// often to ask, the If-None-Match, and what a 429 means. This shell keeps only what to DO with the answer.
const sharedCheck = (() => {
  // The hub keeps it in tools/desktop/shared/; a package that vendors this shell carries the same file beside
  // it, so one name works in both places and a missing file says so instead of throwing a module error later.
  for (const candidate of [path.join(__dirname, '..', 'shared', 'update-check.cjs'), path.join(__dirname, 'update-check.cjs')]) {
    try { return require(candidate); } catch (e) { /* try the next */ }
  }
  throw new Error('update-check.cjs is missing beside this shell');
})();
const SLUG = String(CONFIG.slug || '').trim();

function newerVersion(a, b) { // is a newer than b, both x.y.z
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

/* A STATED DEADLINE, NOT A SILENCE. `deadlineMs` is the total time this call may take, carried through
   redirects, and a call that exceeds it fails with an error that says how long it waited. Before this,
   the only limit was an 8-second socket timeout, so a feed that took longer than 8 seconds was
   indistinguishable from a feed that had nothing to say: measured 2026-12-17, EON 1.12.27's update check
   against the legacy host (which answered in ~15s) produced no offer, no dialog and not one line in
   update.log. An updater that treats slow as absent is how a person stays several versions behind
   without ever being told. */
/* A page, not JSON: the refresh asks the host for its page and its files and needs the bytes. Redirects are
   followed (the host may answer with one), the body is capped, and a timeout is a refusal rather than a hang. */
function httpsBytes(url, opts) {
  const timeoutMs = (opts && opts.timeoutMs) || 8000;
  const MAX = 12 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    const go = (target, hops) => {
      let u;
      try { u = new URL(target); } catch (e) { return reject(new Error('not a URL: ' + target)); }
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return reject(new Error('not http(s): ' + u.protocol));
      const req = require('https').get(u, { timeout: timeoutMs, headers: { 'user-agent': PRODUCT + ' page-cache' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 3) {
          res.resume();
          return go(new URL(res.headers.location, u).toString(), hops + 1);
        }
        const chunks = [];
        let size = 0;
        res.on('data', (c) => {
          size += c.length;
          if (size > MAX) { req.destroy(new Error('the response is past the ' + MAX + ' byte ceiling')); return; }
          chunks.push(c);
        });
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
      });
      req.on('timeout', () => req.destroy(new Error('timed out after ' + timeoutMs + 'ms')));
      req.on('error', reject);
    };
    go(url, 0);
  });
}

function fetchJson(url, redirects, deadlineMs) {
  const hops = redirects || 0;
  const budget = deadlineMs || 0;
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: budget > 0 ? budget : 8000, headers: { 'user-agent': PRODUCT + '/' + app.getVersion() } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 3) {
        res.resume();
        resolve(fetchJson(new URL(res.headers.location, url).toString(), hops + 1, budget));
        return;
      }
      if (res.statusCode !== 200) {
        // Read the body before giving up on it: the router explains itself in JSON ("document_unreadable",
        // "feed_unreadable", "no_asset"), and a status alone leaves the reader guessing which instrument
        // failed. Bounded, because this is a message, not a document.
        let why = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { if (why.length < 4096) why += c; });
        res.on('end', () => {
          let said = '';
          try { const j = JSON.parse(why); said = j && (j.message || j.error) ? String(j.message || j.error) : ''; } catch (_) { said = why.trim().slice(0, 300); }
          const err = new Error('HTTP ' + res.statusCode + ' from ' + url + (said ? ' - ' + said : ''));
          err.body = said;
          reject(err);
        });
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { if (body.length < 1048576) body += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(new Error('the feed did not answer with JSON: ' + e.message)); }
      });
    });
    if (budget > 0) {
      const timer = setTimeout(() => {
        const err = new Error('no answer within ' + Math.round(budget / 1000) + 's from ' + url);
        err.timedOut = true;
        err.seconds = Math.round(budget / 1000);
        req.destroy(err);
      }, budget);
      req.on('close', () => clearTimeout(timer));
    }
    req.on('timeout', () => {
      const err = new Error('timed out asking ' + url);
      if (budget > 0) { err.timedOut = true; err.seconds = Math.round(budget / 1000); }
      req.destroy(err);
    });
    req.on('error', reject);
  });
}

/* Download, verify, run, relaunch. The hash is checked before the file is executed and a mismatch
   deletes it: installing bytes that are not the bytes the feed named is worse than not updating. */
function downloadTo(url, dest) {
  // ONE DOWNLOAD, ONE COPY. The body of this used to be the third copy of "fetch the installer and hash it", and
  // the copies disagreed about whether a failed download was recorded (see download-installer.cjs). The work now
  // lives in that module: it enforces the idle deadline, writes the stop to this app's own log with how long it
  // waited and what it was waiting for, and returns the digest of the bytes it wrote.
  return downloadInstaller({ url, dest, userAgent: PRODUCT + '/' + app.getVersion(), log: ulog })
    .then((r) => r.sha256);
}

async function applyUpdate(entry) {
  const url = String(entry.url || '');
  const want = String(entry.sha256 || '').toLowerCase();
  const name = String(entry.file || '');
  // A release asset has a simple basename. Do not let a path or command syntax reach a file write or launch.
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,198}[A-Za-z0-9]$/.test(name) ||
      /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]) *(?:\.|$)/i.test(name) ||
      (process.platform === 'win32' && !/\.exe$/i.test(name))) {
    throw new Error('the update feed does not name a safe installer filename');
  }
  if (!/^https:\/\//.test(url)) throw new Error('the feed row names no https url to download');
  if (!/^[0-9a-f]{64}$/.test(want)) throw new Error('the feed row carries no sha256, so the bytes could not be checked - nothing was installed');
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), SLUG + '-update-'));
  const dest = path.join(dir, name);
  ulog('downloading ' + url);
  // A FAILED DOWNLOAD HAS TO BE IN THE LOG, not only in a box on a screen. Measured 2026-12-23 on run
  // 51222139291: Al-Hayat Room 1.5.73 started the 1.5.76 download and its own log stopped at that line for the
  // whole ten minutes the proof waited, while the version never moved. The reason existed only in console.log,
  // which a packaged Windows app has nowhere to put, and in a modal dialog. A reader could not tell a stalled
  // transfer from a 60-second socket timeout from a full disk, and a person saw "could not update itself" with
  // the explanation written where only a developer with a console could find it. This line says how long it
  // waited, what it was waiting for, and what came back - and it is written before the throw, so it survives
  // whatever the caller does with the error.
  const downloadStartedAt = Date.now();
  let got;
  try {
    got = await downloadTo(url, dest, 0);
  } catch (e) {
    const waited = Math.round((Date.now() - downloadStartedAt) / 1000);
    ulog('the download stopped after ' + waited + 's without a file: ' + url + ' - ' + ((e && e.message) || String(e)));
    throw e;
  }
  if (got !== want) {
    try { fs.unlinkSync(dest); } catch (e) {}
    throw new Error('the downloaded bytes are not the bytes the feed named (got ' + got + ', expected ' + want + '). Nothing was installed.');
  }
  ulog('sha256 matches ' + want + ' (' + name + ', ' + fs.statSync(dest).size + ' bytes)');
  if (process.platform === 'win32') {
    // An installer cannot replace an executable that is running, and this app is that executable. So
    // the install is handed to a detached command that waits for this process to go, runs the
    // installer silently (/S is what every NSIS build here supports, and both the one-click and the
    // assisted template land in the same per-user directory), and then starts the app again. The app
    // quits as soon as that command exists, so the person sees the window close and reopen on the new
    // version instead of a dialog over a half-replaced install.
    const script = path.join(dir, 'apply-update.cmd');
    const q = (v) => '"' + v + '"';
    /* THE INSTALLER'S ANSWER IS WRITTEN DOWN, because "it did not update" without a reason costs a night
       every time. `start /wait` returns the installer's exit code and the old script threw it away, so an
       install that ran and failed and an install that never ran looked identical from here: a version that
       did not move. The batch now records the code beside the log, and the next start of this app writes
       that line into update.log (see reportLastInstall). */
    const rcFile = path.join(app.getPath('userData'), 'apply-update.log');
    fs.writeFileSync(script, [
      '@echo off',
      'ping -n 5 127.0.0.1 >nul',
      'start "" /wait ' + q(dest) + ' /S',
      'echo installer ' + name + ' exit %ERRORLEVEL% at %DATE% %TIME%>> ' + q(rcFile),
      'start "" ' + q(process.execPath),
      ''
    ].join('\r\n'));
    ulog('verified; handing the install to a detached command and quitting');
    /* THE QUIT LINE. The handoff line says the install was handed over; it does not say this process stopped, and
       a log that ends on the handoff cannot tell "the old build quit so the new one could run" from "the old
       build kept running and the installer waited on it". Measured 2026-12-23 on alhayat-room 1.5.160: the log
       ended at the handoff with no quit line and no start line from the instance that came back, so the row
       could only say what the file on disk was. One line, before the exit, from the process that is going. */
    ulog('quit ' + PRODUCT + ' ' + app.getVersion() + ' for the update');
    const p = spawn('cmd.exe', ['/c', script], { detached: true, stdio: 'ignore', windowsHide: true });
    p.on('error', (e) => ulog('the detached command could not start: ' + e.message));
    p.unref();
    setTimeout(() => app.exit(0), 400);
    return;
  }
  // macOS and Linux packages are not silent-installable the same way, so the verified file is opened
  // for the person instead of being run under them - the hash check still happened.
  const openError = await shell.openPath(dest);
  if (openError) throw new Error(openError);
}

/* The updater's own record. A packaged Windows app has no stdout anyone can read, and "it did not
   update" without a reason is the state this whole path exists to end: every step below writes a line
   here as well as to the console, so a machine that did not update can say which step it stopped at. */
// One implementation, shared with every product shell that does not use this template:
// tools/desktop/shell/updatelog.cjs. Each shell used to grow its own, and four products could not say
// what they did during a real update because theirs wrote nothing.
const { createUpdateLog } = require('./updatelog.cjs');
// Vendored beside this file, byte-identical to tools/desktop/shared/download-installer.cjs (the source of truth).
const { downloadInstaller } = require('./download-installer.cjs');
const updateLog = createUpdateLog({ app, product: PRODUCT });
const UPDATE_LOG = updateLog.file();
function ulog(m) { updateLog.write(m); }

/* What the last update attempt's installer returned, if it left a word behind. The batch that hands the
   install over writes it, and this reads it once on the next start: a failed install that says "exit 2" is a
   finding, and one that says nothing at all is a finding too - it means the installer never started. */
function reportLastInstall() {
  const f = path.join(app.getPath('userData'), 'apply-update.log');
  try {
    if (!fs.existsSync(f)) return;
    const said = fs.readFileSync(f, 'utf8').trim();
    try { fs.unlinkSync(f); } catch (e) {}
    ulog(said ? ('the last update attempt: ' + said.replace(/\r?\n/g, ' | ')) : 'the last update attempt wrote an empty record');
  } catch (e) {
    ulog('the last update attempt left a record this build could not read: ' + e.message);
  }
}

/* A DISMISSAL IS A PROMISE TO ASK AGAIN, NOT A PROMISE TO FORGET THE PRODUCT.
   Measured 2026-12-22 (proof run 51124118101): a person pressed Later on 1.5.75, quit, relaunched, and the
   app read the feed, saw 1.5.75 was newer and said nothing - because this file remembered the version and
   the launch check is a quiet one. Nothing expired it, so that person was on 1.5.73 with no way to be told
   again. Three rules now:
     1. it lapses after DISMISS_DAYS, so the offer comes back;
     2. a strictly newer version ignores it - the person declined 1.5.75, not everything after it;
     3. an explicit check (the menu item, the product's own update button) ignores it always, and says when
        the build is current.
   A record written before this rule has no timestamp. It is treated as lapsed rather than as permanent:
   everyone who pressed Later under the old rule was stranded, and offering again is the way out. */
const DISMISSED_FILE = path.join(app.getPath('userData'), 'update-dismissed.json');
const DISMISS_DAYS = 7;
/* Which rules about Later this build carries, written down once at startup. A proof that plants a dismissal has
   to know whether it is measuring the rule or a build that predates it, and the only honest way to know is to
   have the build say so. No line means older than 2026-12-22: no expiry, and no accelerator on the menu item. */
const DISMISS_RULES_LINE = 'dismissal rules: expires after ' + DISMISS_DAYS + ' days; a different version ignores it; an explicit check forces';
function dismissedRecord() {
  try { return JSON.parse(fs.readFileSync(DISMISSED_FILE, 'utf8')) || {}; } catch (e) { return {}; }
}
function dismissedVersion() {
  const r = dismissedRecord();
  if (!r.version) return '';
  const at = r.at ? Date.parse(r.at) : NaN;
  if (!Number.isFinite(at)) return '';
  const days = (Date.now() - at) / 86400000;
  return days < DISMISS_DAYS ? String(r.version) : '';
}
function rememberDismissed(v) {
  try { fs.writeFileSync(DISMISSED_FILE, JSON.stringify({ version: v, at: new Date().toISOString() })); } catch (e) { /* a read-only profile still gets the notice next launch */ }
}

/* THE FEED IS ASKED IN ONE PLACE. The tray dialog and the product's own page are two ways of saying the
   same answer, and they must never disagree about it - so both read this one fetch, and neither keeps a
   copy of the URL logic. It returns what happened, not what was hoped: 'nofeed' when the package carries
   no feed, 'none' when the feed lists nothing for this platform, 'uptodate' with the number it compared,
   'available' with the row, 'error' with the instrument that failed and the address it asked. */
async function fetchFeedRow(manual) {
  // THE STATIC PER-PRODUCT DOCUMENT, NOT THE WORKER ROUTE. /version/<slug>/<platform> is a Worker route that
  // returned 13 edge 504s in five minutes under load on 2026-12-24 while the static file answered 120 of 120
  // at 40-way with a 0.94s mean (a real client: 6,588 of 6,588). The document carries generated and
  // staleAfter, which the per-platform route does not, and the reader refuses a document past its stamp.
  const checkUrl = UPDATE_BASE + '/version/' + SLUG + '.json';
  // The URL is recorded BEFORE it is asked, so a check that never gets an answer still leaves the
  // address on disk - that is the line that tells a reader which host the package was asking.
  ulog('check ' + checkUrl);
  try {
    // One row, not a document to walk: the router answers product, os, version, tag, repo, file, url,
    // sha256. It carries no notes, so the dialog's detail line falls back to its own default sentence.
    const r = await sharedCheck.check({ app, url: checkUrl, manual: !!manual, userAgent: PRODUCT + '/' + app.getVersion(), timeoutMs: CHECK_TIMEOUT_MS, platform: PLATFORM_KEY });
    // Three answers that are not rows and are not failures: the cadence window said not to ask, the feed
    // said nothing changed (304), or the host refused the check (429 included, which is a quota answer and
    // is never retried). None of them may read as "the feed lists no build".
    if (r.kind === 'skipped') return { ok: true, checkUrl, entry: null, skipped: r.why };
    /* A DOCUMENT THAT SAYS IT IS STALE CANNOT ANSWER, and without this branch it fell through to the parse
       below, which read the whole document as a row, found no version on it, and told the person "the feed
       lists no build for this platform" - a false sentence about a feed that had just said, in its own words,
       that its answer was old. The reader refuses with kind 'stale' and the stamp; this hands that on. */
    if (r.kind === 'stale') {
      ulog('check refused: the document went stale at ' + (r.staleAfter || 'a stamp this build cannot read') + (r.generated ? (' (generated ' + r.generated + ')') : '') + ', so nothing was measured');
      return { ok: true, checkUrl, entry: null, stale: r.staleAfter || true, generated: r.generated || null };
    }
    // The module remembers the row beside the etag, so "unchanged" arrives with the document it means.
    if (r.kind === 'not-modified') return { ok: true, checkUrl, entry: r.row || null, unchanged: true };
    if (r.kind === 'refused') {
      ulog('check refused by the host: HTTP ' + r.status + (r.status === 429 ? ' (a quota answer: not retried, and the next automatic check waits)' : ''));
      return { ok: false, checkUrl, error: { message: 'the host refused the check with HTTP ' + r.status }, body: r.body || '' };
    }
    if (r.kind === 'error') {
      ulog('check failed: ' + r.message + ' asking ' + checkUrl);
      return { ok: false, checkUrl, error: { message: r.message }, body: '' };
    }
    /* THE READER'S ROW FIRST. For the per-product document it is the one row for this platform, picked by the
       reader that also judged the document's stamp; the body itself is the whole document, and reading it here
       as if it were a row is the mistake that tells a person they are current because the shape was not read. */
    let row = (r.row && r.row.version) ? r.row : null;
    if (!row) try { row = JSON.parse(r.body); } catch (e) {
      ulog('check answered with something that is not a version document: ' + String((e && e.message) || e));
      return { ok: false, checkUrl, error: { message: 'the answer was not a version document' }, body: String(r.body || '').slice(0, 200) };
    }
    /* THE ROW'S VERSION IS REMEMBERED, because the next check on this machine will be answered 304 and a
       304 carries no body. Without this the app asked twice in one launch, the second answer had nothing in
       it, and the person was told "The feed lists no build for this platform" while the feed listed one -
       measured on 2026-12-23 on an installed 1.5.77 whose feed named 1.5.78. */
    /* NOT NEWER THAN THIS BUILD IS THE CASE THAT NEEDS A SECOND WITNESS. It covers both a row that lags and a
       row that says nothing for this platform, and it never runs when the router is already offering something
       newer than us - so the witness can correct a stale row and can never overrule a fresher one. */
    try {
      const mine = app.getVersion();
      const rowIsNewer = !!(row && row.version && fallbackRules && fallbackRules.newerVersion(row.version, mine));
      if (!rowIsNewer) {
        const own = await fetchOwnReleaseRow();
        if (fallbackRules && fallbackRules.shouldUseOwnRelease(own, row, mine)) {
          ulog('the feed row says ' + ((row && row.version) || 'nothing') + ' and the product\'s own release says ' + own.version + '; using the release');
          row = { ...(row || {}), ...own };
        }
      }
    } catch (e) {
      ulog('witness check failed: ' + ((e && e.message) || e));
    }
    if (row && row.version) {
      try { sharedCheck.writeState(app, { ...(sharedCheck.readState(app) || {}), lastVersion: String(row.version) }); } catch (e) { /* a read-only profile still gets the row this time */ }
    }
    return { ok: true, checkUrl, entry: (row && row.version ? row : null) || null };
  } catch (e) {
    // The route answers 503 for "the download document could not be read" and for "the release feed could
    // not be read", and those are different instruments failing. The status alone cannot say which, so the
    // body is logged with it - a reader deciding whether the app or the door is broken needs that sentence.
    const body = (e && e.body) || '';
    // A timeout is written down as a timeout, with the number in it. Nothing else could say it: a slow
    // host used to look exactly like a host with nothing newer, which is the one answer an updater must
    // never invent.
    ulog(e && e.timedOut ? ('check timed out after ' + e.seconds + 's asking ' + checkUrl) : ('check failed: ' + e.message + (body ? ' :: ' + body : '')));
    console.log('[update] ' + e.message + (body ? ' :: ' + body : ''));
    return { ok: false, checkUrl, error: e, body };
  }
}

/* ---- THE SECOND WITNESS ----
   The router's row can lag, and a row that lags is indistinguishable from a product with nothing new: measured
   2026-12-28, alhayat-room's document said 1.5.322 for windows and linux while 1.5.326 was published on every
   surface, and its own stamp was fresh. So when the row is not newer than this build, the product's own release
   is asked as a second witness, and it is used only when it is newer than both - see update-fallback.js for the
   rules, kept pure so they can be tested without Electron. A witness that cannot be read, or that carries no
   package or no sha256 for this platform, is not an answer and the router's row stands. */
/* A LITERAL require, so assemble.mjs derives this module into the package. A require built from a variable is
   invisible to that derivation, and a shell that requires a file the package does not carry is the failure that
   shipped six products dying on "Cannot find module './updatelog.cjs'" - here it would be silent instead: the
   guarded load would return null and the witness would simply never run. */
const fallbackRules = (() => {
  try { return require('./update-fallback.js'); } catch (e) { ulog('update fallback rules missing: ' + ((e && e.message) || e)); return null; }
})();
/* THE KEY THIS PACKAGE ASKS UNDER. It is a fact about the package, not about the kernel: a .deb and an AppImage
   are different packages, the router lists them under "linux-deb" and "linux", and asking under "linux" from a
   deb install offered that person an AppImage - measured 2026-12-28. The rule lives in update-fallback.js so it
   can be tested without Electron, and the shell asks it once here. The branch below is what a package without
   the rules module does, which is the behaviour every cut before this one had. */
const PLATFORM_KEY = fallbackRules
  ? fallbackRules.platformKey(process.platform, process.arch, process.env)
  : (process.platform === 'win32' ? 'windows'
    : process.platform === 'darwin' ? (process.arch === 'x64' ? 'mac-intel' : 'mac')
    : 'linux');
const OWN_RELEASE = CONFIG.updateFallback || null;

async function fetchOwnReleaseRow() {
  if (!fallbackRules || !OWN_RELEASE || !OWN_RELEASE.repo || !OWN_RELEASE.tagPrefix) return null;
  const api = 'https://api.github.com/repos/' + OWN_RELEASE.repo + '/releases?per_page=30';
  ulog('witness check ' + api);
  const list = await fetchJson(api, 0, CHECK_TIMEOUT_MS);
  const best = fallbackRules.pickNewestRelease(list, OWN_RELEASE.tagPrefix);
  if (!best) { ulog('witness: no release under ' + OWN_RELEASE.tagPrefix); return null; }
  const { pkg, sidecar } = fallbackRules.pickPackage(best.release.assets, PLATFORM_KEY);
  if (!pkg) { ulog('witness: ' + best.version + ' carries no package for ' + PLATFORM_KEY); return null; }
  if (!sidecar) { ulog('witness: ' + best.version + ' carries no sha256 beside ' + pkg.name + ', so its bytes could not be checked'); return null; }
  const got = await httpsBytes(sidecar.url, { timeoutMs: CHECK_TIMEOUT_MS });
  const ext = (pkg.name.split('.').pop() || '');
  const sha256 = fallbackRules.sha256FromSidecar(String(Buffer.from(got.body).toString('utf8')), ext);
  if (!/^[0-9a-f]{64}$/.test(sha256)) { ulog('witness: the sidecar for ' + pkg.name + ' carries no sha256'); return null; }
  ulog('witness row: ' + best.version + ' ' + pkg.name + ' sha256 ' + sha256);
  return { version: best.version, url: pkg.url, file: pkg.name, sha256 };
}

/* The page's own way in. The product's page cannot fetch the feed itself (it lives on a loopback origin
   and the router does not answer CORS), and on this half the shell is also the thing that installs - so
   the page asks through the bridge and the shell answers with a state the page can print. */
ipcMain.handle('update:ask', async (_event, manual) => {
  const current = app.getVersion();
  if (!UPDATE_BASE || !SLUG) return { state: 'nofeed', current, detail: 'this package was built without an update feed' };
  /* A PERSON ASKING IS NOT THE CLOCK ASKING. The flag was never passed, so every ask through the page - including the
     shortcut and the page's own control - was answered as an automatic one and could be skipped as "checked-recently"
     with nothing measured. Measured 2026-12-28: the page's Ctrl+Shift+U reached this handler and the reply was
     "this build checked for updates checked-recently and will not ask again yet". */
  const r = await fetchFeedRow(!!manual);
  if (r.ok && r.skipped) return { state: 'quiet', current, checkUrl: r.checkUrl, detail: 'this build checked for updates ' + r.skipped + ' and will not ask again yet' };
  if (r.ok && r.unchanged) return { state: 'uptodate', current, checkUrl: r.checkUrl, detail: 'the feed answered 304, so nothing has changed since the last check' };
  /* A STALE DOCUMENT IS OUR SERVICE ANSWERING WITH SOMETHING OLD, not a network that failed and not an empty
     feed. It renders as a failure with that reason, which is the closest a page that knows three states can
     get to the truth; a page with a state of its own for it can use `stale` below. */
  if (r.ok && r.stale) return { state: 'error', current, checkUrl: r.checkUrl, stale: true, detail: 'the update service is answering with old information (the document went stale at ' + (typeof r.stale === 'string' ? r.stale : 'its own stamp') + '), so this check could not answer - try again shortly' };
  if (!r.ok) {
    const e = r.error || {};
    const why = e.timedOut ? ('the check timed out after ' + e.seconds + 's') : (e.message || 'the check failed');
    return { state: 'error', current, checkUrl: r.checkUrl, detail: why + (r.body ? ': ' + r.body : '') };
  }
  if (!r.entry) return { state: 'none', current, checkUrl: r.checkUrl, detail: 'the feed lists no build for ' + PLATFORM_KEY };
  // The row goes back with the answer, not only the version it named: "nothing newer" is a conclusion the
  // page can draw for itself from the row it can see, and that conclusion is the one every generation of the
  // page already knows how to show. The version travels beside it for a page that would rather be told.
  if (!newerVersion(r.entry.version, current)) return { state: 'uptodate', current, checkUrl: r.checkUrl, version: r.entry.version, entry: r.entry };
  return { state: 'available', current, checkUrl: r.checkUrl, entry: r.entry };
});
// Only the top frame may ask the main process to open its own update confirmation.
// IPC arguments are deliberately ignored. The renderer never authorizes or describes an install.
ipcMain.handle('update:apply', async (event) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents ||
      !event.senderFrame || event.senderFrame !== win.webContents.mainFrame) {
    throw new Error('update requests must come from the main window');
  }
  // The page's own update control is a person asking, so it forces: a dismissal must not silence the
  // button the person pressed after declining once.
  return checkForUpdate({ quiet: false, force: true });
});

let updateInProgress = false;
async function checkForUpdate(opts) {
  if (updateInProgress) return { ok: false, state: 'busy' };
  updateInProgress = true;
  try { return await checkForUpdateOnce(opts); }
  finally { updateInProgress = false; }
}

async function checkForUpdateOnce(opts) {
  const quiet = !opts || opts.quiet !== false;
  const force = !!(opts && opts.force);
  const say = (o) => (quiet ? Promise.resolve() : dialog.showMessageBox(win, o));
  if (!UPDATE_BASE || !SLUG) {
    console.log('[update] this package carries no update feed');
    return say({ type: 'info', message: 'This package has no update feed.', detail: 'It was built without one, so it cannot tell you about newer versions.' });
  }
  const feed = await fetchFeedRow(!quiet);
  if (!feed.ok) {
    const e = feed.error || {};
    const body = feed.body || '';
    return say({ type: 'warning', message: 'Could not reach the update feed.', detail: e.message + (body ? '\n' + body : '') + '\n' + UPDATE_FEED });
  }
  let entry = feed.entry;
  const current = app.getVersion();
  /* A 304 AND A SKIP ARE ANSWERS, NOT AN EMPTY FEED. The feed is asked more than once in a launch (the
     window's own status and the dialog), and only the first ask gets a body: the second is answered 304 with
     no body, which used to fall through to the branch below and tell the person the feed lists no build.
     Measured 2026-12-23 on an installed 1.5.77: the feed named 1.5.78 and the app said there was nothing. */
  if (feed.skipped) {
    ulog('the check was skipped (' + feed.skipped + '), so nothing was measured this launch');
    return say({ type: 'info', message: PRODUCT + ' checked for updates ' + feed.skipped + '.', detail: 'It will ask again when the window is up.' });
  }
  if (feed.unchanged) {
    /* A 304 IS THE SAME ANSWER RESTATED, and the module hands back the row it restates. So this path carries an
       entry like any other and falls through to the comparison below - it does not get its own sentence about
       being up to date, which is how the app came to say the feed listed nothing. */
    ulog('the feed answered 304; the row it last gave is ' + (entry && entry.version ? entry.version : 'not on this machine'));
    if (!entry || !entry.version) {
      return say({ type: 'info', message: 'The update feed has not changed since the last check.', detail: 'This machine has no row from the feed yet, so nothing can be compared against ' + current + '. Open ' + UPDATE_FEED + ' to see the builds.' });
    }
  }
  ulog('feed ' + UPDATE_BASE + '/version/' + SLUG + '/' + PLATFORM_KEY + ' lists ' + (entry && entry.version ? entry.version : 'nothing') + '; this build is ' + current);
  if (!entry || !entry.version) {
    console.log('[update] the feed lists nothing for ' + PLATFORM_KEY);
    return say({ type: 'info', message: 'The feed lists no build for this platform.', detail: 'Checked ' + UPDATE_FEED + ' for ' + PLATFORM_KEY + '.' });
  }
  if (!newerVersion(entry.version, current)) {
    console.log('[update] ' + current + ' is the newest (' + PLATFORM_KEY + ' feed: ' + entry.version + ')');
    ulog('current ' + current + '; the feed lists ' + entry.version + ' for ' + PLATFORM_KEY);
    return say({ type: 'info', message: PRODUCT + ' ' + current + ' is the newest version.', detail: 'The feed lists ' + entry.version + ' for ' + PLATFORM_KEY + '.' });
  }
  const dismissed = dismissedVersion();
  if (!force && quiet && dismissed && dismissed === String(entry.version)) {
    ulog('dismissal of ' + dismissed + ' is still open (within ' + DISMISS_DAYS + ' days); not offering ' + entry.version + ' on a quiet check');
    return;
  }
  if (!force && quiet && dismissed && dismissed !== String(entry.version)) {
    ulog('a different version was dismissed (' + dismissed + '), and the feed now lists ' + entry.version + ', so the dismissal does not apply');
  }
  const url = String(entry.url || '');
  /* The button says what it does on this platform. Windows installs the update in place and reopens
     the app; macOS and Linux packages are not silent-installable the same way, so there the verified
     file is opened for the person. A button that says "Update now" and then asks someone to
     double-click an installer is the kind of half-promise this file exists to avoid. */
  const selfInstalls = process.platform === 'win32';
  ulog('offering ' + entry.version + ' (' + (selfInstalls ? 'Update now' : 'Open the download') + ' / Later)');
  const r = await dialog.showMessageBox(win, {
    type: 'info',
    buttons: [selfInstalls ? 'Update now' : 'Open the download', 'Later'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    message: PRODUCT + ' ' + entry.version + ' is ready. You are on ' + current + '.',
    detail: (entry.notes ? entry.notes + '\n\n' : '') + (selfInstalls
      ? 'Nothing changes until you press Update now. It downloads the update, checks it against the hash the feed publishes, installs it and reopens ' + PRODUCT + ' on the new version.'
      : 'Nothing changes until you press Open the download. It downloads the update, checks it against the hash the feed publishes, and opens it for you to finish - this platform cannot install in place.')
  });
  if (r.response === 0) {
    try {
      await applyUpdate(entry);
      return { ok: true, state: 'handed-off' };
    } catch (e) {
      console.log('[update] failed: ' + e.message);
      ulog('the update failed: ' + e.message);
      await dialog.showMessageBox(win, {
        type: 'error', buttons: ['OK'], noLink: true,
        message: PRODUCT + ' could not update itself.',
        detail: e.message + '\n\nYour ' + current + ' install is untouched. The release is at ' + url
      });
      // `reason` as well as `detail`: the in-page cards read data-reason off the answer, so the same sentence a
      // person sees is the one a harness can read. Two names for one fact, because two callers already ask by
      // different names and a second lookup is how a reason gets lost.
      return { ok: false, state: 'failed', detail: e.message, reason: e.message };
    }
  } else if (r.response === 1) rememberDismissed(String(entry.version));
  return { ok: false, state: 'declined' };
}

const lock = app.requestSingleInstanceLock();
if (!lock) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  // Start the product's engine, when it named one, and hand back the port it listens on. Required in this
  // process rather than spawned: it is a node server, this is a node process, and a second process would need
  // a binary the package does not ship. The port is read from the server object the engine exports, not
  // assumed.
  async function startEngine() {
    if (!ENGINE) return 0;
    const dir = path.join(process.resourcesPath, ENGINE.dir || 'engine');
    const entry = path.join(dir, ENGINE.entry);
    if (ENGINE.dataEnv && ENGINE.dataEnv.name) {
      // A packaged app's resources directory is read-only on macOS, so an engine that keeps its data beside
      // itself breaks there and only there. The writable directory is the product's to name, not ours.
      const target = path.join(app.getPath('userData'), ENGINE.dataEnv.subdir || 'data');
      try { fs.mkdirSync(target, { recursive: true }); } catch (e) {}
      if (!process.env[ENGINE.dataEnv.name]) process.env[ENGINE.dataEnv.name] = target;
    }
    /* THE PORT IS THE ORIGIN, AND THE ORIGIN IS WHERE THE PERSON'S SIGN-IN LIVES. An engine that names a port gets
       exactly that number: localStorage is keyed by origin, so a fresh ephemeral port on every launch is a new empty
       store, which on a page that keeps a session reads as "you are signed out again" - the complaint this product
       spent 2026-12-30 fixing on Android. The engine itself refuses rather than moving to another number; the shell
       only has to hand this one over. */
    if (ENGINE.port && !process.env.PORT) {
      process.env.PORT = String(ENGINE.port);
      console.log('engine: the product names port ' + ENGINE.port + ', so the page keeps one origin between launches');
    }
    if (!fs.existsSync(entry)) {
      console.error('engine: ' + entry + ' is not in the package, so no engine was started and the page has no origin');
      return 0;
    }
    let mod = null;
    try { mod = require(entry); } catch (e) { console.error('engine: ' + entry + ' threw on load: ' + e.message); return 0; }
    const srv = mod && (mod.server || mod.default || mod);
    for (let i = 0; i < 150; i++) {
      const a = srv && typeof srv.address === 'function' ? srv.address() : null;
      if (a && a.port) { console.log('engine: listening on ' + a.port); return a.port; }
      await new Promise((r) => setTimeout(r, 100));
    }
    console.error('engine: ' + entry + ' loaded but never reported a listening port');
    return 0;
  }

  app.whenReady().then(async () => {
    /* The startup line. Every product must be able to say what it is, in a file, from the moment it runs -
       a build that cannot say its own version is a build nobody can prove updated, and proving an update
       then comes down to reading exit codes and guessing. One line, one path (the resolver knows the
       directory), three facts: what it is, which build, on what. Required of every cut. */
    ulog('start ' + PRODUCT + ' ' + app.getVersion() + ' build ' + (process.env.BUILD_ID || (CONFIG && CONFIG.build) || 'unlabelled') + ' on ' + process.platform + '-' + process.arch + ' (electron ' + (process.versions.electron || '?') + ')');
    menu();
    ENGINE_PORT = await startEngine();
    if (PAGE_CACHE) {
      /* Disk only, no network: the decision cannot delay an opening. A cache that is newer, hashes to what its
         identity recorded and carries every file it lists is loaded; anything else falls back to the package,
         and a cache that is older or corrupt is removed by the same call. */
      try {
        const pick = pageCache.chooseRenderer({ enabled: true, userData: app.getPath('userData'), bundleDir: RENDERER });
        RENDER_DIR = pick.dir;
        ulog('page: ' + pick.source + ' ' + pick.stamp + ' - ' + pick.reason);
      } catch (e) {
        ulog('page: the package is the page (' + e.message + ')');
      }
    }
    create();
    if (PAGE_CACHE) {
      /* After the window is up, never awaited: one attempt per launch window, only a strictly newer page is
         taken, and the running window is never reloaded. What it caches loads on the next launch. */
      pageCache.refresh({
        enabled: true,
        userData: app.getPath('userData'),
        bundleDir: RENDERER,
        site: PAGE_CACHE.site,
        ttlHours: PAGE_CACHE.ttlHours,
        fetchBytes: httpsBytes,
        log: (m) => ulog('page cache: ' + m)
      }).then((r) => ulog('page cache: ' + r.reason)).catch((e) => ulog('page cache: ' + e.message));
    }
    // Noticed after the window is up, so the first thing on screen is the product and not a dialog.
    reportLastInstall();
    ulog(DISMISS_RULES_LINE);
    setTimeout(() => { checkForUpdate({ quiet: true }).catch((e) => console.log('[update] ' + e.message)); }, 12000);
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
