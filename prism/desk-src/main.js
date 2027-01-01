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
  const _crashLog = process.env.PRISM_CRASH_LOG || _path0.join(_os0.tmpdir(), 'prism-main-crash.log');
  process.on('uncaughtException', (e) => {
    const line = JSON.stringify({
      at: new Date().toISOString(), pid: process.pid, platform: process.platform, arch: process.arch,
      argv: process.argv.slice(1), message: String((e && e.message) || e), stack: String((e && e.stack) || '')
    }) + '\n';
    try { _fs0.appendFileSync(_crashLog, line); } catch (_) { /* a crash log that cannot be written must not change the crash */ }
    try { process.stderr.write('[prism] main process threw: ' + line); } catch (_) {}
    process.exit(1);
  });
} catch (e) { /* nothing here may stop the app from starting */ }
const {app, BrowserWindow, Menu, session, desktopCapturer, systemPreferences, ipcMain, shell} = require('electron');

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
const driveAuth = require('./drive-auth');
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

let mainWin = null;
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
/* Sign-in comes back through this app's own scheme. The account backend refuses a file:// return,
   which is what an Electron page is, so the app registers aethonprism:// and catches the code here.
   The page is told the return URL (window.AethonReturn) and exchanges the code itself. */
const AETHON_SCHEME = 'aethonprism';
const AETHON_RETURN = AETHON_SCHEME + '://auth';
function aethonHandleReturn(url) {
  try {
    if (!url || url.indexOf(AETHON_SCHEME + '://') !== 0) return false;
    const code = new URL(url).searchParams.get('code');
    if (!code) return false;
    const w = mainWin;
    if (!w || w.isDestroyed()) return false;
    w.webContents.executeJavaScript(
      "(function(){try{if(window.AethonAuth&&AethonAuth.finish){AethonAuth.finish(" + JSON.stringify(code) + ");return true;}}catch(e){}return false;})()"
    ).catch(() => {});
    if (w.isMinimized()) w.restore();
    w.focus();
    return true;
  } catch (e) { return false; }
}
function aethonSchemeFromArgv(argv) {
  try { return (argv || []).find((a) => typeof a === 'string' && a.indexOf(AETHON_SCHEME + '://') === 0) || ''; } catch (e) { return ''; }
}

/* Launch probe: PRISM_LAUNCH_PROBE=1 makes the app report the launch as numbers and quit, so the desktop
   surface is measured the same way the phone is. The rule is the same one the brand README states - the
   overlay hides when the app reports its first paint, with a ceiling - and until this existed the desktop
   was the only surface where nobody had a number. It prints epoch ms so a CI log can be read directly. */
const PROBE = process.env.PRISM_LAUNCH_PROBE === '1';
/* Window-control probe: PRISM_WINDOW_PROBE=1 clicks the three dots in the launched app and asks the window
   itself what happened. Reading the markup proves a button exists; it does not prove the button does
   anything, and a dot that looks right and closes nothing is the same as no dot. Each click goes through the
   same ipc path a person's click does. */
const WPROBE = process.env.PRISM_WINDOW_PROBE === '1';
/* Screenshot mode: PRISM_SHOT_FILE=<png> launches the app, optionally in PRISM_SHOT_LANG, waits for the launch
   overlay to leave, writes what the page actually draws to a PNG, prints the geometry of the three dots, and
   quits. Layout faults that only show in another reading direction or at another width need pixels; an
   assertion over the markup cannot see them. */
const SHOT = !!process.env.PRISM_SHOT_FILE;
/* The Drive consent chain self-test: it runs the shipped path against a local stub and writes what each
   step did. Enabled only when a file is named, so a shipped app never takes this branch. */
