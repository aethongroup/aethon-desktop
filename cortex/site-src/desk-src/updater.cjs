// CORTEX desktop updater, adapted from prism/desk-src/main.js (md5 5ffb122093874a0dec6148c2055f119f).
//
// What changed from the reference, and why:
//   - UPDATE_PRODUCT is 'omniverse': that segment is the part of the version path that must name
//     this product. Everything else about the route is shared.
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
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {spawn, shell} = require('child_process');

// AETHON_UPDATE_BASE exists so the updater can be proven against a stub route before it is trusted
// against the real one. Nothing else may override it.
const UPDATE_BASE = process.env.AETHON_UPDATE_BASE || 'https://datum-dl.aethongroup.workers.dev';
const UPDATE_PRODUCT = 'omniverse';
const UA = {'user-agent': 'aethon-updater'};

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
async function updateCheck(app) {
  try {
    const j = JSON.parse(await getText(UPDATE_BASE + '/version/' + UPDATE_PRODUCT + '/' + updateOs()));
    if (!j || !j.version) return {available: false, current: app.getVersion(), noRelease: true};
    if (cmpVer(j.version, app.getVersion()) > 0) {
      return {available: true, version: j.version, url: j.url, sha256: j.sha256, file: j.file};
    }
    return {available: false, current: app.getVersion(), latest: j.version};
  } catch (e) {
    const msg = String(e && e.message);
    if (/http 404/.test(msg)) return {available: false, current: app.getVersion(), noRelease: true};
    return {available: false, offline: true, error: msg};
  }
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

function sha256File(file) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(file));
  return h.digest('hex');
}

function installUpdater({app, ipcMain, getWindow}) {
  ipcMain.handle('update:check', () => updateCheck(app));

  ipcMain.handle('update:apply', async () => {
    const info = await updateCheck(app);
    if (!info.available) return {ok: false, reason: 'none'};
    // No checksum published means no verified installer, so nothing is handed to the OS.
    if (!info.sha256) return {ok: false, reason: 'no checksum published'};
    const name = (info.file || 'omniverse-update').replace(/[^\w.\-]/g, '_');
    const dest = path.join(app.getPath('temp'), name);
    const send = pct => { try { const w = getWindow && getWindow(); if (w && !w.isDestroyed()) w.webContents.send('update:progress', {pct}); } catch (e) {} };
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
      const got = sha256File(dest);
      if (!want || want !== got) { try { fs.unlinkSync(dest); } catch (e) {} return {ok: false, reason: 'checksum'}; }
      send(100);
      if (process.platform === 'win32') {
        spawn(dest, [], {detached: true, stdio: 'ignore'}).unref();
        setTimeout(() => app.quit(), 1200);
        return {ok: true, restarting: true};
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
      await shell.openPath(dest);
      return {ok: true, manual: true};
    } catch (e) {
      return {ok: false, reason: String(e && e.message)};
    }
  });
}

module.exports = {installUpdater, updateCheck, updateOs, cmpVer, UPDATE_BASE, UPDATE_PRODUCT};
