// CORTEX desktop updater, adapted from prism/desk-src/main.js (md5 5ffb122093874a0dec6148c2055f119f).
//
// What changed from the reference, and why:
//   - UPDATE_PRODUCT is 'cortex': that segment is the part of the version path that must name
//     this product ('omniverse' is only the Pages project name). Everything else is shared.
//   - The checksum is required, not optional. The reference applies the download when the route
//     gives no .sha256; here a missing checksum is a refusal, because an unverified installer is
//     exactly the thing that must not reach the OS.
//   - The IPC handlers and the progress event are installed by a function that takes the app's
//     window, so the card or state this build already has can subscribe without a rewrite.
//   - The update is never applied silently: check() only reports, apply() is the caller's decision.
//
// Usage from the desk main process, after the window exists:
//   const {installUpdater} = require('./updater');
//   installUpdater({app, ipcMain, getWindow: () => mainWin});
// and the renderer keeps using ipcRenderer.invoke('update:check') / ('update:apply') plus the
// 'update:progress' event, which is what the CORTEX UI already speaks.
const https = require('https');
const { applyWindowsUpdate } = require('./apply-update.cjs');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {spawn} = require('child_process');
const {shell} = require('electron');   // openPath lives on electron's shell, not on child_process

// AETHON_UPDATE_BASE exists so the updater can be proven against a stub route before it is trusted
// against the real one. A packaged build ignores it: the stub it names also supplies the checksum
// the app would compare against, so an environment variable must not repoint a shipped updater.
// The static download host, not the Worker: the Worker route is the one that runs out of
// request allowance, and an updater that cannot read its version route cannot update at all.
// The same /version/<product>/<os> paths answer here, served straight from the release feed.
const UPDATE_BASE_PROD = 'https://datum-dl.pages.dev';
// The shared update-check policy, vendored byte-identically from tools/desktop/shared/update-check.cjs.
const sharedCheck = require('./update-check.cjs');
function updateBase() {
  if (!process.env.AETHON_UPDATE_BASE) return UPDATE_BASE_PROD;
  try { if (require('electron').app.isPackaged) return UPDATE_BASE_PROD; } catch (e) {}
  return process.env.AETHON_UPDATE_BASE;
}
const UPDATE_PRODUCT = 'cortex';   // the download service's product key; 'omniverse' is only the Pages project
const UA = {'user-agent': 'aethon-updater'};

function updateOs() {
  // Test hook: lets the Windows route be proven on a machine that is not Windows. Never set in a
  // shipped build.
  if (process.env.AETHON_UPDATE_OS) return process.env.AETHON_UPDATE_OS;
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
    const req = mod.get(url, {headers: UA}, res => {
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
    req.setTimeout(20000, () => req.destroy(new Error('timeout')));
  });
}