const DRIVECHAIN = !!process.env.PRISM_TEST_DRIVE_CHAIN;
function probe(tag, extra){
  if (!PROBE) return;
  const line = 'PRISMPROBE ' + tag + ' ' + Date.now() + (extra ? ' ' + extra : '');
  console.log(line);
  /* A packaged Windows build is a GUI subsystem binary: whatever it writes to stdout usually goes nowhere
     unless the parent redirected it, so a probe run on the installed app writes the same lines to a file
     when one is named. Both paths carry identical text. */
  const f = process.env.PRISM_PROBE_FILE;
  if (f) { try { fs.appendFileSync(f, line + '\r\n'); } catch (e) {} }
}

function createWindow(){
  probe('create-window');
  const opts = {
    width: 1280, height: 800,
    minWidth: 480, minHeight: 380,
    backgroundColor: '#07040a',
    title: 'PRISM',
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    show: false,
    webPreferences: {contextIsolation: true, nodeIntegration: false, webSecurity: false}
  };
  const shotSize = /^(\d+)x(\d+)$/.exec(process.env.PRISM_SHOT_SIZE || '');
  if (shotSize) { opts.width = +shotSize[1]; opts.height = +shotSize[2]; opts.minWidth = 200; }
  // v53: frameless window; the app draws the full AETHON title bar (no OS buttons, no mac dots).
  opts.frame = false;
  opts.webPreferences.preload = path.join(__dirname, 'preload.js');
  const win = new BrowserWindow(opts);
  mainWin = win;
  ipcMain.on('win:cmd', (ev, c) => { if (win.isDestroyed()) return; if (c === 'min') win.minimize(); else if (c === 'max') { win.isMaximized() ? win.unmaximize() : win.maximize(); } else if (c === 'close') win.close(); });
  /* Google Drive consent. The page calls window.PrismNative.driveConnect() and waits; the shell opens the
     real browser, listens on loopback, exchanges the code and hands the token back to the page. Google
     refuses an authorize request from an embedded browser, which is why this step lives in the shell. */
  ipcMain.removeAllListeners('drive:connect');
  ipcMain.on('drive:connect', () => {
    if (win.isDestroyed()) return;
    const intoPage = (jsCode) => { try { if (!win.isDestroyed()) win.webContents.executeJavaScript(jsCode).catch(() => {}); } catch (e) {} };
    driveAuth.runConsent({
      openBrowser: (url) => shell.openExternal(url),
      onToken: (t, ms) => intoPage('window.__DRIVE&&__DRIVE._setToken(' + JSON.stringify(t) + ',' + ms + ')'),
      onFail: (why) => intoPage('window.__DRIVE&&__DRIVE._shellFail(' + JSON.stringify(String(why)) + ')'),
      trace: (line) => { try { console.log('PRISMDRIVE ' + line); } catch (e) {} }
    });
  });
  Menu.setApplicationMenu(null);
  if (win.setMenuBarVisibility) win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => { probe('ready-to-show'); aethonMarkFrame(); win.show(); });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  // In-app update card: injected from app/ota.js so the shipped index.html stays byte-identical to the web build.
  win.webContents.once('did-finish-load', () => {
    try { win.webContents.executeJavaScript('window.AethonReturn=' + JSON.stringify(AETHON_RETURN)).catch(() => {}); } catch (e) {}
    /* The page shows its version and a Check for updates line when the shell says who it is; without this
       the desktop About screen was emptier than the phone's for no reason. */
    try {
      win.webContents.executeJavaScript('window.PRISM_NATIVE={version:' + JSON.stringify(app.getVersion()) + ",platform:'desktop'}").catch(() => {});
    } catch (e) {}
    try {
      const otaPath = path.join(__dirname, 'app', 'ota.js');
      if (fs.existsSync(otaPath)) win.webContents.executeJavaScript(fs.readFileSync(otaPath, 'utf8')).catch(() => {});
    } catch (e) {}
  });
  // First launch: use the language chosen in the installer (setup-language.txt), only if the user has no language saved yet.
  win.webContents.once('did-finish-load', () => {
    const wizardLang = readWizardLang();
    if (!wizardLang) return;
    win.webContents.executeJavaScript(
      "(function(){try{if(localStorage.getItem('prism-lang'))return 'kept';var c=" + JSON.stringify(wizardLang) +
      ";if(typeof WL!=='undefined'&&WL.indexOf(c)<0)return 'unsupported';if(typeof setLang==='function'){setLang(c);return 'set';}localStorage.setItem('prism-lang',c);return 'stored';}catch(e){return 'err';}})()"
    ).then(r => { console.log('setup-language:', r); }).catch(() => {});
  });
  if (PROBE) {
    // Poll the page's own clock until the overlay is out of the document, then report and quit. The
    // number that matters is the one the app measures: window.__prismOpen carries the overlay's first
    // painted frame and the moment it left.
    let tries = 0;
    const poll = () => {
      tries++;
      win.webContents.executeJavaScript('JSON.stringify(window.__prismOpen||null)').then((raw) => {
        let op = null;
        try { op = JSON.parse(raw); } catch (e) {}
        if (op && op.t1) {
          probe('overlay-hidden', 'visible_ms=' + Math.round(op.t1 - op.t0) + ' ended_by=' + op.reason + ' frames=' + op.frames);
          if (WPROBE) { setTimeout(() => { winProbe(win); }, 400); return; }
          setTimeout(() => { try { app.quit(); } catch (e) {} }, 300);
          return;
        }
        if (tries > 100) { probe('overlay-hidden', 'NOT MEASURED'); try { app.quit(); } catch (e) {} return; }
        setTimeout(poll, 100);
      }).catch(() => { setTimeout(poll, 100); });
    };
    setTimeout(poll, 200);
  }
  if (SHOT) shotRun(win);
  if (DRIVECHAIN) { win.webContents.once('did-finish-load', () => { setTimeout(() => { try { require('./tools/drive-chain-selftest')(win, app); } catch (e) { try { console.log('drive-chain: ' + e); } catch (e2) {} } }, 1200); }); }
  return win;
}
async function shotRun(win){
  const js = (code) => win.webContents.executeJavaScript(code);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = (line) => {
    console.log('PRISMSHOT ' + line);
    const f = process.env.PRISM_PROBE_FILE;
    if (f) { try { fs.appendFileSync(f, 'PRISMSHOT ' + line + '\r\n'); } catch (e) {} }
  };
  try {
    const lang = process.env.PRISM_SHOT_LANG || '';
    if (lang) {
      const applied = await js("(function(){try{localStorage.setItem('prism-lang'," + JSON.stringify(lang) + ");if(typeof setLang==='function'){setLang(" + JSON.stringify(lang) + ");return 'setLang';}return 'stored';}catch(e){return 'err:'+e.message;}})()");
      log('lang=' + lang + ' applied=' + applied);
    }
    let hidden = false;
    for (let i = 0; i < 60; i++) {
      const raw = await js('JSON.stringify(window.__prismOpen||null)');
      let op = null;
      try { op = JSON.parse(raw); } catch (e) {}
      if (op && op.t1) { log('overlay-hidden visible_ms=' + Math.round(op.t1 - op.t0)); hidden = true; break; }
      await sleep(200);
    }
    if (!hidden) log('overlay-hidden NOT MEASURED');
    await sleep(900);
    const geo = await js("JSON.stringify((function(){" +
      "var g=document.querySelector('#pTb'),r=g?g.getBoundingClientRect():null,cs=g?getComputedStyle(g):null;" +
      "var b=Array.from(document.querySelectorAll('#pTb button')).map(function(x){var q=x.getBoundingClientRect(),c=getComputedStyle(x);return {cls:x.className,x:Math.round(q.left),y:Math.round(q.top),w:Math.round(q.width),h:Math.round(q.height),bg:c.backgroundColor};});" +
      "var tb=document.getElementById('topbar'),t=null;" +
      "if(tb){var tq=tb.getBoundingClientRect(),tc=getComputedStyle(tb);t={x:Math.round(tq.left),w:Math.round(tq.width),padL:tc.paddingLeft,padR:tc.paddingRight};}" +
      "var it=[];if(tb){for(var i=0;i<tb.children.length;i++){var c=tb.children[i];if(!c.getBoundingClientRect)continue;var q2=c.getBoundingClientRect(),cs2=getComputedStyle(c);if(cs2.display==='none'||cs2.visibility==='hidden'||q2.width<1)continue;it.push({id:(c.id||c.className||c.tagName),x:Math.round(q2.left),y:Math.round(q2.top),w:Math.round(q2.width),h:Math.round(q2.height)});}}"
      + "var tst=document.getElementById('toast'),to=null;if(tst){var tq2=tst.getBoundingClientRect(),tc2=getComputedStyle(tst);if(tc2.opacity!=='0'&&tq2.height>0){to={x:Math.round(tq2.left),y:Math.round(tq2.top),w:Math.round(tq2.width),h:Math.round(tq2.height),color:tc2.color,bg:tc2.backgroundColor,text:(tst.textContent||'').slice(0,60)};}}"
      + "return {dir:document.documentElement.dir||'',lang:document.documentElement.lang||'',vw:innerWidth,vh:innerHeight,bar:r?{x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)}:null,barDir:cs?cs.direction:null,dots:b,topbar:t,items:it,toast:to};" +
      "})())");
    log('geometry ' + geo);
    /* The subject check. A picture of something else is worse than no picture, because the picture gets
       quoted as evidence: EON's gate photographed the phone's launcher for twelve seconds and every
       layout reading that followed was measuring the home screen. Assert what is in front first, and
       refuse to write a file when it is not the app. */
    const subject = JSON.parse(await js("JSON.stringify({title:document.title,url:location.href,topbar:!!document.getElementById('topbar'),app:!!document.getElementById('app'),children:document.body?document.body.children.length:0})"));
    log('subject ' + JSON.stringify(subject));
    if (!subject.topbar || !subject.app) {
      log('FAIL not-the-app: the window is not showing PRISM (title="' + subject.title + '" url=' + subject.url + ')');
      if (process.env.PRISM_SHOT_FILE) { try { fs.unlinkSync(process.env.PRISM_SHOT_FILE); } catch (e) {} }
      throw new Error('the window is not showing the app; refusing to write a screenshot of the wrong subject');
    }
    const img = await win.webContents.capturePage();
    fs.writeFileSync(process.env.PRISM_SHOT_FILE, img.toPNG());
    log('wrote ' + process.env.PRISM_SHOT_FILE + ' bytes=' + fs.statSync(process.env.PRISM_SHOT_FILE).size);
  } catch (e) {
    log('error ' + (e && e.message));
  }
  setTimeout(() => { try { app.quit(); } catch (e) {} }, 200);
}
async function winProbe(win) {
  const js = (code) => win.webContents.executeJavaScript(code);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const done = () => { try { app.quit(); } catch (e) {} };
  try {
    // 1. Shape, as the page draws it: how many, in what order, what colour, and whether anything is
    //    written inside them. A glyph would be textContent on the button or a child element with text.
    const raw = await js(`JSON.stringify(Array.from(document.querySelectorAll('#pTb button')).map(function(b){
      var r=b.getBoundingClientRect(), cs=getComputedStyle(b);
      return {cls:String(b.className).replace('pbd ',''), bg:cs.backgroundColor, x:Math.round(r.x), y:Math.round(r.y),
              w:Math.round(r.width), h:Math.round(r.height), text:(b.textContent||'').trim(),
              kids:b.children.length, label:b.getAttribute('aria-label')};}))`);
    const dots = JSON.parse(raw);
    /* THE ORDER IS THE ONE A PERSON SEES, NOT THE ONE THE DOM REMEMBERS. preload.js appends the dots
       close, minimise, maximise and arranges them for non-macOS with CSS `order`, so reading insertion
       order reported pbc,pbm,pbx for a bar that draws pbm,pbx,pbc and failed a correct title bar on
       2027-01-01 (run 53112254143). Sorted by x, the line measures what is on the screen. */
    const order = dots.slice().sort((a, b) => a.x - b.x).map((d) => d.cls).join(',');
    const bgs = dots.map((d) => d.bg).join(' ');
    const glyphs = dots.some((d) => d.text.length > 0 || d.kids > 0) ? 'PRESENT' : 'none';
    const leftMost = dots.length ? Math.min.apply(null, dots.map((d) => d.x)) : -1;
    const sizes = dots.map((d) => d.w + 'x' + d.h).join(' ');
    probe('win-dots', 'n=' + dots.length + ' order=' + order + ' glyphs=' + glyphs + ' leftmost_x=' + leftMost +
      ' size=' + sizes + ' bg=[' + bgs + ']');

    // 2. Minimise, then come back.
    await js(`document.querySelector('#pTb .pbm').click()`);
    await sleep(1200);
    probe('win-minimise', 'isMinimized=' + win.isMinimized() + ' visible=' + win.isVisible());
    win.restore(); await sleep(1000);

    // 3. Maximise, then back to the previous size.
    const before = win.getBounds();
    await js(`document.querySelector('#pTb .pbx').click()`);
    await sleep(1200);
    const maxed = win.isMaximized(), afterMax = win.getBounds();
    probe('win-maximise', 'isMaximized=' + maxed + ' w=' + before.width + '->' + afterMax.width + ' h=' + before.height + '->' + afterMax.height);
    await js(`document.querySelector('#pTb .pbx').click()`);
    await sleep(1200);
    probe('win-unmaximise', 'isMaximized=' + win.isMaximized());

    // 4. Close. The window must be gone, not hidden. The line is printed from the 'closed' event itself:
    //    waiting for it afterwards never happened, because the app quits as soon as the last window goes.
    let closed = false;
    win.once('closed', () => { closed = true; probe('win-close', 'closed=true'); });
    try { await js(`document.querySelector('#pTb .pbc').click()`); } catch (e) {}
    await sleep(1500);
    if (!closed) probe('win-close', 'closed=false destroyed=' + win.isDestroyed());
  } catch (e) {
    probe('win-probe', 'ERROR ' + String((e && e.message) || e).slice(0, 120));
  }
  done();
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
// ---- in-app updates (AETHON): check the shared version endpoint, download, apply ----
const https = require('https');
const http = require('http');
const { spawn } = require('child_process');
const UPDATE_BASE = 'https://datum-dl.pages.dev';
// The shared update-check policy, vendored byte-identically from tools/desktop/shared/update-check.cjs.
const sharedCheck = require('./update-check.cjs');
const UPDATE_PRODUCT = 'prism';

/* The updater's own record, the same file the shared shell writes. A packaged Windows app has no stdout
   anyone can read, and "it did not update" with no reason is the state this path exists to end. Every
   step below writes a line here as well as to the console. Added 2026-12-12: the self-update proof
   could not measure PRISM at all - the installed archive mentioned update.log zero times - so a real
   update on someone's machine left no trace to read. */
const { createUpdateLog } = require('./updatelog.cjs');
const prismLog = createUpdateLog({ app, product: 'PRISM' });
const UPDATE_LOG = prismLog.file();
function ulog(m) { prismLog.write(m); }

function updateOs() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'linux') return process.env.APPIMAGE ? 'linux' : 'linux-deb';
  return process.arch === 'arm64' ? 'mac' : 'mac-intel';
}

