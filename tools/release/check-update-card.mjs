#!/usr/bin/env node
/* The desktop update card answers correctly today.
 *
 * The card in About (cortex/site-src/src/apps/about.js) is only a renderer: every word it shows comes from
 * window.aethonDesktop.updateCheck(), which is cortex/desk-src/updater.cjs. Nothing in the pipeline ran that
 * function, so "the card exists and reads the feed" was a claim nobody had tested. This runs the real
 * updateCheck against the live route and asserts the four answers a person can see:
 *
 *   older installed  -> available, naming the feed's version, with a url, a sha256 and a file
 *   same installed   -> not available, and it names the feed's version as latest
 *   newer installed  -> not available (an offer cannot go backwards)
 *   production host  -> a shipped build asks datum-dl.pages.dev, and AETHON_UPDATE_BASE cannot repoint it
 *
 * Usage: node tools/release/check-update-card.mjs [--os windows,linux,linux-deb,mac,mac-intel]
 * Exit: 0 every case held, 1 a case failed, 3 nothing could be measured.
 */
import { createRequire } from 'node:module';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const UPDATER = path.join(root, 'cortex', 'desk-src', 'updater.cjs');
const PROD = 'https://datum-dl.pages.dev';

const args = process.argv.slice(2);
const osArg = (args.find((a) => a.startsWith('--os=')) || '').split('=')[1];
const OSES = (osArg ? osArg.split(',') : ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel']).filter(Boolean);

let fails = 0;
const ok = (m) => console.log('PASS: ' + m);
const bad = (m) => { console.log('FAIL: ' + m); fails++; };

/* updater.cjs requires electron for two things: shell.openPath (install only) and app.isPackaged (to refuse a
   repointed base in a shipped build). Stubbing it is what lets this run without a display, and the stub is
   deliberately packaged=true so the refusal path is the one a shipped app takes. */
const stub = { shell: { openPath: () => {} }, app: { isPackaged: true, getVersion: () => '0.0.0' } };
const load = Module._load;
Module._load = function (request, ...rest) { return request === 'electron' ? stub : load.call(this, request, ...rest); };
/* The shell provides electron and nothing else: no global `app`. Requiring the module the way main.js does
   is therefore the first assertion, and it is the one that decides whether the card can work at all. */
const require_ = createRequire(UPDATER);
let updater;
try {
  updater = require_(UPDATER);
} catch (e) {
  const where = (String(e && e.stack || '').split('\n')[1] || '').trim();
  bad('the updater module does not load the way the shell loads it (' + (e && e.message) + ' ' + where + '), so installUpdater never runs, the update:check handler is never registered, and the card Check button can only fail');
  /* The load failure is the finding, but the answers are worth measuring anyway: they say whether the data
     path behind the card is right, which is the difference between "one line is missing" and "the feature was
     never finished". Supplying the global the shell does not supply is the only way to reach the rest. */
  globalThis.app = stub.app;
  try { updater = require_(UPDATER); } catch (e2) {
    console.log('CANNOT MEASURE: even with a global app the module would not load (' + (e2 && e2.message) + ')');
    process.exit(1);
  }
  console.log('  (measured the answers anyway, with the global app the shell does not provide)');
}

/* The base a shipped build asks. */
const before = process.env.AETHON_UPDATE_BASE;
delete process.env.AETHON_UPDATE_BASE;
const base = updater.updateBase();
if (base === PROD) ok('with no override, the updater asks ' + PROD);
else bad('the updater asks ' + base + ' instead of ' + PROD + ', so a shipped card would read a host that is not the download service');

process.env.AETHON_UPDATE_BASE = 'https://update-proof.invalid';
const repointed = updater.updateBase();
if (repointed === PROD) ok('a packaged build cannot be repointed by AETHON_UPDATE_BASE (still ' + PROD + ')');
else bad('AETHON_UPDATE_BASE moved a packaged build to ' + repointed + ', so an environment variable can repoint a shipped updater');
if (before === undefined) delete process.env.AETHON_UPDATE_BASE; else process.env.AETHON_UPDATE_BASE = before;

const cmp = updater.cmpVer;
const bump = (v, n) => { const p = String(v).split('.').map((x) => parseInt(x, 10) || 0); p[2] = (p[2] || 0) + n; return p.join('.'); };
const fakeApp = (version) => ({ getVersion: () => version });

let measured = 0;
for (const os of OSES) {
  process.env.AETHON_UPDATE_OS = os;
  const res = await fetch(PROD + '/version/cortex/' + os, { headers: { 'user-agent': 'aethon-updater' } }).catch((e) => null);
  if (!res || !res.ok) { console.log('NOT MEASURED ' + os + ': the route answered ' + (res ? res.status : 'nothing')); continue; }
  const feed = await res.json();
  if (!feed || !feed.version) { console.log('NOT MEASURED ' + os + ': the route carries no version'); continue; }
  measured++;

  const older = await updater.updateCheck(fakeApp(bump(feed.version, -1)));
  if (older && older.available === true && older.version === feed.version && older.url && older.sha256 && older.file) {
    ok(os + ': an older install is offered ' + feed.version + ' with a url, a sha256 and a file');
  } else {
    bad(os + ': an older install got ' + JSON.stringify(older) + ' where the card should offer ' + feed.version + ' with a url, sha256 and file');
  }

  const same = await updater.updateCheck(fakeApp(feed.version));
  if (same && same.available === false && same.latest === feed.version) {
    ok(os + ': an install on ' + feed.version + ' is told it is the latest');
  } else {
    bad(os + ': an install on ' + feed.version + ' got ' + JSON.stringify(same) + ' where the card should say it is the latest');
  }

  const newer = await updater.updateCheck(fakeApp(bump(feed.version, 9)));
  if (newer && newer.available === false) ok(os + ': an install newer than the feed is not offered a downgrade');
  else bad(os + ': an install newer than ' + feed.version + ' got ' + JSON.stringify(newer) + ', which reads as a downgrade offer');
}

if (!measured) { console.log('CANNOT MEASURE: no route answered for any of ' + OSES.join(', ')); process.exit(3); }
console.log(fails ? 'FAILED: ' + fails + ' case(s)' : 'the card reads the feed and answers correctly for ' + measured + ' route(s)');
process.exit(fails ? 1 : 0);