// The check reports; it never applies. Four outcomes, and the caller can tell them apart:
//   newer version -> {available:true, version, url, sha256, file}
//   same or older -> {available:false, current, latest}
//   no build for this OS (404) -> {available:false, noRelease:true}
//   network refused -> {available:false, offline:true, error}   (no offer)
async function updateCheckOnce(app, manual) {
  // The line BEFORE the request, and it names the URL. Without it a log that stops after the start line cannot
  // be read: "the feed listed nothing newer" and "the request hung" look the same. The proof's instrument step
  // looks for exactly this source line (`check ' + checkUrl`), and on run 50841670034 CORTEX was reported as a
  // build that writes no log at all - the scan was blind to .cjs, and this line was missing anyway.
  const checkUrl = updateBase() + '/version/' + UPDATE_PRODUCT + '/' + updateOs();
  cortexUpdateLog(app, 'check ' + checkUrl + ' as version ' + app.getVersion());
  try {
    /* THE POLICY IS THE SHARED ONE: whether to ask, the If-None-Match, and what a 429 means. */
    const r = await sharedCheck.check({ app, url: checkUrl, manual: !!manual, userAgent: 'aethon-updater' });
    if (r.kind === 'skipped') return {available: false, skipped: true, why: r.why};
    /* A 304 IS THE SAME ANSWER RESTATED. The shared policy remembers the row beside the etag and hands it back
       here, so this is the document this app last read - not an empty feed. Measured 2026-12-23 on Al-Hayat Room
       1.5.77: the app told a person the feed listed no build while the feed named a newer one, because the second
       ask of a launch is answered 304 and nothing was remembered to answer it with. */
    if (r.kind === 'not-modified') {
      const row = r.row || sharedCheck.rememberedRow(app);
      if (!row || !row.version) {
    cortexUpdateLog(app, 'the feed answered 304 and this machine has no row from it yet, so nothing can be compared');
        return { available: false, current: app.getVersion(), unchanged: true };
      }
    cortexUpdateLog(app, 'the feed answered 304; the row it last gave is ' + row.version);
      if (cmpVer(row.version, app.getVersion()) > 0) {
    cortexUpdateLog(app, 'offering ' + row.version + ' from the remembered row (304); this build is ' + app.getVersion());
        return { available: true, version: row.version, url: row.url, sha256: row.sha256, file: row.file, unchanged: true };
      }
      return { available: false, current: app.getVersion(), latest: row.version, unchanged: true };
    }
    if (r.kind === 'refused') {
      if (r.status === 404) return {available: false, current: app.getVersion(), noRelease: true};
      cortexUpdateLog.write('update check: the host refused it with HTTP ' + r.status + (r.status === 429 ? ' (a quota answer: not retried, and the next automatic check waits)' : ' (not offline)'));
      return {available: false, refused: true, status: r.status, error: 'http ' + r.status};
    }
    if (r.kind === 'error') throw new Error(r.message || 'the check did not answer');
    const j = JSON.parse(r.body);
    if (!j || !j.version) return {available: false, current: app.getVersion(), noRelease: true};
    if (cmpVer(j.version, app.getVersion()) > 0) {
      return {available: true, version: j.version, url: j.url, sha256: j.sha256, file: j.file};
    }
    return {available: false, current: app.getVersion(), latest: j.version};
  } catch (e) {
    const msg = String(e && e.message);
    // THREE ANSWERS, NOT TWO. A host that refuses this check - 4xx/5xx, including a Cloudflare 1027 for an
    // account at its daily ceiling - is not a machine with no network. Reporting both as "offline" is how two
    // days of failed checks looked like a device that was simply not connected.
    const st = /http (\d{3})/.exec(msg);
    if (st && st[1] === '404') return {available: false, current: app.getVersion(), noRelease: true};
    if (st) {
      cortexUpdateLog.write('update check: the host refused it with HTTP ' + st[1] + ' - retrying, and this is not offline');
      return {available: false, refused: true, status: Number(st[1]), error: msg};
    }
    if (/ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|timeout/i.test(msg)) {
      cortexUpdateLog.write('update check: no network (' + msg + ')');
      return {available: false, offline: true, error: msg};
    }
    cortexUpdateLog.write('update check: the answer was not a version document (' + msg + ')');
    return {available: false, badAnswer: true, error: msg};
  }
}

/* ONE ATTEMPT, AND THE CADENCE IS THE SHARED ONE. A refusal used to be retried three times here, so during a
   quota outage every device spent three requests to be told no again. update-check.cjs retries a network error
   or a 5xx, never a 429, and remembers a refusal so the next automatic check waits - which is what this app's
   own six-hour timer then respects instead of over-riding. */
async function updateCheck(app, opts) {
  return updateCheckOnce(app, !!(opts && opts.manual));
}


function downloadFile(url, dest, onPct, depth) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, {headers: UA}, res => {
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
        if (total > 0) {
          const pct = Math.min(99, Math.floor(done * 100 / total));
          if (pct !== lastPct) { lastPct = pct; onPct && onPct(pct); }
        }
      });
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(dest)));
      out.on('error', reject);
    });
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error('timeout')));
  });
}

// Streamed: an installer is tens of megabytes and hashing it synchronously would stall the main
// process for the whole read.
function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const rs = fs.createReadStream(file);
    rs.on('data', c => h.update(c));
    rs.on('end', () => resolve(h.digest('hex')));
    rs.on('error', reject);
  });
}

/* The updater's own record, the same file the shared shell writes: a build that cannot say what it is
   cannot be proved updated. Added 2026-12-12 after the self-update proof measured CORTEX to 5.87.1 and
   then found no log to read, so whether it updates could not be measured at all. */
const { createUpdateLog } = require('./updatelog.cjs');
/* The log needs an Electron app, and this module must load without one: main.js requires it inside whenReady,
   where `app` is in scope for the caller and nowhere in this file. Reading a bare `app` here threw
   "ReferenceError: app is not defined" at load (2026-12-14), which aborted the rest of that callback: the IPC
   handlers below were never registered and the About card's Check button could only fail. So the log is built
   from the app the caller passes, on first use, and this module reads no global it was not given. */
let cortexLog = null;
const logFor = (app) => (cortexLog ||= createUpdateLog({ app, product: 'CORTEX' }));
function cortexUpdateLog(app, m) { logFor(app).write(m); }

function logStartup(app, version, platform) {
  cortexUpdateLog(app, 'start CORTEX ' + version + ' build ' + (process.env.BUILD_ID || 'unlabelled') + ' on ' + platform);
}

