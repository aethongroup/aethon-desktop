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
  const _crashLog = process.env.FORGE_CRASH_LOG || _path0.join(_os0.tmpdir(), 'forge-main-crash.log');
  process.on('uncaughtException', (e) => {
    const line = JSON.stringify({
      at: new Date().toISOString(), pid: process.pid, platform: process.platform, arch: process.arch,
      argv: process.argv.slice(1), message: String((e && e.message) || e), stack: String((e && e.stack) || '')
    }) + '\n';
    try { _fs0.appendFileSync(_crashLog, line); } catch (_) { /* a crash log that cannot be written must not change the crash */ }
    try { process.stderr.write('[forge] main process threw: ' + line); } catch (_) {}
    process.exit(1);
  });
} catch (e) { /* nothing here may stop the app from starting */ }
const {app, BaseWindow, WebContentsView, Menu, protocol, net, shell, ipcMain, session} = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');
const {spawn} = require('child_process');
// The one apply-update, vendored byte-identical from tools/desktop/shared/apply-update.cjs.
const {applyWindowsUpdate} = require('./apply-update.cjs');
const {pathToFileURL} = require('url');
if (process.env.AETHON_NOGPU === '1') { app.commandLine.appendSwitch('disable-gpu'); app.commandLine.appendSwitch('disable-gpu-compositing'); app.commandLine.appendSwitch('in-process-gpu'); app.disableHardwareAcceleration(); }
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
  /* The sweep reads the update log, not gpu-rescue.log: a restart caused by the GPU rescue has to appear where
     the person reading the update row is looking, or it reads as a restart with no cause. */
  try { forgeUpdateLog('quit gpu-rescue: ' + why + ' - relaunching with software rendering'); } catch (e) {}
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
const BACKEND = 'https://aethonforge.pages.dev';
const BAR = 36;
let win = null;
function openExternal(url) {
  if (!/^https?:/i.test(url)) return;
  try { if (process.env.FORGE_TEST_OPENLOG) fs.appendFileSync(process.env.FORGE_TEST_OPENLOG, 'openExternal ' + new URL(url).host + '\n'); } catch (e) {}
  shell.openExternal(url);
}
let ICON = ''; try { ICON = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'icon.png')).toString('base64'); } catch (e) {}
const BAR_HTML = '<!doctype html><meta charset="utf-8"><style>' +
  ':root{--bg:#0b0d12;--fg:#e5e7eb;--mut:#9ca3af;--bd:#1d2a14;--ac:#a3e635}' +
  '*{box-sizing:border-box;margin:0;user-select:none;-webkit-user-select:none}' +
  'html,body{height:36px;overflow:hidden;background:var(--bg);font:600 12.5px/1 system-ui,-apple-system,"Segoe UI",Ubuntu,sans-serif;color:var(--fg)}' +
  '#appbar{height:36px;display:flex;align-items:stretch;-webkit-app-region:drag;position:relative;direction:ltr}' +
  '#appbar::after{content:"";position:absolute;inset-inline:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,var(--bd) 18%,var(--bd) 82%,transparent)}' +
  // The name and the company belong away from the window controls, not beside them: the dots stay at
  // the inline start and the title is centred in the bar, with the whole width between them. Absolute,
  // not flex, because flex would centre it in the space the dots leave and put it back beside them.
  '#t{position:absolute;inset-inline:0;top:0;height:100%;display:flex;align-items:center;justify-content:center;gap:9px;pointer-events:none;letter-spacing:.3px;padding-inline:64px}' +
  '#t img{width:17px;height:17px;border-radius:4.5px;box-shadow:0 0 0 1px color-mix(in srgb,var(--ac) 38%,transparent)}' +
  '#t b{font-weight:700;letter-spacing:.14em;color:var(--fg);white-space:nowrap}' +
  '#t span{opacity:.6;font-weight:400;letter-spacing:.04em;white-space:nowrap}' +
  '#t i{width:3px;height:14px;border-radius:2px;background:var(--ac);display:block}' +
  '#wc{display:flex;align-items:center;gap:8px;padding-inline-start:12px;-webkit-app-region:no-drag;z-index:2}' +
  '#wc button{width:12px;height:12px;border-radius:50%;border:1px solid rgba(0,0,0,.18);padding:0;display:block;cursor:default;outline:none;transition:filter .14s ease,box-shadow .14s ease;box-shadow:0 0 0 0 rgba(255,255,255,0)}' +
  // Three tones from FORGE's own accent (#a3e635, the value --ac carries everywhere in its UI), separated by a
  // measured distance rather than by an angle: the nearest hue either side that clears 0.08 in OKLab with the
  // accent's lightness and saturation held. A fixed 24-degree step put two greens on this bar - green has the
  // widest hue span in RGB and one of the narrowest in perception - so FORGE needs 36 and 22 degrees where
  // CORTEX needs 8. The distances are printed by tools/desktop/dot-tones.mjs.
  // One fixed trio in every program - violet, blue, cyan from the inline start - so the three window
  // buttons are not an imitation of any other system's. It replaced the per-product accent derivation
  // on 2026-12-25 at his word; the values do not move with the product or the theme.
  '#wc #x{background:#6c5bff}#wc #mn{background:#5b8cff}#wc #mx{background:#5bceff}' +
  '#wc button:hover{filter:brightness(1.16);box-shadow:0 0 0 2px rgba(255,255,255,.16)}' +
  '#wc button:active{filter:brightness(.82);box-shadow:0 0 0 2px rgba(0,0,0,.24)}' +
  '#wc button:focus-visible{box-shadow:0 0 0 2px rgba(255,255,255,.26)}' +
  /* HIS FINAL READING (2026-12-25): the order reads minimise, maximise, close on Windows and Linux, and the
     two end dots exchange colours - close takes the minimise dot's colour, minimise takes the close dot's,
     the middle dot keeps its own. macOS keeps its own order and its own colours. */
  'html:not([data-os="darwin"]) #wc #mn{order:1;background:#6c5bff}html:not([data-os="darwin"]) #wc #mx{order:2;background:#5b8cff}html:not([data-os="darwin"]) #wc #x{order:3;background:#5bceff}' +
  '</style><div id="appbar"><div id="wc"><button id="x" aria-label="Close"></button><button id="mn" aria-label="Minimize"></button><button id="mx" aria-label="Maximize"></button></div><div id="t"><img id="ic" src="' + ICON + '" alt=""><b>FORGE</b><span>by DATUM</span><i></i></div></div>' +
  '<script>const b=window.forgeBar;document.documentElement.dataset.os=(function(){var m=(location.hash||"").match(/os=(\\w+)/);if(m)return m[1];var p=navigator.platform||"";return /mac/i.test(p)?"darwin":/win/i.test(p)?"win32":"linux"})();document.getElementById("mn").onclick=()=>b("min");document.getElementById("mx").onclick=()=>b("max");document.getElementById("x").onclick=()=>b("close");document.getElementById("appbar").ondblclick=(e)=>{if(!e.target.closest("#wc"))b("max")};</script>';