function cmpVer(a, b) {
  const x = String(a || '0').split(/[.\-+]/), y = String(b || '0').split(/[.\-+]/);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const xi = parseInt((x[i] || '0').replace(/\D/g, ''), 10) || 0;
    const yi = parseInt((y[i] || '0').replace(/\D/g, ''), 10) || 0;
    if (xi !== yi) return xi < yi ? -1 : 1;
  }
  return 0;
}

function getText(url, depth) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { headers: { 'user-agent': 'aethon-updater' } }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && (depth || 0) < 5) {
        res.resume();
        return resolve(getText(new URL(res.headers.location, url).toString(), (depth || 0) + 1));
      }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error('http ' + res.statusCode)); }
      let d = '';
      res.setEncoding('utf8');
      res.on('data', c => { d += c; });
      res.on('end', () => resolve(d));
    });
    req.on('error', reject);
    req.setTimeout(20000, () => { req.destroy(new Error('timeout')); });
  });
}

async function updateCheckOnce(manual) {
  try {
    const url = UPDATE_BASE + '/version/' + UPDATE_PRODUCT + '/' + updateOs();
    /* THE POLICY IS THE SHARED ONE: whether to ask, the If-None-Match, and what a 429 means. This
       function is only what to do with the answer. */
    const r = await sharedCheck.check({ app, url, manual: !!manual, userAgent: 'aethon-updater' });
    if (r.kind === 'skipped') return {available: false, skipped: true, why: r.why};
    /* A 304 IS THE SAME ANSWER RESTATED. The shared policy remembers the row beside the etag and hands it back
       here, so this is the document this app last read - not an empty feed. Measured 2026-12-23 on Al-Hayat Room
       1.5.77: the app told a person the feed listed no build while the feed named a newer one, because the second
       ask of a launch is answered 304 and nothing was remembered to answer it with. */
    if (r.kind === 'not-modified') {
      const row = r.row || sharedCheck.rememberedRow(app);
      if (!row || !row.version) {
    ulog('the feed answered 304 and this machine has no row from it yet, so nothing can be compared');
        return { available: false, current: app.getVersion(), unchanged: true };
      }
    ulog('the feed answered 304; the row it last gave is ' + row.version);
      if (cmpVer(row.version, app.getVersion()) > 0) {
    ulog('offering ' + row.version + ' from the remembered row (304); this build is ' + app.getVersion());
        return { available: true, version: row.version, url: row.url, sha256: row.sha256, file: row.file, unchanged: true };
      }
      return { available: false, current: app.getVersion(), latest: row.version, unchanged: true };
    }
    if (r.kind === 'refused') {
      if (r.status === 404) return {available: false, current: app.getVersion(), noRelease: true};
      ulog('update check: the host refused it with HTTP ' + r.status + (r.status === 429 ? ' (a quota answer: not retried, and the next automatic check waits)' : ' (not offline)'));
      return {available: false, refused: true, status: r.status, error: 'http ' + r.status};
    }
    if (r.kind === 'error') throw new Error(r.message || 'the check did not answer');
    const j = JSON.parse(r.body);
    ulog('feed ' + UPDATE_BASE + '/version/' + UPDATE_PRODUCT + '/' + updateOs() + ' lists ' + (j && j.version ? j.version : 'nothing') + '; this build is ' + app.getVersion());
    if (!j || !j.version) return { available: false, current: app.getVersion(), noRelease: true };
    if (cmpVer(j.version, app.getVersion()) > 0) {
      // The card is the offer. Written here rather than in the renderer because the renderer cannot
      // write to this file, and an offer the shell made but never recorded is the state this log exists
      // to end.
      ulog('offering ' + j.version + ' (Update now / Later, in the app); this build is ' + app.getVersion());
      return { available: true, version: j.version, url: j.url, sha256: j.sha256, file: j.file };
    }
    return { available: false, current: app.getVersion(), latest: j.version };
  } catch (e) {
    const msg = String(e && e.message);
    // A 404 means this OS has no published build on the newest release, not that the network failed.
    // THREE ANSWERS, NOT TWO. A host that refuses this check - 4xx/5xx, including a Cloudflare 1027 for an
    // account at its daily ceiling - is not a machine with no network. Saying "offline" for both hid two days
    // of failed update checks across the fleet: the app looked current, offered nothing, and wrote one line
    // nobody read. A refusal is retried with backoff below and, if it persists, is reported as a refusal
    // carrying its status - never as offline.
    const st = /http (\d{3})/.exec(msg);
    if (st && st[1] === '404') return { available: false, current: app.getVersion(), noRelease: true };
    if (st) {
      ulog('update check: the host refused it with HTTP ' + st[1] + ' - retrying with backoff, and this is not offline');
      return { available: false, refused: true, status: Number(st[1]), error: msg };
    }
    if (/ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|timeout/i.test(msg)) {
      ulog('update check: no network (' + msg + ')');
      return { available: false, offline: true, error: msg };
    }
    ulog('update check: the answer was not a version document (' + msg + ')');
    return { available: false, badAnswer: true, error: msg };
  }
}