// THE CARD IS THE CONTROL, and until now nothing ever showed it. cortex/site-src/src/ota.js draws an ota-card with
// an ota-go button and only paints it when something calls check({version, ...}); nothing in this shell called it,
// so the app could find an update and still present a person with no Update now to press. Measured on 5.162.18:
// run 50841670034 waited 120 s and reported "no in-page control this proof can press". The page exposes the card
// as window.__cortexOta (and __aethonOtaState); this offers through it, and only ever offers - the press is still
// the person's.
function offerToPage(getWindow, info) {
  try {
    const wc = getWindow && getWindow();
    if (!wc || (wc.isDestroyed && wc.isDestroyed())) return;
    const payload = JSON.stringify({version: info.version, notes: info.notes || '', url: info.url || ''});
    const js = '(function(){var o=window.__cortexOta||window.__aethonOtaState;if(!o)return "no-card";o.check(' + payload + ');return o.state;})()';
    const r = wc.webContents ? wc.webContents.executeJavaScript(js) : wc.executeJavaScript(js);
    if (r && r.catch) r.catch(() => {});
  } catch (e) {
    // A card that cannot be offered must never change the update itself; the log says it was tried.
  }
}

// The app notices by itself, which is the standing rule: it checks on start and every six hours. A check that
// finds something offers the card; a check that finds nothing records what the feed said and offers nothing.
function startAutoCheck(app, getWindow) {
  const run = async () => {
    const info = await updateCheck(app);
    if (info && info.available) {
      cortexUpdateLog(app, 'offering ' + info.version + ' (the card says Update now)');
      offerToPage(getWindow, info);
    }
  };
  setTimeout(run, 8000);
  const every = setInterval(run, 6 * 60 * 60 * 1000);
  if (every && every.unref) every.unref();
}

function installUpdater({app, ipcMain, getWindow}) {
  logFor(app);   // built here, from the app the shell has, so a later log call cannot be the first thing that needs one
  ipcMain.handle('update:check', async (_e, opts) => {
    const info = await updateCheck(app, opts);
    if (info && info.available) offerToPage(getWindow, info);
    return info;
  });
  startAutoCheck(app, getWindow);

  ipcMain.handle('update:apply', async () => {
    const info = await updateCheck(app, { manual: true });
    if (!info.available) return {ok: false, reason: 'none'};
    // No checksum published means no verified installer, so nothing is handed to the OS.
    if (!info.sha256) return {ok: false, reason: 'no checksum published'};
    const name = (info.file || 'omniverse-update').replace(/[^\w.\-]/g, '_');
    const dest = path.join(app.getPath('temp'), name);
    // The desk shell uses a WebContentsView, which has webContents but no isDestroyed(); a plain
    // BrowserWindow has both. Handle either.
    const send = pct => { try {
      const w = getWindow && getWindow();
      const wc = w && (w.webContents || w);
      if (wc && !wc.isDestroyed()) wc.send('update:progress', {pct});
    } catch (e) {} };
    try {
      send(0);
      await downloadFile(info.url, dest, send);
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
      const got = await sha256File(dest);
      if (!want || want !== got) { try { fs.unlinkSync(dest); } catch (e) {} return {ok: false, reason: 'checksum'}; }
      send(100);
      if (process.platform === 'win32') {
        // The shared apply-update module, not a shape of our own. It writes a command that WAITS for this process
        // to go, runs the installer with /wait and /S, then starts the app again itself. Until 2026-12-21 this
        // spawned the installer and quit on a 1.2 s timer: on FORGE the same shape left the installer's window
        // open waiting for a person, and with the app still up the installer never exited at all (runs
        // 50824751163 and 50822385926). apply-update.cjs here is a byte-identical copy of
        // tools/desktop/shared/apply-update.cjs, which is the source of truth.
        try {
          applyWindowsUpdate({
            installerPath: dest,
            appPath: process.execPath,
            log: (m) => { try { cortexUpdateLog(app, m); } catch (e) {} },
          });
          setTimeout(() => app.quit(), 600);
          return {ok: true, restarting: true};
        } catch (e) {
          const m = String((e && e.message) || e);
          try { cortexUpdateLog(app, 'FAILED to hand the install over: ' + m); } catch (e2) {}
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
        setTimeout(() => app.quit(), 800);
        return {ok: true, restarting: true};
      }
      // openPath returns an error string when nothing is registered to handle the file; it does not
      // throw, so discarding the return reports success on a failed hand-off. A desktop with no
      // handler can also leave it waiting, so the wait is bounded the way the download is.
      const openErr = await Promise.race([
        shell.openPath(dest),
        new Promise((r) => setTimeout(() => r('the system did not answer'), 20000)),
      ]);
      if (openErr) return {ok: false, reason: 'the installer could not be opened: ' + openErr};
      return {ok: true, manual: true};
    } catch (e) {
      return {ok: false, reason: String(e && e.message)};
    }
  });
}

module.exports = {logStartup, cortexUpdateLog, installUpdater, updateCheck, updateOs, cmpVer, updateBase, UPDATE_BASE: UPDATE_BASE_PROD, UPDATE_PRODUCT};
