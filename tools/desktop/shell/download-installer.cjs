'use strict';
// One download for every desktop shell. THIS FILE IS THE SOURCE OF TRUTH.
//
// Why it exists (2026-12-23): the download half of the updater was copied into each shell, and the copies
// disagreed. Measured on proof run 51222139291: Al-Hayat Room 1.5.73 started the 1.5.76 download, the app's own
// log stopped at that line for the ten minutes the proof waited, and the version never moved. The shell it was
// built from had a 60-second socket deadline and a failure path, but that path wrote its reason to console.log -
// which a packaged Windows app has nowhere to put - and to a modal dialog, never to update.log. FORGE's copy
// writes its failures to its log. Same job, two copies, opposite answers about whether a failed download is
// recorded. The handoff had exactly this history and was fixed by becoming one module with a drift check
// (tools/desktop/shared/apply-update.cjs, tools/ci/check-installer-spawns.mjs); this is the same treatment for
// the download.
//
// What it guarantees, and why each one is here:
//   1. A deadline. A socket that says nothing for idleTimeoutMs is destroyed with a message that says how long
//      it waited and what it was waiting for. A person on a bad connection meets this, not an edge case.
//   2. A record. Every outcome - a stop, a wrong hash, a redirect loop - is written through the caller's log
//      before the throw, so the app's own file says what happened even when nobody is watching a console.
//   3. The hash. The file is hashed as it arrives and the digest is returned; a caller that installs without
//      comparing it is a caller that chose to, not one that forgot.
//
// Copies: this file is copied verbatim into each shell directory as download-installer.cjs, because
// electron-builder packs the shell's own directory and a require() that reaches outside it would not be packaged.
// The copies must stay byte-identical.
const fs = require('fs');
const https = require('https');

function downloadInstaller(opts) {
  const url = String((opts && opts.url) || '');
  const dest = String((opts && opts.dest) || '');
  const log = (opts && typeof opts.log === 'function') ? opts.log : () => {};
  const userAgent = (opts && opts.userAgent) || 'aethon-updater';
  const idleTimeoutMs = (opts && opts.idleTimeoutMs) || 60000;
  const maxRedirects = (opts && opts.maxRedirects) || 5;
  if (!/^https:\/\//i.test(url)) throw new Error('the updater was handed no https url to download');
  if (!dest) throw new Error('the updater was handed no destination for the download');
  const startedAt = Date.now();

  const attempt = (target, hops) => new Promise((resolve, reject) => {
    const req = https.get(target, { timeout: idleTimeoutMs, headers: { 'user-agent': userAgent } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < maxRedirects) {
        res.resume();
        resolve(attempt(new URL(res.headers.location, target).toString(), hops + 1));
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error('HTTP ' + res.statusCode + ' from ' + target)); return; }
      const out = fs.createWriteStream(dest);
      const hash = require('crypto').createHash('sha256');
      let bytes = 0;
      res.on('data', (c) => { bytes += c.length; hash.update(c); });
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve({ sha256: hash.digest('hex'), bytes, url: target })));
      out.on('error', reject);
      res.on('error', reject);
    });
    // The deadline is silence, not total time: a slow link that keeps delivering is making progress and must not
    // be killed. What this stops is the case nobody can see - a socket that stops saying anything at all.
    req.on('timeout', () => {
      const waited = Math.round((Date.now() - startedAt) / 1000);
      req.destroy(new Error('the download stopped after ' + waited + 's: nothing arrived from ' + target + ' for ' + Math.round(idleTimeoutMs / 1000) + 's'));
    });
    req.on('error', reject);
  });

  return attempt(url, 0).catch((e) => {
    const waited = Math.round((Date.now() - startedAt) / 1000);
    const said = (e && e.message) || String(e);
    // Written before the throw, so the record exists whatever the caller does with the error.
    log('the download stopped after ' + waited + 's without a file: ' + url + ' - ' + said);
    const err = new Error(said);
    err.waitedSeconds = waited;
    throw err;
  });
}

module.exports = { downloadInstaller };
