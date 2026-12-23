'use strict';
/* An uncaught exception in the main process is a modal alert by default: Electron shows "A JavaScript
   error occurred in the main process" and waits for a click. On a person's machine that is visible, if
   useless; on any headless runner it is invisible and indistinguishable from a hang. Run 48700017198
   is the evidence - a main thread sampled sitting in -[NSAlert runModal], process alive, no window, no
   debug port and 0 bytes on stderr, so telling a throw from a hang took a sample of a live process.
   This writes the stack to a file first and then exits non-zero, so the same defect reports itself.
   fs, os and path only, and above the Electron import, so a throw in that import is caught too. The
   same block is in every Electron app we ship; lucid-desk-src/main.js carries the original, 9848c9be. */
try {
  const _fs0 = require('fs'), _os0 = require('os'), _path0 = require('path');
  const _crashLog = process.env.SENTRIX_CRASH_LOG || _path0.join(_os0.tmpdir(), 'sentrix-main-crash.log');
  process.on('uncaughtException', (e) => {
    const line = JSON.stringify({
      at: new Date().toISOString(), pid: process.pid, platform: process.platform, arch: process.arch,
      argv: process.argv.slice(1), message: String((e && e.message) || e), stack: String((e && e.stack) || '')
    }) + '\n';
    try { _fs0.appendFileSync(_crashLog, line); } catch (_) { /* a crash log that cannot be written must not change the crash */ }
    try { process.stderr.write('[sentrix] main process threw: ' + line); } catch (_) {}
    process.exit(1);
  });
} catch (e) { /* nothing here may stop the app from starting */ }
// IDENT Desktop: runs the full IDENT engine locally (own database, webhooks, cron) and opens the console.
const { app, dialog } = require('electron');
/* BEFORE ANYTHING READS A PATH. This tree was built as productName IDENT for every release so far, so every
   install of it wrote its state under the IDENT name. The moment the product is renamed to Sentrix that
   directory is not where the app looks, and an update that comes up empty reads as "it deleted my data".
   `to` is the app's own name, so this is a no-op on any build that is still called IDENT and starts working
   the moment the name changes - there is no flag to remember to flip. See migrate-userdata.js for why it
   copies rather than renames, and for the one thing it deliberately does not move (the install folder). */
try {
  require('./migrate-userdata').migrate({
    appData: app.getPath('appData'),
    from: 'IDENT',
    to: app.getName(),
    log: (m) => { try { process.stderr.write('[sentrix] ' + m + '\n'); } catch (_) {} }
  });
} catch (e) {
  // A migration that throws must not stop the app from starting: the old directory is still there and the
  // next launch tries again.
  try { process.stderr.write('[sentrix] userdata migration failed: ' + String((e && e.message) || e) + '\n'); } catch (_) {}
}
const { createShell } = require('./shell');
const { spawn, execFileSync } = require('child_process');
const path = require('path'), http = require('http'), net = require('net'), fs = require('fs');
let child = null, win = null, port = 0, engineStopped = false;
const dataDir = () => { const d = path.join(app.getPath('userData'), 'data'); fs.mkdirSync(d, { recursive: true }); return d; };
function freePort(pref) {
  return new Promise((res) => { const s = net.createServer(); s.once('error', () => { const t = net.createServer(); t.listen(0, '127.0.0.1', () => { const p = t.address().port; t.close(() => res(p)); }); }); s.listen(pref, '127.0.0.1', () => s.close(() => res(pref))); });
}
function waitHealth(p, tries = 80) {
  return new Promise((res, rej) => { const go = (n) => { http.get({ host: '127.0.0.1', port: p, path: '/health', timeout: 1500 }, (r) => { r.resume(); r.statusCode === 200 ? res() : retry(n); }).on('error', () => retry(n)); }; const retry = (n) => n <= 0 ? rej(new Error('engine did not start')) : setTimeout(() => go(n - 1), 250); go(tries); });
}
function healthJson(p, ms = 1200) {
  return new Promise((res) => {
    const req = http.get({ host: '127.0.0.1', port: p, path: '/health', timeout: ms }, (r) => {
      let b = ''; r.setEncoding('utf8'); r.on('data', (d) => { b += d; }); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res(null); } });
    });
    req.on('timeout', () => { req.destroy(); res(null); });
    req.on('error', () => res(null));
  });
}
function parentOfPid(pid) {
  try {
    const out = process.platform === 'win32'
      ? execFileSync('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_Process -Filter "ProcessId=' + pid + '").ParentProcessId'], { timeout: 5000, encoding: 'utf8' })
      : execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { timeout: 3000, encoding: 'utf8' });
    const n = parseInt(String(out).trim(), 10);
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch (e) { return null; }
}
function pidAlive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e && e.code === 'EPERM'; } }
/* An engine left behind by an app that was killed outright still holds 3737 and serves this product's
   console. The next launch used to step around it with a free port, which works but leaves a process
   nobody owns running for ever. Two conditions before anything is stopped, because this is the one place
   the app kills a process it did not start:
     1. the port must be answering as THIS product - /health names the product and its own pid, so a
        different program that happens to hold 3737 is left alone;
     2. only an engine whose parent is gone counts. If the parent is alive, another instance of the app
        owns it: leave it running and take another port, which is what a second launch does today. */
