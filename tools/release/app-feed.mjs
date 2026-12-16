#!/usr/bin/env node
/* app-feed.mjs - the update feed an installed Al-Hayat Room app reads, checked before anyone relies on it.
 *
 * The app asks the room host for version.json and installs what it names. A feed that is missing a key, or
 * names a file that is not there, does not produce an error on the phone: the app simply never offers an
 * update, which looks exactly like being up to date. That is why this fails closed and says which key.
 *
 * The keys, and why each one is required:
 *   versionCode  integer, the number Android compares. A string here compares as NaN and the app never updates.
 *   versionName  the version a person reads.
 *   apk          an https URL. http is refused: Android blocks cleartext by default and the download would
 *                fail on the phone with nothing in the feed to explain it.
 *   size         integer bytes, what the shell shows and what it checks the download against.
 *   sha256       64 lowercase hex, the digest the shell verifies before Android is allowed to install.
 *   notes        optional; the page's own notes object is used when it is absent.
 *
 * Usage
 *   node tools/release/app-feed.mjs --file <version.json> [--check-url] [--expect-versioncode N]
 *                                   [--expect-sha256 HEX] [--expect-size N]
 * Exit
 *   0  every key is present, well formed, and (with --check-url) the apk answers HEAD 2xx with a
 *      Content-Length equal to size
 *   1  the feed is wrong, and the line above names the key and what was found
 *   3  could not measure: the file could not be read, or the HEAD could not be made at all
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);
const FILE = arg('file', '');
const CHECK_URL = has('check-url');
const WANT_VC = arg('expect-versioncode', '');
const WANT_SHA = arg('expect-sha256', '');
const WANT_SIZE = arg('expect-size', '');

const fail = (msg) => { console.log('FAIL: ' + msg); process.exitCode = 1; };

if (!FILE) { console.log('COULD-NOT-RUN: no --file given, so no feed was read'); process.exit(3); }
let raw;
try { raw = fs.readFileSync(FILE, 'utf8'); }
catch (e) { console.log('COULD-NOT-RUN: ' + FILE + ' could not be read (' + e.code + '), so this feed was not measured'); process.exit(3); }

let j;
try { j = JSON.parse(raw); }
catch (e) { console.log('FAIL: ' + FILE + ' is not JSON (' + e.message + '), so no app can read it'); process.exit(1); }

const isInt = (v) => typeof v === 'number' && Number.isInteger(v);
if (!isInt(j.versionCode) || j.versionCode <= 0) fail('versionCode is ' + JSON.stringify(j.versionCode) + ', and Android compares an integer greater than zero');
if (typeof j.versionName !== 'string' || !j.versionName.trim()) fail('versionName is ' + JSON.stringify(j.versionName) + ', and a person reads it');
if (!isInt(j.size) || j.size <= 0) fail('size is ' + JSON.stringify(j.size) + ', and it is the byte count the shell checks the download against');
if (typeof j.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(j.sha256)) fail('sha256 is ' + JSON.stringify(j.sha256) + ', and the shell verifies 64 lowercase hex characters before Android installs');
let url = null;
try { url = new URL(String(j.apk)); } catch { /* named below */ }
if (!url) fail('apk is ' + JSON.stringify(j.apk) + ', and it has to be a URL the phone can fetch');
else if (url.protocol !== 'https:' && !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(url.hostname)) fail('apk is ' + url.protocol + ', and Android refuses cleartext downloads, so the phone would fail with nothing in the feed to explain it');
// A loopback URL is exempt from the https rule because no phone can reach it: 127.0.0.1 on the phone is
// the phone. It exists so tools/tests/app-feed.sh can exercise the HEAD and Content-Length checks against
// a local file without a certificate, and a real feed can never carry one.
if (j.notes !== undefined && j.notes !== null && typeof j.notes !== 'string' && typeof j.notes !== 'object') fail('notes is ' + typeof j.notes + ', and it is either absent, a string, or an object of languages');

if (WANT_VC && String(j.versionCode) !== String(WANT_VC)) fail('versionCode is ' + j.versionCode + ' and this run built ' + WANT_VC);
if (WANT_SIZE && String(j.size) !== String(WANT_SIZE)) fail('size is ' + j.size + ' and this run built ' + WANT_SIZE + ' bytes');
if (WANT_SHA && String(j.sha256).toLowerCase() !== String(WANT_SHA).toLowerCase()) fail('sha256 is ' + j.sha256 + ' and this run built ' + WANT_SHA);

if (CHECK_URL && url) {
  let r;
  try {
    r = await fetch(url, { method: 'HEAD', redirect: 'follow' });
  } catch (e) {
    console.log('COULD-NOT-RUN: the HEAD to ' + url + ' could not be made (' + (e && e.message) + '), so whether the phone can fetch this apk was not measured');
    process.exit(3);
  }
  if (r.status < 200 || r.status >= 300) fail('the apk answers HEAD with HTTP ' + r.status + ', so the phone would download an error page');
  const len = r.headers.get('content-length');
  if (len === null) console.log('COULD-NOT-RUN: the apk answered ' + r.status + ' with no Content-Length, so its size was not measured');
  else if (Number(len) !== j.size) fail('the apk answers with Content-Length ' + len + ' while the feed says ' + j.size + ' bytes');
}

if (process.exitCode === 1) process.exit(1);
console.log('PASS: feed names versionCode ' + j.versionCode + ' (' + j.versionName + '), ' + j.size + ' bytes, sha256 ' + String(j.sha256).slice(0, 12) + (CHECK_URL ? ', and the apk answers HEAD' : ''));
