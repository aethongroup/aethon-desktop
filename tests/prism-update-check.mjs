#!/usr/bin/env node
/* The desktop app's update check must ask a host that answers.
 *
 * Why this exists: main.js named datum-dl.aethongroup.workers.dev, which answers 404 to every product,
 * so the app's own check read a 404 and told the user "no release for this OS" - the update path was
 * dead in every shipped desktop build while looking perfectly healthy in the source. A host name that
 * resolves is not the test; a 200 carrying a version number, read through the app's own handler, is.
 *
 * Run: node tests/prism-update-check.mjs [main.js path]
 */
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, readdirSync, copyFileSync, statSync, existsSync } from 'node:fs';
import Module, { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';

const MAIN = process.argv[2] || 'prism/desk-src/main.js';
const require = createRequire(import.meta.url);
let bad = 0;
// Two asks, two kinds of answer. `answered` holds the ones the host actually answered; `declined` holds the
// ones the app refused out of its own cooldown. Only a run with nothing in `answered` has measured nothing.
const answered = [];
const declined = [];
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { console.error('FAIL ' + m); bad++; };

const src = readFileSync(MAIN, 'utf8');

/* 1. The feed host, named in the source. Both hosts exist as DNS names, so the name alone proves
 *    nothing - but the Worker host is the one that answers 429 once the account's daily allowance is
 *    spent, and an update check that dies with the download routes is the defect this file exists for.
 *    The feed is a static file on Pages, so that is the host the app must ask. */
const host = (src.match(/const UPDATE_BASE = '([^']+)'/) || [])[1] || '';
if (!host) fail(`${MAIN} has no literal UPDATE_BASE`);
else if (/aethon-dl\.aethongroup\.workers\.dev/.test(host)) fail(`UPDATE_BASE names the Worker host ${host}, which spends the account's Worker allowance and answers 429 when it is spent`);
else ok(`UPDATE_BASE is ${host}`);

/* 2. Every OS key the app computes must answer 200 with a version on that host. */
const osKeys = ['linux', 'linux-deb', 'windows', 'mac', 'mac-intel'];
const seen = {};
for (const os of osKeys) {
  try {
    const r = await fetch(`${host}/version/prism/${os}`, { redirect: 'follow' });
    if (r.status !== 200) { fail(`${host}/version/prism/${os} answered ${r.status}, so the app would read no release for ${os}`); continue; }
    const j = await r.json();
    if (!j || !j.version) { fail(`${host}/version/prism/${os} answered 200 with no version field: ${JSON.stringify(j).slice(0, 120)}`); continue; }
    seen[os] = j.version;
    ok(`${os}: ${j.version} (${j.tag || 'no tag'}, ${j.file || 'no file'})`);
  } catch (e) {
    fail(`${host}/version/prism/${os} could not be read: ${e.message}`);
  }
}

/* 3. The app's own handler, not a copy of its logic. main.js is loaded with a stub electron so the
 *    handler it registers is the one a renderer would call. */
const dir = mkdtempSync(join(tmpdir(), 'prism-upd-'));
/* main.js is not self-contained: it requires its siblings (drive-auth and friends), and a source
 * checkout also has a real electron in its own node_modules that would win over the stub. Copy the
 * module files into a clean dir so the stub is the electron it gets, and its siblings resolve. */
const srcDir = dirname(resolve(MAIN));
const appDir = join(dir, 'app');
mkdirSync(appDir, { recursive: true });
for (const f of readdirSync(srcDir)) {
  const from = join(srcDir, f);
  /* .cjs was not in this pattern, so the copy silently left out the one shared module main.js requires
   * as './updatelog.cjs' and the app failed to load in a directory the file had never reached. Measured
   * 2026-12-13: PRISM 1.0.124's prepare step failed twice on it - once with the file missing from the
   * tree, once with the file present and this copy still skipping it. The message blamed main.js. */
  if (!/\.((c|m)?js|json)$/.test(f) || !statSync(from).isFile()) continue;
  copyFileSync(from, join(appDir, f));
}
/* And the copy has to be checked against what main.js asks for, because a copier that misses a file is
 * invisible until the app cannot load: name the file here instead of letting require() blame the app. */
const wanted = [...readFileSync(join(appDir, 'main.js'), 'utf8').matchAll(/require\(\s*['"](\.\/[^'"]+)['"]\s*\)/g)]
  .map((m) => m[1].replace(/^\.\//, ''));
/* Node's own resolution, and only the names this copier is supposed to satisfy: a nested path is not
 * copied flat and is not what broke here. drive-auth resolves as drive-auth.js. */
const resolvesIn = (f) => [f, `${f}.js`, `${f}.cjs`, `${f}.mjs`, `${f}.json`, join(f, 'index.js')].some((c) => existsSync(join(appDir, c)));
const leftOut = wanted.filter((f) => !f.includes('/') && !resolvesIn(f));
if (leftOut.length) {
  fail(`the stub copy left out ${leftOut.length} file(s) main.js requires: ${leftOut.join(', ')}. That is a defect in this test's copier, not in main.js.`);
}
mkdirSync(join(dir, 'node_modules', 'electron'), { recursive: true });
writeFileSync(join(dir, 'node_modules', 'electron', 'package.json'), '{"name":"electron","version":"0.0.0-stub","main":"index.js"}');
writeFileSync(join(dir, 'node_modules', 'electron', 'index.js'), `
const noop = () => noopObj;
const noopObj = new Proxy(function () {}, { get: (t, p) => (p === 'then' ? undefined : (p in t ? t[p] : noop)), apply: () => undefined });
class BW { constructor(o) { this.opts = o; this.webContents = new Proxy({}, { get: (t, p) => (p in t ? t[p] : noop) }); } loadURL() { return Promise.resolve(); } loadFile() { return Promise.resolve(); } once() {} on() {} show() {} maximize() {} setMenu() {} isMaximized() { return false; } isFullScreen() { return false; } setFullScreen() {} destroy() {} focus() {} }
const handlers = {};
const version = () => (globalThis.__STUB_APP_VERSION || '1.0.98');
const app = { getVersion: version, isPackaged: false, whenReady: () => Promise.resolve(), on() {}, once() {}, quit() {}, requestSingleInstanceLock: () => true, getPath: () => require('os').tmpdir(), setAppUserModelId() {}, getName: () => 'PRISM', setName() {}, setAboutPanelOptions() {}, isDefaultProtocolClient: () => true, setAsDefaultProtocolClient() {}, focus() {}, getAppPath: () => process.cwd(), isReady: () => true, /* THE STUB NEEDS THE COMMAND LINE. Measured 2026-12-27, prism-build-desktop run 52117276275 at prepare: "FAIL main.js could not be loaded with a stub electron: Cannot read properties of undefined (reading 'appendSwitch')". main.js calls app.commandLine.appendSwitch before it does anything else, which is a real Electron API this stub did not model - the app is not wrong and the check is not wrong, the stub was incomplete. Both calls it can make are here, as no-ops: this stub exists to load main.js outside Electron, not to model the switches it sets. */ commandLine: { appendSwitch() {}, appendArgument() {}, hasSwitch: () => false, getSwitchValue: () => '' } };
module.exports = { app, BrowserWindow: BW, Menu: { buildFromTemplate: () => ({ popup() {} }), setApplicationMenu() {} }, session: { defaultSession: noopObj }, desktopCapturer: { getSources: async () => [] }, systemPreferences: { getMediaAccessStatus: () => 'granted', askForMediaAccess: async () => true }, ipcMain: new Proxy({ handle: (c, f) => { handlers[c] = f; }, on: (c, f) => { handlers[c] = f; } }, { get: (t, p) => (p in t ? t[p] : (p === 'then' ? undefined : () => {})) }), shell: { openExternal: async () => {}, showItemInFolder() {}, openPath: async () => '' }, dialog: { showOpenDialog: async () => ({ canceled: true }), showSaveDialog: async () => ({ canceled: true }), showMessageBox: async () => ({ response: 0 }) }, net: { fetch: async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '' }) }, protocol: { registerSchemesAsPrivileged() {}, handle() {} }, __handlers: handlers };
`);
process.env.NODE_PATH = join(dir, 'node_modules');
Module._initPaths();

let electron;
try {
  require(join(appDir, 'main.js'));
  electron = require('electron');
} catch (e) {
  fail(`main.js could not be loaded with a stub electron: ${e.message}`);
}
if (electron) {
  const check = electron.__handlers && electron.__handlers['update:check'];
  if (typeof check !== 'function') fail('main.js registers no update:check handler, so the app has no update path');
  else {
    const r = await check();
    if (r && r.skipped === true) {
      // A CHECK THE APP DECLINED TO MAKE IS NOT A PRODUCT FAILURE, AND IT IS NOT A PASS EITHER. The app
      // answers {"available":false,"skipped":true,"why":"checked-recently"} when its own startup check has
      // already run inside the cooldown. ident's lane learned this on run 51238320189 and its judgement is
      // the one taken here: a skip is its own outcome, nothing is judged from it, and the verdict at the
      // bottom turns red only when NEITHER ask got an answer from the host.
      declined.push(`the plain ask was declined by the app (${r.why || 'no reason given'})`);
      console.log(`skip update:check was declined by the app (${r.why || 'no reason given'}), so this ask measured nothing`);
    }
    else if (r && r.offline) fail(`update:check reported offline: ${r.error}`);
    else if (r && r.noRelease) fail('update:check read no release from the live host, which is what a dead host looks like');
    else if (r && r.latest) { answered.push('the plain ask read latest ' + r.latest); ok(`update:check against a newer app reads latest ${r.latest} from the live host`); }
    else if (r && r.available) { answered.push('the plain ask offers ' + r.version); ok(`update:check offers ${r.version} (${r.file})`); }
    else fail(`update:check returned something with no version in it: ${JSON.stringify(r)}`);
  }
}

/* 4. The offered branch: an app older than the published build must be handed a version, a file and a hash.
 *    Same handler, same page of code: only the version the app reports changes. */
if (electron && electron.__handlers && electron.__handlers['update:check']) {
  globalThis.__STUB_APP_VERSION = '0.0.1';
  const r = await electron.__handlers['update:check']();
  if (r && r.skipped === true) {
    // The same cooldown from the other side: this ask comes second, so the app answers it out of the state
    // the first ask set. Run 51556705969 read that as "an older install was not offered the update" and
    // stopped the whole PRISM 1.0.156 desktop cut in prepare, before a platform job started, while the ask
    // above had just printed the offer it said was missing.
    declined.push(`the older-install ask was declined by the app (${r.why || 'no reason given'})`);
    console.log(`skip the older-install ask was declined by the app (${r.why || 'no reason given'}), so this ask measured nothing`);
  }
  else if (r && r.available && r.version && r.url && r.sha256) { answered.push('an older install is offered ' + r.version); ok(`an older install is offered ${r.version} with a url and sha256`); }
  else fail(`an older install was not offered the update: ${JSON.stringify(r)}`);
}

// AT LEAST ONE ASK HAS TO HAVE REACHED THE HOST. A run where both were declined measured nothing about the
// feed, and "the app declined both questions" must never read as green - a host that does not answer looks
// exactly like nothing newer, which is the shape this file's header already calls out.
if (!bad && answered.length === 0) {
  fail(`no ask reached the host: ${declined.join('; ') || 'both asks returned nothing'}`);
}
if (declined.length) console.log(`note ${declined.length} ask(s) were declined by the app's own cooldown and measured nothing; ${answered.length} ask(s) reached the host`);
console.log(bad ? `VERDICT FAIL [prism update check] ${bad} problem(s)` : 'VERDICT PASS [prism update check]');
process.exit(bad ? 1 : 0);