async function stopOrphanEngine(pref) {
  const h = await healthJson(pref);
  if (!h || h.product !== 'ident' || !Number.isInteger(h.pid)) {
    if (h) console.log('[engine] ' + pref + ' answers with something that is not this product; leaving it alone and using another port');
    return false;
  }
  if (h.pid === process.pid) return false;
  const ppid = parentOfPid(h.pid);
  /* pid 1 means the original parent has already exited and the system re-parented it (POSIX). A parent of
     1 is therefore the same finding as a dead parent id, which is what a Windows orphan reports. */
  if (ppid && ppid > 1 && pidAlive(ppid)) {
    console.log('[engine] ' + pref + ' is held by engine pid ' + h.pid + ', whose owner ' + ppid + ' is still running; using another port');
    return false;
  }
  try { process.kill(h.pid); console.log('[engine] stopped engine pid ' + h.pid + ' on ' + pref + ': its owner ' + (ppid === null ? 'is gone' : ppid + ' is gone')); return true; }
  catch (e) { console.log('[engine] could not stop engine pid ' + h.pid + ': ' + (e && e.message)); return false; }
}
async function start() {
  await stopOrphanEngine(3737).catch(() => {});
  port = await freePort(3737);
  const dir = dataDir();
  child = spawn(process.execPath, [path.join(__dirname, 'src', 'server-multi.js')], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', PORT: String(port), HOST: '127.0.0.1', SENTRIX_DB: path.join(dir, 'sentrix.db'), SENTRIX_DATA: path.join(dir, 'sentrix.json'), SENTRIX_PUBLIC_URL: 'http://127.0.0.1:' + port, NODE_NO_WARNINGS: '1' },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let log = ''; for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { log = (log + d).slice(-4000); });
  child.on('exit', (c) => { if (!app.isQuitting) { try { require('./updater').noteQuit('the engine child exited with code ' + c + ', so the app quits'); } catch (x) {} dialog.showErrorBox('IDENT engine stopped', 'Exit code ' + c + '\n' + log); app.quit(); } });
  await waitHealth(port);
}
async function createWindow() {
  const origin = 'http://127.0.0.1:' + port;
  const sh = createShell({ title: 'IDENT', bg: '#06070d', externalOk: (u) => u.startsWith(origin), contentPreload: path.join(__dirname, 'preload-update.js') });
  win = sh.win;
  // In-app updates: the console asks the main process for a new version and installs it.
  /* The updater asks for the product this app IS, not the name it shipped under. 'sentrix' still answers
   * through the router's timed compatibility (SENTRIX_COMPAT_UNTIL, 2027-06-30), so both names return the
   * same row today - and that is exactly what hides the fault: the day SENTRIX has a release of its own,
   * the old name would hand this app IDENT's binary. Measured 2026-12-22: /version/sentrix/windows and
   * /version/ident/windows both answered product "ident", version 2.2.81, tag ident-v2.2.81. */
  try { require('./updater').install({ product: 'ident', getView: () => sh.content }); } catch (e) { console.log('updater:', e.message); }
  // The setup wizard's language choice, picked up on first launch.
  const langFile = require('path').join(require('path').dirname(process.execPath), 'setup-language.txt');
  let wizLang = ''; try { wizLang = fs.readFileSync(langFile, 'utf8').trim(); } catch {}
  wizLang = wizLang.toLowerCase().replace(/^([a-z]{2,3})-([a-z0-9]+)$/, (m, a, b) => a + '-' + b.toUpperCase());
  await sh.content.webContents.loadURL(origin + '/?shell=1');
  if (wizLang) {
    const js = wizLang === 'en' ? "localStorage.setItem('sx-lang','en');localStorage.removeItem('sx-tl')"
      : wizLang === 'ar' ? "localStorage.setItem('sx-lang','ar');localStorage.removeItem('sx-tl')"
      : `localStorage.setItem('sx-lang','en');localStorage.setItem('sx-tl',${JSON.stringify(wizLang)})`;
    try { await sh.content.webContents.executeJavaScript(js + ';location.reload()'); } catch (e) { console.log('wizard language:', e.message); }
    try { fs.unlinkSync(langFile); } catch {}
  }
  if (process.env.SX_SHOT) await shot(sh);
}
async function shot(sh) {
  await new Promise((r) => setTimeout(r, 2500));
  fs.writeFileSync(process.env.SX_SHOT, (await sh.content.webContents.capturePage()).toPNG());
  fs.writeFileSync(process.env.SX_SHOT.replace(/\.png$/, '-bar.png'), (await sh.bar.webContents.capturePage()).toPNG());
  if (process.env.SX_TEST) { await sh.bar.webContents.executeJavaScript("document.getElementById('x').click()"); await new Promise((r) => setTimeout(r, 400)); await sh.bar.webContents.executeJavaScript("document.getElementById('m').click()"); await new Promise((r) => setTimeout(r, 400)); await sh.bar.webContents.executeJavaScript("document.getElementById('c').click()"); await new Promise((r) => setTimeout(r, 1500)); }
  app.quit();
}
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit(); else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    // The startup line: every product says what it is, in a file, from the moment it runs.
    try { require('./updater').logStartup(app.getVersion(), process.platform + '-' + process.arch); } catch (e) {}
    try { await start(); await createWindow(); } catch (e) { dialog.showErrorBox('IDENT could not start', String(e.message || e)); app.quit(); } });
  app.on('before-quit', (e) => {
    try { require('./updater').noteQuit('before-quit: the app is leaving' + (engineStopped ? ' (engine already stopped)' : '')); } catch (x) {}
    app.isQuitting = true;
    /* The engine is a child process, and it holds the port the window talks to. Quitting used to send it a
       signal and exit straight away, which on a slow machine - or on any machine when the child is busy -
       leaves it running with 3737 bound and nothing on screen that owns it. Measured on 14 December: after
       the parent was killed, the engine still answered /health on 3737 and 25 electron processes were
       alive. So the parent now waits for the child to actually exit before it leaves, with a bounded wait
       so a wedged child cannot hold the app open for ever. */
    if (engineStopped || !child || child.exitCode !== null) return;
    e.preventDefault();
    engineStopped = true;
    const leave = () => { try { app.exit(0); } catch (x) {} };
    child.once('exit', leave);
    try { child.kill(); } catch (x) { leave(); }
    setTimeout(leave, 3000).unref();
  });
  /* A SILENT EXIT IS THE HARDEST STATE TO DIAGNOSE, and on 2026-12-23 the 2.2.85 self-update proof hit exactly
     that: the app exited inside a second of a press and the updater's log said nothing after the offer, so
     nobody could tell a quit from a crash from a kill. Every route out of this process now writes one line
     before it goes. */
  app.on('window-all-closed', () => { try { require('./updater').noteQuit('window-all-closed: the last window closed, so the app quits'); } catch (e) {} app.quit(); });
}