function layout() {
  if (!win) return;
  const b = win.getContentBounds();
  win.bar.setBounds({x: 0, y: 0, width: b.width, height: BAR});
  win.view.setBounds({x: 0, y: BAR, width: b.width, height: Math.max(0, b.height - BAR)});
}
function createWindow() {
  win = new BaseWindow({width: 1280, height: 800, minWidth: 900, minHeight: 600, backgroundColor: '#0b0d12', title: 'FORGE', frame: false, icon: path.join(__dirname, 'icon.png')});
  win.bar = new WebContentsView({webPreferences: {preload: path.join(__dirname, 'barpreload.js'), contextIsolation: true, nodeIntegration: false}});
  win.view = new WebContentsView({webPreferences: {preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false}});
  win.contentView.addChildView(win.view);
  win.contentView.addChildView(win.bar);
  Menu.setApplicationMenu(null);
  win.view.webContents.setWindowOpenHandler(({url}) => { openExternal(url); return {action: 'deny'}; });
  win.view.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); openExternal(url); } });
  win.bar.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(BAR_HTML) + '#os=' + process.platform);
  win.view.webContents.once('did-finish-load', aethonMarkFrame);
  /* The update card. FORGE's desktop page had no update control at all: app/ota.js in this tree is the
     phone's card and returns early without the AethonUpdate plugin, so on Windows nothing was drawn and
     nothing called aethonUpdater.check - proof run 50751719150 shows 1.0.41 writing its start line and
     never asking the feed. Injected after the load so the shipped index.html stays the web build's. */
  win.view.webContents.once('did-finish-load', () => {
    try {
      const cardPath = path.join(__dirname, 'ota-card.js');
      if (fs.existsSync(cardPath)) win.view.webContents.executeJavaScript(fs.readFileSync(cardPath, 'utf8')).catch(() => {});
    } catch (e) { try { forgeUpdateLog('update card: could not be injected: ' + ((e && e.message) || e)); } catch (x) {} }
  });
  win.view.webContents.loadURL('app://forge/index.html');
  win.on('resize', layout); win.on('maximize', layout); win.on('unmaximize', layout);
  win.on('closed', () => { win = null; });
  layout();
}
ipcMain.on('forge:setuplang', (e) => {
  let v = '';
  try { v = fs.readFileSync(path.join(path.dirname(process.execPath), 'setup-language.txt'), 'utf8').trim(); } catch (x) {}
  e.returnValue = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(v) ? v : '';
});
ipcMain.on('forge:bar', (e, what) => {
  if (!win) return;
  if (what === 'min') win.minimize();
  else if (what === 'max') { if (win.isMaximized()) win.unmaximize(); else win.maximize(); }
  else if (what === 'close') win.close();
});
// ---- in-app updates (AETHON): check the shared version endpoint, download, verify, install over ----
const UPDATE_BASE = 'https://datum-dl.pages.dev';
// The shared update-check policy, vendored byte-identically from tools/desktop/shared/update-check.cjs.
const sharedCheck = require('./update-check.cjs');
const UPDATE_PRODUCT = 'forge';

