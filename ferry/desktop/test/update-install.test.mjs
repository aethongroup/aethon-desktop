#!/usr/bin/env node
// FERRY's update path: the shell chooses what it installs, and the page cannot name it.
//
// Why this exists (2026-12-23). The published FERRY desktop 0.1.23 could check for updates and could
// never install one: its page called the bridge's installUpdate with a url, a hash and a file name, the
// bridge exposed no such member, and the app's own update row therefore ended in a button that did
// nothing. The feed the page asked was the ANDROID route, on a computer. None of that was visible from
// the app, and the fleet's static affordance check is what caught it.
//
// These cases hold the rule that replaced it: both calls take no arguments, the shell reads its own
// route for its own platform, and the checks that can refuse an install run before the install.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.resolve(here, '..');
const require = createRequire(import.meta.url);
const { platformKey, validateRow, feedUrl } = require(path.join(desktop, 'update-target.js'));
const mainSrc = readFileSync(path.join(desktop, 'main.js'), 'utf8');
const preloadSrc = readFileSync(path.join(desktop, 'preload.js'), 'utf8');
const pageSrc = readFileSync(path.resolve(desktop, '../page/ferry.js'), 'utf8');

const good = Object.freeze({
  version: '0.1.24',
  url: 'https://github.com/aethongroup/aethon-desktop/releases/download/ferry-v0.1.24/FERRY-0.1.24-x64.exe',
  sha256: 'a'.repeat(64),
  file: 'FERRY-0.1.24-x64.exe'
});

test('the route key is the platform this build can replace', () => {
  assert.equal(platformKey('win32'), 'win');
  assert.equal(platformKey('linux', true), 'linux');
  assert.equal(platformKey('linux', false), 'linux-deb');
  assert.equal(platformKey('darwin'), 'mac');
  assert.equal(platformKey('freebsd'), '', 'a platform with no route must produce no route, not a guess');
  assert.equal(feedUrl('https://feed.invalid/version/ferry/', 'win'), 'https://feed.invalid/version/ferry/win');
  assert.equal(feedUrl('https://feed.invalid/version/ferry/', ''), '', 'no route means no url to ask');
});

test('a good row is accepted with the bytes it names', () => {
  const v = validateRow(good, 'win32');
  assert.equal(v.ok, true);
  assert.equal(v.sha256, good.sha256);
  assert.equal(v.url, good.url);
});

test('a row is refused for every reason that would make an install unsafe', () => {
  const cases = [
    [{ ...good, version: '' }, 'no ordered version'],
    [{ ...good, version: 'latest' }, 'no ordered version'],
    [{ ...good, url: 'http://github.com/x.exe' }, 'no https url'],
    [{ ...good, url: 'javascript:alert(1)' }, 'no https url'],
    [{ ...good, sha256: '' }, 'no sha256'],
    [{ ...good, sha256: 'abc123' }, 'no sha256'],
    [{ ...good, file: '../../evil.exe' }, 'safe installer filename'],
    [{ ...good, file: 'CON.exe' }, 'safe installer filename'],
    [{ ...good, file: 'FERRY-0.1.24.apk' }, 'not an installer this shell can run'],
    [null, 'not an object']
  ];
  for (const [row, reason] of cases) {
    const v = validateRow(row, 'win32');
    assert.equal(v.ok, false, 'accepted a row it should have refused: ' + JSON.stringify(row));
    assert.match(v.reason, new RegExp(reason));
  }
});

test('the bridge takes no arguments and exposes both calls', () => {
  assert.match(preloadSrc, /checkUpdate:\s*\(\)\s*=>/, 'checkUpdate still takes an argument, so the page can still name the feed');
  assert.match(preloadSrc, /installUpdate:\s*\(\)\s*=>/, 'installUpdate is missing or takes arguments, so the page can name the bytes');
});

test('the shell reads its own route, not the page\'s', () => {
  assert.match(mainSrc, /'https:\/\/aethon-dl\.aethongroup\.workers\.dev\/version\/ferry\/'/, 'the shell does not carry its own feed base');
  assert.match(mainSrc, /const PLATFORM_KEY = platformKey\(process\.platform/, 'the shell does not choose its route from its own platform');
  assert.doesNotMatch(mainSrc, /version\/ferry\/android/, 'the desktop shell is pointed at the android route');
});

test('both handlers ignore what the page sends', () => {
  assert.match(mainSrc, /ipcMain\.on\('ferry:update', async \(e\) =>/, 'the check handler still takes an argument from the renderer');
  assert.match(mainSrc, /ipcMain\.handle\('ferry:update-install', async \(e\) =>/, 'the install handler still takes an argument from the renderer');
  assert.match(mainSrc, /const row = rowOf\(await askFeed\(true\)\);/, 'the install handler does not force its own read of the feed');
  assert.match(mainSrc, /const r = await askFeed\(false\);/, 'the check path bypasses the cadence, so every launch would cost a request');
});

test('the checks that can refuse an install run before the install', () => {
  const validate = mainSrc.indexOf('const target = validateRow(row, process.platform);');
  const download = mainSrc.indexOf('await downloadInstaller(');
  const compare = mainSrc.indexOf('if (gotSha !== target.sha256)');
  const handoff = mainSrc.indexOf('applyWindowsUpdate(');
  const replace = mainSrc.indexOf('fs.renameSync(tmp, cur);');
  assert.ok(validate > 0 && download > 0 && compare > 0 && handoff > 0 && replace > 0, 'one of the install steps is missing');
  assert.ok(validate < download, 'the row is validated after the download has already been paid for');
  assert.ok(download < compare, 'the hash is compared before the bytes are downloaded');
  assert.ok(compare < handoff, 'the installer is handed over before the hash is compared');
  assert.ok(compare < replace, 'the running AppImage is replaced before the hash is compared');
});

test('the page offers an update only when the bridge can finish one', () => {
  assert.match(pageSrc, /nat\.checkUpdate && nat\.installUpdate/, 'the page offers an update without checking the bridge can install it');
});

test('the desktop branch passes nothing, and the phone branch still passes its row', () => {
  assert.match(pageSrc, /isDesktopShell\(\)\) nat\.checkUpdate\(\);/, 'the desktop check call still carries an argument');
  assert.match(pageSrc, /isDesktopShell\(\)\) nat\.installUpdate\(\);/, 'the desktop install call still carries arguments');
  // The page is one file for two platforms. The phone's bridge downloads and hashes the apk itself,
  // so it is still handed the row; removing that would fix the desktop by breaking the phone.
  assert.match(pageSrc, /nat\.checkUpdate\(FEED_URL\)/, 'the phone lost its route, so its update check would ask nothing');
  assert.match(pageSrc, /nat\.installUpdate\(upd\.info\.url/, 'the phone lost the row it hands its own installer');
  assert.match(pageSrc, /version\/ferry\/android/, 'the phone route is gone from the page');
});