/* ONE ATTEMPT. A refusal used to be retried three times here, so during a quota outage every device
   spent three requests to be told no again. The shared policy retries a network error or a 5xx and never
   a 429, and remembers a refusal so the next automatic check waits. */
async function updateCheck(opts) {
  return updateCheckOnce(!!(opts && opts.manual));
}


function downloadFile(url, dest, onPct, depth) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { headers: { 'user-agent': 'aethon-updater' } }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && (depth || 0) < 5) {
        res.resume();
        return resolve(downloadFile(new URL(res.headers.location, url).toString(), dest, onPct, (depth || 0) + 1));
      }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error('http ' + res.statusCode)); }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      const out = fs.createWriteStream(dest);
      let done = 0, lastPct = -1;
      res.on('data', c => {
        done += c.length;
        if (total > 0) { const pct = Math.min(99, Math.floor(done * 100 / total)); if (pct !== lastPct) { lastPct = pct; onPct && onPct(pct); } }
      });
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(dest)));
      out.on('error', reject);
    });
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error('timeout')));
  });
}

function sha256File(file) {
  const crypto = require('crypto');
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(file));
  return h.digest('hex');
}

ipcMain.handle('update:check', () => updateCheck());

// spawn() reports a failure to start by emitting 'error' on the child object, not by throwing, so
// an unlistened failure is an uncaught exception in the main process - the user sees a crash
// instead of an error card, after the update has already been recorded as handed over. This
// returns a verdict: ok only once the child has actually spawned, and the message when it has not.
function launchDetached(bin) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => { if (!settled) { settled = true; resolve(r); } };
    let child;
    try { child = spawn(bin, [], { detached: true, stdio: 'ignore' }); }
    catch (e) { return done({ ok: false, error: String(e && e.message) }); }
    child.on('error', (e) => done({ ok: false, error: String(e && e.message) }));
    child.once('spawn', () => { try { child.unref(); } catch (e) {} done({ ok: true }); });
    setTimeout(() => done({ ok: false, error: 'no start confirmation' }), 2000);
  });
}