/* The updater's own record, the same file the shared shell writes. A packaged Windows app has no stdout
   anyone can read, and "it did not update" with no reason is the state this path exists to end. Added
   2026-12-12 with PRISM's: the self-update proof could not measure a product whose shell keeps no log.
   Press route for this product: in-app card, so the proof must drive the renderer and click the control
   by its label - there is no native dialog to press ENTER on. */
const { createUpdateLog } = require('./updatelog.cjs');
const forgeLog = createUpdateLog({ app, product: 'FORGE' });
function forgeUpdateLog(m) { forgeLog.write(m); }
/* A QUIT THAT SAYS WHY. The self-update sweep read two start lines and no reason for the first one ending:
   measured 2026-12-23 on runs 51286157694 and 51291254216, "offering 1.0.58" then, 2.5s later, a fresh
   "start FORGE 1.0.57" with nothing between them. A process that ends silently is indistinguishable from a
   process that was killed, so every path that ends this one writes the line first. */
function quitBecause(why, ms) {
  try { forgeUpdateLog('quit ' + why); } catch (e) {}
  if (ms) setTimeout(() => app.quit(), ms); else app.quit();
}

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
    const req = mod.get(url, {headers: {'user-agent': 'aethon-updater'}}, res => {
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
    if (r.kind === 'skipped') { forgeUpdateLog('skip: the check was not made - ' + r.why); return {available: false, skipped: true, why: r.why}; }
    /* A 304 IS THE SAME ANSWER RESTATED. The shared policy remembers the row beside the etag and hands it back
       here, so this is the document this app last read - not an empty feed. Measured 2026-12-23 on Al-Hayat Room
       1.5.77: the app told a person the feed listed no build while the feed named a newer one, because the second
       ask of a launch is answered 304 and nothing was remembered to answer it with. */
    if (r.kind === 'not-modified') {
      const row = r.row || sharedCheck.rememberedRow(app);
      if (!row || !row.version) {
    forgeUpdateLog('the feed answered 304 and this machine has no row from it yet, so nothing can be compared');
        return { available: false, current: app.getVersion(), unchanged: true };
      }
    forgeUpdateLog('the feed answered 304; the row it last gave is ' + row.version);
      if (cmpVer(row.version, app.getVersion()) > 0) {
    forgeUpdateLog('offering ' + row.version + ' from the remembered row (304); this build is ' + app.getVersion());
        return { available: true, version: row.version, url: row.url, sha256: row.sha256, file: row.file, unchanged: true };
      }
      return { available: false, current: app.getVersion(), latest: row.version, unchanged: true };
    }
    if (r.kind === 'refused') {
      if (r.status === 404) return {available: false, current: app.getVersion(), noRelease: true};
      forgeUpdateLog('update check: the host refused it with HTTP ' + r.status + (r.status === 429 ? ' (a quota answer: not retried, and the next automatic check waits)' : ' (not offline)'));
      return {available: false, refused: true, status: r.status, error: 'http ' + r.status};
    }
    if (r.kind === 'error') throw new Error(r.message || 'the check did not answer');
    const j = JSON.parse(r.body);
    forgeUpdateLog('feed ' + UPDATE_BASE + '/version/' + UPDATE_PRODUCT + '/' + updateOs() + ' lists ' + (j && j.version ? j.version : 'nothing') + '; this build is ' + app.getVersion());
    if (!j || !j.version) { forgeUpdateLog('skip: the feed names no version for ' + updateOs() + ', so there is nothing to offer'); return {available: false, current: app.getVersion(), noRelease: true}; }
    if (cmpVer(j.version, app.getVersion()) > 0) {
      forgeUpdateLog('offering ' + j.version + ' (Update now / Later, in the app); this build is ' + app.getVersion());
      return {available: true, version: j.version, url: j.url, sha256: j.sha256, file: j.file};
    }
    forgeUpdateLog('skip: this build is ' + app.getVersion() + ' and the feed lists ' + j.version + ', so there is nothing newer to offer');
    return {available: false, current: app.getVersion(), latest: j.version};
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
      forgeUpdateLog('update check: the host refused it with HTTP ' + st[1] + ' - retrying with backoff, and this is not offline');
      return { available: false, refused: true, status: Number(st[1]), error: msg };
    }
    if (/ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|timeout/i.test(msg)) {
      forgeUpdateLog('update check: no network (' + msg + ')');
      return { available: false, offline: true, error: msg };
    }
    forgeUpdateLog('update check: the answer was not a version document (' + msg + ')');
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
    const req = mod.get(url, {headers: {'user-agent': 'aethon-updater'}}, res => {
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
  const h = require('crypto').createHash('sha256');
  h.update(fs.readFileSync(file));
  return h.digest('hex');
}

ipcMain.handle('update:check', () => updateCheck());

// ONE PRESS, ONE HANDOFF. Measured 2026-12-22 (run 51202534565): one Enter on Update now wrote "downloading"
// twice 3 ms apart, verified the same bytes twice, and started two apply-update commands over the same install
// directory; the mouse row 51192799975 did it three times. Nothing refused the second caller, because a second
// caller is not a second person. Two installers racing over one directory is how a machine ends up with a
// half-replaced install and an app that comes back on the old build - that run's newest start line said 1.0.56
// while 1.0.57 was on disk. So the first call owns the work, and a call that arrives while it is running is
// joined to it and written down, rather than starting a second download and a second install.
async function applyUpdateNow() {
  const info = await updateCheck({ manual: true });
  if (!info.available) return {ok: false, reason: 'none'};
  const name = (info.file || 'aethon-update').replace(/[^\w.\-]/g, '_');
  const dest = path.join(app.getPath('temp'), name);
  const send = pct => { try { if (win && !win.isDestroyed() && win.view) win.view.webContents.send('update:progress', {pct}); } catch (e) {} };
  try {
    send(0);
    forgeUpdateLog('downloading ' + info.url);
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
        forgeUpdateLog('the downloaded bytes are not the bytes the feed named (got ' + got + ', expected ' + want + '). Nothing was installed.');
        try { fs.unlinkSync(dest); } catch (e) {}
        return {ok: false, reason: 'checksum'};
      }
      if (want) forgeUpdateLog('sha256 matches ' + want + ' (' + name + ', ' + fs.statSync(dest).size + ' bytes)');
      else forgeUpdateLog('the feed named a sha256 url but it could not be read, so the bytes were not checked');
    } else {
      forgeUpdateLog('the feed row carries no sha256, so the bytes were not checked');
    }
    if (process.platform === 'win32') {
      // THE HANDOFF IS THE LAST THING THE LOG COULD NOT SEE. On 2026-12-21 FORGE 1.0.50 downloaded 1.0.51,
      // verified its sha256, and then said nothing more - no line before the spawn, none after it - so the
      // proof could not tell a refused spawn from an installer that ran and did nothing, and the version
      // stayed 1.0.50 with a person having pressed Update now. Every step here is now written down before it
      // is taken, and a spawn that throws is recorded with its own message instead of being swallowed by the
      // outer catch, because "the update could not be installed" with no reason is the same silence in a
      // different place.
      try {
        if (!fs.existsSync(dest)) throw new Error('the downloaded installer is not at ' + dest);
        const st = fs.statSync(dest);
        forgeUpdateLog('installing ' + dest + ' (' + st.size + ' bytes): handing it to the shared apply-update command');
        // /S --updated, NOT AN EMPTY ARG LIST. Until now this spawned the installer with no arguments at all:
        // NSIS would open its window and wait for a person, while this process quit 1.2 seconds later. The
        // same defect was measured on LUCID today - "/S alone installs the new build and then leaves nothing
        // running", because electron-builder's NSIS relaunches the app after a silent update only when it is
        // told the update is one. --updated is that flag. One shell, one fix: a product that still spawns its
        // installer bare has this bug.
        // THE SHARED APPLY-UPDATE, NOT A SPAWN OF OUR OWN. Measured 2026-12-21 on 1.0.54 -> 1.0.55: the installer
        // started as pid 5692, the app quit 1.2 s later, and from the first read after that the install was gone
        // from every root the resolver looks in - "installed exe now '' (layout none, package '')" for ten
        // minutes. The old build had been removed and the new one had not landed, because a fire-and-quit spawn
        // gives the installer no one to wait for and no guarantee this process has released its own .exe.
        // apply-update.cjs pauses until this process is gone, runs the installer with /wait and /S, and starts
        // the app again itself. CORTEX has used it since 5.162.18 and its 5.162.20 -> 5.162.21 proof passed;
        // FORGE never got the copy, which is the whole difference between the two rows.
        const child = applyWindowsUpdate({
          installerPath: dest,
          appPath: process.execPath,
          log: forgeUpdateLog,
        });
        if (!(child && child.pid)) forgeUpdateLog('the apply-update command returned no pid for ' + dest + ', so nothing was started');
        quitBecause('update: the Windows installer was handed over, it will start the app again', 600);
        return {ok: true, restarting: true};
      } catch (e) {
        const m = String((e && e.message) || e);
        forgeUpdateLog('FAILED to start the installer: ' + m);
        return {ok: false, reason: 'could not start the installer: ' + m};
      }
    }
    if (process.platform === 'linux' && process.env.APPIMAGE) {
      const cur = process.env.APPIMAGE;
      const tmp = cur + '.new';
      fs.copyFileSync(dest, tmp);
      fs.chmodSync(tmp, 0o755);
      fs.renameSync(tmp, cur);
      spawn(cur, [], {detached: true, stdio: 'ignore'}).unref();
      quitBecause('update: the AppImage was replaced and a new one started', 800);
      return {ok: true, restarting: true};
    }
    await shell.openPath(dest);
    return {ok: true, manual: true};
  } catch (e) {
    const m = String((e && e.message) || e);
    forgeUpdateLog('the update did not apply: ' + m);
    return {ok: false, reason: m};
  }
}

