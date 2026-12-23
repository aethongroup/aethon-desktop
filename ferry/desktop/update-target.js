'use strict';
/* WHICH BUILD A FERRY SHELL INSTALLS, AND WHICH IT REFUSES.
 *
 * Until 2026-12-23 the page named both the feed it checked and, on install, the url, hash and file
 * the shell should fetch. The shipped 0.1.23 desktop could check for updates and could never install
 * one: the bridge had no install call at all, and the page's own call passed four arguments into
 * nothing. A renderer that names the bytes can name any bytes, so the shell was one page away from
 * installing whatever it was told to.
 *
 * The rule now: the renderer asks, the shell decides. This file holds the deciding, with no electron
 * and no network in it, so a test can hand it rows the feed would never send and read the refusal.
 */

/* The route key is the platform this build can actually replace. A .deb install cannot replace
 * itself - the package manager owns the file - so it gets its own key rather than pretending. */
function platformKey(platform, isAppImage) {
  if (platform === 'win32') return 'win';
  if (platform === 'linux') return isAppImage ? 'linux' : 'linux-deb';
  if (platform === 'darwin') return 'mac';
  return '';
}

/* A release asset has a simple basename. A path, a drive letter or a command separator must never
 * reach a file write or a launch. */
const SAFE_FILE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,198}[A-Za-z0-9]$/;
const RESERVED = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]) *(?:\.|$)/i;

function validateRow(row, platform) {
  const why = (reason) => ({ ok: false, reason: reason });
  if (!row || typeof row !== 'object') return why('the feed row is not an object');
  const version = String(row.version || '').trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    return why('the feed row carries no ordered version (' + (version || 'empty') + '), so there is nothing to compare against this build');
  }
  const url = String(row.url || '');
  if (!/^https:\/\//i.test(url)) return why('the feed row names no https url to download');
  const sha256 = String(row.sha256 || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sha256)) {
    return why('the feed row carries no sha256, so the bytes could not be checked - nothing was installed');
  }
  const file = String(row.file || '');
  if (!SAFE_FILE.test(file) || RESERVED.test(file)) return why('the feed row does not name a safe installer filename');
  if (platform === 'win32' && !/\.exe$/i.test(file)) {
    return why('the feed row names ' + file + ' for windows, which is not an installer this shell can run');
  }
  return { ok: true, version: version, url: url, sha256: sha256, file: file };
}

function feedUrl(base, key) {
  if (!key) return '';
  return String(base).replace(/\/+$/, '') + '/' + key;
}

module.exports = { platformKey: platformKey, validateRow: validateRow, feedUrl: feedUrl, SAFE_FILE: SAFE_FILE };
