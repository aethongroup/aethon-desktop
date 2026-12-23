'use strict';
// DATUM in-app updates for IDENT: check the shared version endpoint, download, verify, install over.
const { app, ipcMain, shell } = require('electron');
const path = require('path'), fs = require('fs'), https = require('https'), http = require('http');
const { spawn } = require('child_process');

/* ONE HOSTNAME FOR ONE DOCUMENT. This app was the only one in the fleet asking datum-dl.aethongroup.workers.dev
   while five others asked datum-dl.pages.dev, and on 2026-12-22 the two answered differently for the same
   document (1027 from one, 200 from the other), so a check's answer depended on which app asked. */
const UPDATE_BASE = 'https://datum-dl.pages.dev';

/* The updater's own record, the same file the shared shell writes. A packaged Windows app has no stdout
   anyone can read, and "it did not update" with no reason is the state this path exists to end. Added
   2026-12-12: the self-update proof could not measure IDENT because its installed archive mentioned
   update.log zero times. Press route for this product: in-app card, so the proof must drive the renderer
   and click the control by its label - there is no native dialog to press ENTER on. */
const { createUpdateLog } = require('./updatelog.cjs');
// The shared handoff, vendored byte-identically from tools/desktop/shared/apply-update.cjs.
const { applyWindowsUpdate } = require('./apply-update.cjs');
// The shared update-check policy, vendored byte-identically from tools/desktop/shared/update-check.cjs.
const updateCheckShared = require('./update-check.cjs');
// THE PRODUCT NAME COMES FROM THE APP, not from a literal. This tree builds both IDENT and Sentrix from one
// source (see ident-desktop-release.yml's `product` input), so a literal here would write 'IDENT' into a
// Sentrix install's update log and into the card a person reads - the same defect as the installer that says
// Sentrix Setup and installs an app called IDENT.
const identLog = createUpdateLog({ app, product: (app && typeof app.getName === 'function' && app.getName()) || 'DATUM' });
function identUpdateLog(m) { identLog.write(m); }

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
    const req = mod.get(url, { headers: { 'user-agent': 'aethon-updater' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && (depth || 0) < 5) {
        res.resume();
        return resolve(getText(new URL(res.headers.location, url).toString(), (depth || 0) + 1));
      }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error('http ' + res.statusCode)); }
      let d = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { d += c; });
      res.on('end', () => resolve(d));
    });
    req.on('error', reject);
    req.setTimeout(20000, () => { req.destroy(new Error('timeout')); });
  });
}