let applyInFlight = null;
ipcMain.handle('update:apply', () => {
  if (applyInFlight) {
    forgeUpdateLog('a second update:apply arrived while an update was already running; joined it instead of downloading the installer again');
    return applyInFlight;
  }
  applyInFlight = applyUpdateNow().finally(() => { applyInFlight = null; });
  return applyInFlight;
});

app.whenReady().then(() => {
  // The startup line: every product says what it is, in a file, from the moment it runs. Required of
  // every cut, so proving an update is one comparison rather than a per-product probe.
  forgeUpdateLog('start FORGE ' + app.getVersion() + ' build ' + (process.env.BUILD_ID || 'unlabelled') + ' on ' + process.platform + '-' + process.arch);
  // Publish server answers other origins only; let the app's own origin call it (Publish / Unpublish).
  session.defaultSession.webRequest.onBeforeSendHeaders({urls: ['https://*/*']}, (d, cb) => {
    let p = ''; try { p = new URL(d.url).pathname; } catch (e) {}
    const h = d.requestHeaders || {};
    // The publish server only accepts browser origins; the desktop app presents Forge's own site origin.
    if (/^\/(publish|unpublish|site)(\/|$)/.test(p) && h['Origin'] === 'app://forge') h['Origin'] = 'https://aethonforge.pages.dev';
    cb({requestHeaders: h});
  });
  session.defaultSession.webRequest.onHeadersReceived({urls: ['https://*/*']}, (d, cb) => {
    let p = ''; try { p = new URL(d.url).pathname; } catch (e) {}
    const h = d.responseHeaders || {};
    if (/^\/(publish|unpublish|site)(\/|$)/.test(p)) {
      for (const k of Object.keys(h)) if (/^access-control-/i.test(k)) delete h[k];
      h['access-control-allow-origin'] = ['app://forge'];
      h['access-control-allow-methods'] = ['GET, POST, OPTIONS'];
      h['access-control-allow-headers'] = ['content-type'];
    }
    cb({responseHeaders: h});
  });
  protocol.handle('app', async (req) => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/' || p === '') p = '/index.html';
    if (p.startsWith('/api/') || p.startsWith('/i18n/')) {
      try {
        const headers = {};
        const ct = req.headers.get('content-type'); if (ct) headers['content-type'] = ct;
        let body;
        if (req.method !== 'GET' && req.method !== 'HEAD') body = Buffer.from(await req.arrayBuffer());
        return await net.fetch(BACKEND + p, {method: req.method, headers, body});
      } catch (e) {
        return new Response(JSON.stringify({error: 'backend unreachable'}), {status: 502, headers: {'content-type': 'application/json'}});
      }
    }
    const f = path.normalize(path.join(ROOT, p));
    if (!f.startsWith(ROOT)) return new Response('Forbidden', {status: 403});
    return net.fetch(pathToFileURL(f).toString());
  });
  createWindow();
  app.on('activate', () => { if (BaseWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') quitBecause('window-all-closed: the window went away, and the app has nothing left to show'); });
