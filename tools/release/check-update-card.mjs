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
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const UPDATER = path.join(root, 'cortex', 'desk-src', 'updater.cjs');
const PROD = 'https://datum-dl.pages.dev';

const args = process.argv.slice(2);
const osArg = (args.find((a) => a.startsWith('--os=')) || '').split('=')[1];
const OSES = (osArg ? osArg.split(',') : ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel']).filter(Boolean);

let fails = 0;
const ok = (m) => console.log('PASS: ' + m);
const bad = (m) => { console.log('FAIL: the card ' + m); fails++; };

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
  /* Nothing is supplied here on purpose. An earlier version of this gate set a global `app` so the five routes
     could still be measured while the module did not load, which made the gate pass on a broken product and
     would have kept passing through any regression: a proof that repairs what it measures proves nothing. The
     load is the first assertion, and when it fails the answers are not measured at all - they are unknown, and
     this says so. */
  console.log('NOT MEASURED: the five routes were not checked, because the module that answers them does not load');
  process.exit(1);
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

/* The three questions the card has to answer for one route. They are a function so the cases below can ask
   them of a feed they wrote: a gate whose questions can only be asked of the live feed has no fixture that can
   fail, which is how this file carried three refusals and no case for any of them. */
async function judgeRoute(os, feed, updater, ok, bad) {
  const bump = (v, n) => { const p = String(v).split('.').map((x) => parseInt(x, 10) || 0); p[2] = (p[2] || 0) + n; return p.join('.'); };
  const fakeApp = (version) => ({ getVersion: () => version });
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

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const { spawnSync } = await import('node:child_process');
  const cases = [];
  const st_ok = (name, pass, detail) => { cases.push(pass); console.log((pass ? 'ok   ' : 'not ok ') + name + (detail ? ' - ' + detail : '')); };
  const FEED = { version: '5.87.2', url: 'https://example.invalid/x.dmg', sha256: 'abc', file: 'x.dmg' };
  const good = { updateCheck: async (app) => {
    const v = app.getVersion();
    if (v === FEED.version) return { available: false, latest: FEED.version };
    const p = v.split('.').map(Number); const f = FEED.version.split('.').map(Number);
    const older = p[0] < f[0] || (p[0] === f[0] && (p[1] < f[1] || (p[1] === f[1] && p[2] < f[2])));
    return older ? { available: true, version: FEED.version, url: FEED.url, sha256: FEED.sha256, file: FEED.file } : { available: false };
  } };
  let okN = 0, badN = 0;
  const ok = () => { okN++; }, bad = () => { badN++; };
  await judgeRoute('fixture', FEED, good, ok, bad);
  st_ok('a correct card answers all three questions about a feed', okN === 3 && badN === 0, okN + ' ok, ' + badN + ' refused');

  okN = 0; badN = 0;
  const blind = { updateCheck: async () => ({ available: false }) };
  await judgeRoute('fixture', FEED, blind, ok, bad);
  /* Two refusals, not one: a card that offers nothing also fails to say "you are on the latest", and the first
     version of this case expected one. The fixture was right and the assertion was wrong - which is the reason
     the case is written down rather than reasoned about. */
  st_ok('a card that never offers an update is refused on both questions it answers', badN === 2, badN + ' refused');

  okN = 0; badN = 0;
  const downgrader = { updateCheck: async (app) => (app.getVersion() === FEED.version ? { available: false, latest: FEED.version } : { available: true, version: FEED.version, url: FEED.url, sha256: FEED.sha256, file: FEED.file }) };
  await judgeRoute('fixture', FEED, downgrader, ok, bad);
  st_ok('a card that offers a downgrade to an install newer than the feed is refused', badN === 1, badN + ' refused');

  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--os=no-such-route'], { encoding: 'utf8' });
  st_ok('a run where no route answers cannot be measured', r.status === 3 && /no route answered for any of/.test(r.stdout), 'exit ' + r.status);

  const failed = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--self-test-bad-case'], { encoding: 'utf8' });
  st_ok('a failing case ends the run as FAILED and exits 1', failed.status === 1 && /FAIL: the card /.test(failed.stdout) && /FAILED: 1 case\(s\)/.test(failed.stdout), 'exit ' + failed.status);

  const bad_ = cases.filter((c) => !c).length;
  console.log('self-test: ' + (cases.length - bad_) + ' of ' + cases.length + ' case(s) passed');
  process.exit(bad_ ? 1 : 0);
}

if (process.argv.includes('--self-test-bad-case')) {
  /* One route, a feed the card cannot satisfy, and the verdict the run has to reach. This is the only way to see
     the FAILED refusal without the live feed, and a refusal nobody has watched fire is a refusal that may not work. */
  bad('self-test: an older install got nothing where the card should offer a version with a url, sha256 and file');
  console.log(fails ? 'FAILED: ' + fails + ' case(s)' : 'the card reads the feed and answers correctly');
  process.exit(fails ? 1 : 0);
}

let measured = 0;
for (const os of OSES) {
  process.env.AETHON_UPDATE_OS = os;
  const res = await fetch(PROD + '/version/cortex/' + os, { headers: { 'user-agent': 'aethon-updater' } }).catch((e) => null);
  if (!res || !res.ok) { console.log('NOT MEASURED ' + os + ': the route answered ' + (res ? res.status : 'nothing')); continue; }
  const feed = await res.json();
  if (!feed || !feed.version) { console.log('NOT MEASURED ' + os + ': the route carries no version'); continue; }
  measured++;
  await judgeRoute(os, feed, updater, ok, bad);
}

if (!measured) { console.log('CANNOT MEASURE: no route answered for any of ' + OSES.join(', ')); process.exit(3); }
console.log(fails ? 'FAILED: ' + fails + ' case(s)' : 'the card reads the feed and answers correctly for ' + measured + ' route(s)');
process.exit(fails ? 1 : 0);