ipcMain.handle('update:apply', async () => {
  const info = await updateCheck({ manual: true });
  if (!info.available) return { ok: false, reason: 'none' };
  const name = (info.file || 'aethon-update').replace(/[^\w.\-]/g, '_');
  const dest = path.join(app.getPath('temp'), name);
  const send = pct => { try { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('update:progress', { pct }); } catch (e) {} };
  try {
    send(0);
    ulog('downloading ' + info.url);
    await downloadFile(info.url, dest, send);
    send(100);
    if (info.sha256) {
      let want = '';
      // The version route publishes the hash itself; a checksum published elsewhere would be a URL.
      // Reading a bare hash as a URL is how every update in this fleet failed the first time the button
      // was pressed: the fetch failed, the expected hash came back empty, and the check either refused
      // the update or - worse - skipped it and installed unverified bytes.
      const raw = String(info.sha256 || '').trim();
      try {
        if (/^https?:\/\//i.test(raw)) want = (await getText(raw)).trim().split(/\s+/)[0].toLowerCase();
        else want = raw.split(/\s+/)[0].toLowerCase();
      } catch (e) { want = ''; }
      if (!/^[0-9a-f]{64}$/.test(want)) { try { fs.unlinkSync(dest); } catch (e) {} return {ok: false, reason: 'the release publishes no usable checksum'}; }
      const got = sha256File(dest);
      if (want && want !== got) {
        ulog('the downloaded bytes are not the bytes the feed named (got ' + got + ', expected ' + want + '). Nothing was installed.');
        try { fs.unlinkSync(dest); } catch (e) {}
        return { ok: false, reason: 'checksum' };
      }
      if (want) ulog('sha256 matches ' + want + ' (' + name + ', ' + fs.statSync(dest).size + ' bytes)');
      else ulog('the feed named a sha256 url but it could not be read, so the bytes were not checked');
    } else {
      ulog('the feed row carries no sha256, so the bytes were not checked');
    }
    if (process.platform === 'win32') {
      const r = await launchDetached(dest);
      if (!r.ok) { ulog('the detached installer could not start: ' + (r.error || 'no reason given')); return { ok: false, reason: 'launch', error: r.error }; }
      ulog('verified; handing the install to a detached command and quitting');
      setTimeout(() => app.quit(), 1200);
      return { ok: true, restarting: true };
    }
    if (process.platform === 'linux' && process.env.APPIMAGE) {
      const cur = process.env.APPIMAGE;
      const tmp = cur + '.new';
      fs.copyFileSync(dest, tmp);
      fs.chmodSync(tmp, 0o755);
      fs.renameSync(tmp, cur);
      const r = await launchDetached(cur);
      if (!r.ok) return { ok: false, reason: 'launch', error: r.error };
      setTimeout(() => app.quit(), 800);
      return { ok: true, restarting: true };
    }
    // shell.openPath does not throw when it fails: it resolves to an error string ('' on success),
    // so a hand-off that could not open anything used to report success. Decide from the string.
    const openErr = await shell.openPath(dest);
    if (openErr) return { ok: false, reason: 'open', error: String(openErr) };
    return { ok: true, manual: true };
  } catch (e) {
    return { ok: false, reason: String(e && e.message) };
  }
});

/* One instance owns the app, so a second launch that carries the sign-in URL hands it to the
   running window instead of opening a blank one. */
try {
  if (process.defaultApp && process.argv.length >= 2) app.setAsDefaultProtocolClient(AETHON_SCHEME, process.execPath, [path.resolve(process.argv[1])]);
  else app.setAsDefaultProtocolClient(AETHON_SCHEME);
} catch (e) {}
const aethonGotLock = app.requestSingleInstanceLock();
if (!aethonGotLock) {
  app.quit();
} else {
  app.on('second-instance', (ev, argv) => {
    const u = aethonSchemeFromArgv(argv);
    if (u && aethonHandleReturn(u)) return;
    if (mainWin && !mainWin.isDestroyed()) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); }
  });
  app.on('open-url', (ev, url) => { try { ev.preventDefault(); } catch (e) {} aethonHandleReturn(url); });
}

app.whenReady().then(async () => {
  // The startup line: every product says what it is, in a file, from the moment it runs. A build that
  // cannot say its own version is a build nobody can prove updated. Required of every cut.
  ulog('start PRISM ' + app.getVersion() + ' build ' + (process.env.BUILD_ID || 'unlabelled') + ' on ' + process.platform + '-' + process.arch);
  setupPermissions();
  createWindow();
  // Cold start from a sign-in link: the URL arrives as an argument, before any window existed.
  const cold = aethonSchemeFromArgv(process.argv);
  if (cold) { const w = mainWin; if (w) w.webContents.once('did-finish-load', () => aethonHandleReturn(cold)); }
  app.on('activate', ()=>{ if(BrowserWindow.getAllWindows().length===0) createWindow(); });
});
app.on('window-all-closed', ()=>{
  /* In the window probe the close is the thing being measured, so the process has to outlive the window by
     a moment: quitting on the spot killed it before the probe could print what it saw. */
  if (WPROBE) { setTimeout(()=>{ try{ app.quit(); }catch(e){} }, 800); return; }
  if(process.platform!=='darwin') app.quit();
});
