/* qa/updater-e2e.js - does LUCID offer itself an update, against the route an installed app asks.

   lucid-updater-live.yml has required this file since it was written and the file was never in the
   tree (`git log --all -- qa/updater-e2e.js` is empty), so the only test that could answer "does it
   update itself" has never been able to run: run 48773880839 died on its own check with "the payload
   carries no shell or no updater harness". This is that harness.

   It runs the app's real main process and the real IPC handlers - no reimplementation of the updater,
   because a harness that reimplements the thing under test proves the harness. It is handed the version
   it must believe it is (LUCID_TEST_VERSION) and asserts what the updater then says:

     route newer than the build under test  -> status available, a version and a url to fetch
     route equal to the build under test    -> status current, nothing offered
     anything else                          -> a failure that prints the values it compared

   Exit 0 passed, 1 failed, 3 could not run (no display, no window, no answer). */
const { app, BrowserWindow } = require('electron');

const UNDER_TEST = String(process.env.LUCID_TEST_VERSION || '').trim();
if (!UNDER_TEST) {
  console.error('COULD-NOT-RUN: LUCID_TEST_VERSION is not set, so there is no build to test and nothing to compare the route against');
  process.exit(3);
}

/* The updater compares the route against app.getVersion(). A payload is not installed, so its
   package.json carries whatever version it was packed at; the version under test is declared by the
   caller and applied here, before the app's own main is loaded. */
app.getVersion = () => UNDER_TEST;
/* The host the app under test updates from is named by whoever runs the harness. It used to default to the
 * production downloads host, so a run that forgot to name one tested production and reported the result as
 * this harness's - a plausible host standing in for an answer nobody gave. */
if (!process.env.LUCID_UPDATE_BASE) {
  console.error('COULD-NOT-RUN: LUCID_UPDATE_BASE names no update host, so what this harness measured was not the thing it was asked about');
  process.exit(3);
}

const verParts = (v) => String(v || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
const verNewer = (a, b) => { const x = verParts(a), y = verParts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const p = x[i] || 0, q = y[i] || 0; if (p !== q) return p > q; } return false; };

require('../main.js');

const done = (code) => { try { app.exit(code); } catch (e) { process.exit(code); } };

app.whenReady().then(async () => {
  let win = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) {
    win = BrowserWindow.getAllWindows().find((w) => w && !w.isDestroyed());
    if (win) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!win) {
    console.error('COULD-NOT-RUN: the app opened no window in 20 s, so the updater was never asked anything');
    return done(3);
  }

  let out;
  try {
    const probe = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: true, contextIsolation: false } });
    await probe.loadURL('data:text/html,<html><body>updater probe</body></html>');
    out = await probe.webContents.executeJavaScript(`(async () => {
      const { ipcRenderer } = require('electron');
      const checked = await ipcRenderer.invoke('lucid:update:check');
      const now = await ipcRenderer.invoke('lucid:update:state');
      return { checked, now };
    })()`);
  } catch (e) {
    console.error('COULD-NOT-RUN: the probe could not ask the app for an update: ' + String((e && e.message) || e));
    return done(3);
  }

  const got = (out && out.checked) || {};
  const now = (out && out.now) || {};
  /* The labels are the workflow's contract: it reads "app version under test", "live route offers",
     "route version=" and the first "status=" token out of this log, so they are printed in that shape
     rather than as prose the step would have to parse by luck. */
  console.log('app version under test ' + UNDER_TEST + ' against ' + process.env.LUCID_UPDATE_BASE);
  console.log('route version=' + String(got.version) + ' status=' + String(got.status));
  console.log('state handler says: status=' + String(now.status) + ' version=' + String(now.version));
  if (got.status === 'available' && got.version) console.log('live route offers ' + got.version + ' url=' + String(got.url));

  if (got.status === 'unknown' || got.errorKind) {
    console.error('FAIL: the updater could not read the route: kind=' + String(got.errorKind) + ' error=' + String(got.error));
    console.error('      "could not check" is not "you are current", so this is not a pass.');
    return done(1);
  }
  if (!got.version) {
    console.error('FAIL: the route answer carried no version, so nothing was compared (status=' + String(got.status) + ')');
    return done(1);
  }

  const newer = verNewer(got.version, UNDER_TEST);
  if (newer) {
    if (got.status !== 'available' || !got.url) {
      console.error('FAIL: the route offers ' + got.version + ', newer than ' + UNDER_TEST + ', but the updater said status=' + got.status + ' url=' + String(got.url));
      return done(1);
    }
    console.log('PASS: ' + UNDER_TEST + ' is offered ' + got.version + ' from ' + got.url);
    return done(0);
  }
  if (got.status !== 'current') {
    console.error('FAIL: the route version ' + got.version + ' is not newer than ' + UNDER_TEST + ', so the app is current, but the updater said status=' + got.status);
    return done(1);
  }
  console.log('PASS: ' + UNDER_TEST + ' is current against a route that names ' + got.version);
  return done(0);
}).catch((e) => {
  console.error('COULD-NOT-RUN: the harness itself threw: ' + String((e && e.stack) || e));
  done(3);
});