function downloadFile(url, dest, onPct, depth) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { headers: { 'user-agent': 'aethon-updater' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && (depth || 0) < 5) {
        res.resume();
        return resolve(downloadFile(new URL(res.headers.location, url).toString(), dest, onPct, (depth || 0) + 1));
      }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error('http ' + res.statusCode)); }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      const out = fs.createWriteStream(dest);
      let done = 0, lastPct = -1;
      res.on('data', (c) => {
        done += c.length;
        if (total > 0) {
          const pct = Math.min(99, Math.floor((done * 100) / total));
          if (pct !== lastPct) { lastPct = pct; if (onPct) onPct(pct); }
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
  const h = require('crypto').createHash('sha256');
  h.update(fs.readFileSync(file));
  return h.digest('hex');
}

function install({ product, getView }) {
  async function updateCheckOnce(manual) {
    const url = UPDATE_BASE + '/version/' + product + '/' + updateOs();
    /* THE POLICY IS NOT THIS FILE'S. Whether to ask at all, what to send, what a 429 means and what to remember
       are decided in update-check.cjs, so every desktop app answers those questions the same way. This function
       is only what to do with the answer. */
    const r = await updateCheckShared.check({ app, url, manual: !!manual, userAgent: 'aethon-updater' });
    if (r.kind === 'skipped') return { available: false, skipped: true, why: r.why };
    /* A 304 IS THE SAME ANSWER RESTATED. The shared policy remembers the row beside the etag and hands it back
       here, so this is the document this app last read - not an empty feed. Measured 2026-12-23 on Al-Hayat Room
       1.5.77: the app told a person the feed listed no build while the feed named a newer one, because the second
       ask of a launch is answered 304 and nothing was remembered to answer it with. */
    if (r.kind === 'not-modified') {
      const row = r.row || updateCheckShared.rememberedRow(app);
      if (!row || !row.version) {
    identUpdateLog('the feed answered 304 and this machine has no row from it yet, so nothing can be compared');
        return { available: false, current: app.getVersion(), unchanged: true };
      }
    identUpdateLog('the feed answered 304; the row it last gave is ' + row.version);
      if (cmpVer(row.version, app.getVersion()) > 0) {
    identUpdateLog('offering ' + row.version + ' from the remembered row (304); this build is ' + app.getVersion());
        return { available: true, version: row.version, url: row.url, sha256: row.sha256, file: row.file, unchanged: true };
      }
      return { available: false, current: app.getVersion(), latest: row.version, unchanged: true };
    }
    if (r.kind === 'refused') {
      /* A REFUSAL IS NOT A MACHINE WITH NO NETWORK, and a 429 is a quota answer rather than a fault: it is not
         retried, and the next automatic check waits out the cadence window from the refusal. */
      if (r.status === 404) return { available: false, current: app.getVersion(), noRelease: true };
      identUpdateLog('update check: the host refused it with HTTP ' + r.status + (r.status === 429
        ? ' (a quota answer: not retried, and the next automatic check waits)'
        : ' (not offline)'));
      return { available: false, refused: true, status: r.status, error: 'http ' + r.status };
    }
    if (r.kind === 'error') {
      const msg = String(r.message || '');
      if (/ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|timeout/i.test(msg)) {
        identUpdateLog('update check: no network (' + msg + ')');
        return { available: false, offline: true, error: msg };
      }
      identUpdateLog('update check: the answer was not a version document (' + msg + ')');
      return { available: false, badAnswer: true, error: msg };
    }
    let j;
    try {
      j = JSON.parse(r.body);
    } catch (e) {
      const msg = String((e && e.message) || e);
      identUpdateLog('update check: the answer was not a version document (' + msg + ')');
      return { available: false, badAnswer: true, error: msg };
    }
    identUpdateLog('feed ' + url + ' lists ' + (j && j.version ? j.version : 'nothing') + '; this build is ' + app.getVersion());
    if (!j || !j.version) return { available: false, current: app.getVersion(), noRelease: true };
    if (cmpVer(j.version, app.getVersion()) > 0) {
      identUpdateLog('offering ' + j.version + ' (Update now / Later, in the app); this build is ' + app.getVersion());
      return { available: true, version: j.version, url: j.url, sha256: j.sha256, file: j.file };
    }
    return { available: false, current: app.getVersion(), latest: j.version };
  }

/* ONE ATTEMPT. A refusal used to be retried three times here, so during a quota outage every device spent three
   requests to be told no again - the fleet amplifying the outage it was in. The shared policy retries a network
   error or a 5xx and never a 429. */
async function updateCheck(opts) {
  return updateCheckOnce(!!(opts && opts.manual));
}

  const send = (pct) => {
    try {
      const v = getView();
      if (v && v.webContents && !v.webContents.isDestroyed()) v.webContents.send('update:progress', { pct });
    } catch (e) {}
  };

  // The console page runs under a strict CSP (nonce + strict-dynamic), so the update card is
  // injected from the main process rather than loaded with a <script> tag in the page.
  const cardJs = (() => { try { return fs.readFileSync(path.join(__dirname, 'public', 'ota.js'), 'utf8'); } catch (e) { return ''; } })();
  const injectCard = () => {
    try {
      const v = getView();
      if (!v || !v.webContents || v.webContents.isDestroyed() || !cardJs) return;
      v.webContents.executeJavaScript(cardJs, true).catch(() => {});
    } catch (e) {}
  };
  const watchCard = () => {
    try {
      const v = getView();
      if (!v || !v.webContents) return;
      v.webContents.on('did-finish-load', injectCard);
      if (!v.webContents.isLoading()) injectCard();
    } catch (e) {}
  };
  if (app.isReady()) watchCard(); else app.whenReady().then(watchCard);

  ipcMain.handle('update:check', (_e, opts) => updateCheck(opts));

  ipcMain.handle('update:apply', async () => {
    /* THE PRESS IS RECORDED BEFORE ANYTHING ELSE HAPPENS. Measured 2026-12-23 on the 2.2.85 -> 2.2.86 proof
       (run 51275573207): a person pressed Update now, the app exited inside a second, and the log's last line
       was the offer it had printed minutes earlier - so nobody could say whether the press reached this
       handler, whether the download started, or whether the app died on the way in. Everything below this
       line is now a stage in the log, in the order it happens, and the return value says which stage ended
       it. A press that produces no line at all is a press that never arrived, which is a different bug from
       one that arrived and failed, and the file has to be able to tell them apart. */
    identUpdateLog('apply: the page asked for an update');
    let info;
    try {
      info = await updateCheck({ manual: true });
    } catch (e) {
      const m = String((e && e.message) || e);
      identUpdateLog('apply: the check before the download failed: ' + m);
      return { ok: false, reason: 'check failed: ' + m };
    }
    identUpdateLog('apply: the check answered ' + JSON.stringify({ available: !!info.available, version: info.version || '', file: info.file || '' }));
    if (!info.available) { identUpdateLog('apply: nothing to install, so the press ended here'); return { ok: false, reason: 'none' }; }
    const name = (info.file || 'aethon-update').replace(/[^\w.\-]/g, '_');
    const dest = path.join(app.getPath('temp'), name);
    try {
      send(0);
      identUpdateLog('downloading ' + info.url + ' to ' + dest);
      await downloadFile(info.url, dest, send);
      let dsize = 0;
      try { dsize = fs.statSync(dest).size; } catch (e) {}
      identUpdateLog('downloaded ' + dsize + ' bytes');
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
          identUpdateLog('the downloaded bytes are not the bytes the feed named (got ' + got + ', expected ' + want + '). Nothing was installed.');
          try { fs.unlinkSync(dest); } catch (e) {}
          return { ok: false, reason: 'checksum' };
        }
        if (want) identUpdateLog('sha256 matches ' + want + ' (' + name + ', ' + fs.statSync(dest).size + ' bytes)');
        else identUpdateLog('the feed named a sha256 url but it could not be read, so the bytes were not checked');
      } else {
        identUpdateLog('the feed row carries no sha256, so the bytes were not checked');
      }
      if (process.platform === 'win32') {
        /* /S --updated, not /S alone and not an empty argument list. /S is what stops the NSIS installer
           opening its own window and waiting for a person: on run 50755988683 IDENT downloaded 2.2.70,
           matched its sha256, handed it over - and was still 2.2.69 ten minutes later, because nothing ever
           pressed the installer. --updated is the other half: it is the flag electron-builder's installer
           passes to the build it just installed so the app knows it was updated rather than started fresh,
           and a shell that omits it installs a build that cannot tell. FORGE carried the same omission and
           was fixed in forge-desk-src/main.js on 2026-12-21; this is the same one-line change in the other
           shell that had it, not a second idea. */
        /* AND THE THIRD PART, WHICH IDENT WAS MISSING: the app has to be gone before the installer touches the
           install. The spawn above hands the installer over and quits 1.2 s later, so the installer starts
           replacing an install whose own exe is still running. That is FORGE 1.0.54 exactly, and on FORGE it
           removed the app and installed nothing - twice, on two from-builds (runs 50868080860 and 50885265809),
           with the temp installer still on disk and no installer process left to blame. A person who pressed
           Update now lost the app.
           The shared handoff (tools/desktop/shared/apply-update.cjs, copied here verbatim and held
           byte-identical by tools/ci/check-installer-spawns.mjs) pings 127.0.0.1 five times so this process
           exits and releases its exe, runs the installer with /wait and /S, writes the installer's exit code
           down beside it, then starts the app again itself. */
        try {
          identUpdateLog('handing the install to the shared handoff: ' + dest);
          applyWindowsUpdate({
            installerPath: dest,
            appPath: process.execPath,
            log: (m) => { try { identUpdateLog(m); } catch (e) {} },
          });
          identUpdateLog('the handoff is running; this process quits in 600 ms');
          setTimeout(() => app.quit(), 600);
          return { ok: true, restarting: true };
        } catch (e) {
          const m = String((e && e.message) || e);
          identUpdateLog('FAILED to hand the install over: ' + m);
          return { ok: false, reason: 'could not start the installer: ' + m };
        }
      }
      if (process.platform === 'linux' && process.env.APPIMAGE) {
        const cur = process.env.APPIMAGE;
        const tmp = cur + '.new';
        fs.copyFileSync(dest, tmp);
        fs.chmodSync(tmp, 0o755);
        fs.renameSync(tmp, cur);
        spawn(cur, [], { detached: true, stdio: 'ignore' }).unref();
        setTimeout(() => app.quit(), 800);
        return { ok: true, restarting: true };
      }
      await shell.openPath(dest);
      return { ok: true, manual: true };
    } catch (e) {
      const m = String((e && e.message) || e);
      identUpdateLog('apply: FAILED at the download stage: ' + m);
      return { ok: false, reason: m };
    }
  });
}

function logStartup(version, platform) {
  identUpdateLog('start ' + ((app && typeof app.getName === 'function' && app.getName()) || 'DATUM') + ' ' + version + ' build ' + (process.env.BUILD_ID || 'unlabelled') + ' on ' + platform);
}

/* The shell's own exits, recorded by the same log as the updater's: one file answers 'what happened' without
   asking a person to reconstruct it from three consoles. */
function noteQuit(why) { try { identUpdateLog('quit: ' + why); } catch (e) {} }

module.exports = { install, updateOs, cmpVer, logStartup, noteQuit };
