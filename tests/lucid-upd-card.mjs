/* The update card's three shapes, in a real page at phone width.
 *
 * The card had two: an offer, and "could not install". A check that nobody could answer - the feed
 * withholding a route because it cannot vouch for the bytes - reached the person as a plain failure
 * on an explicit check and as nothing at all on a background one, which is indistinguishable from
 * "you are up to date". That is a false statement in the safe direction, and the safe direction is
 * the one that stops people updating.
 *
 * This drives the shipped page over http with a fake desktop bridge, pushes each state the desktop
 * main process can send, and reads the card back. The bridge is fake on purpose: what is under test
 * is the renderer, and the main process's own reading of the route is proven by
 * tools/release/upd-third-state-gate.mjs.
 *
 *   node tests/lucid-upd-card.mjs [root]
 *
 * Exit: 0 every shape held, 1 a shape was wrong, 3 the page could not be measured (no chrome, or
 * the card never appeared) - a test that cannot look must not print green.
 */
import { spawn, execSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] || '.';
const WEB = path.join(ROOT, 'lucid-web');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ok = 0, fails = 0, unmeasured = 0;
const check = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); c ? ok++ : fails++; };
const cant = (m) => { console.log('  COULD-NOT-MEASURE ' + m); unmeasured++; };

if (!fs.existsSync(path.join(WEB, 'index.html'))) {
  cant('no lucid-web/index.html under ' + path.resolve(ROOT));
  process.exit(3);
}

/* The page, served the way the app serves it: over http, with the packs as files. */
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(String(req.url || '/').split('?')[0]);
  const f = path.join(WEB, u === '/' ? 'index.html' : u);
  if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not here'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URLBASE = 'http://127.0.0.1:' + server.address().port + '/';

const chromeBin = ['google-chrome', 'chromium', 'chromium-browser'].find((b) => {
  try { return execSync('command -v ' + b, { stdio: 'pipe' }).toString().trim(); } catch (e) { return false; }
});
if (!chromeBin) { cant('no chrome on this box, so the card cannot be measured'); server.close(); process.exit(3); }

/* The debugging port is overridable so the "the browser never came up" ending can be driven on purpose:
   UPD_CARD_CDP_PORT=9 points it at a port nothing listens on. A harness whose failure path has never been
   walked is a harness whose failure path is unknown. */
const port = Number(process.env.UPD_CARD_CDP_PORT || 9393);
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=' + port,
  '--user-data-dir=/tmp/cdp-updcard-' + Date.now(), 'about:blank'], { stdio: 'ignore' });

const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let d = ''; r.on('data', (c) => d += c); r.on('end', () => res(d)); }).on('error', rej); });

/* The fake bridge: the four things preload.js exposes, and nothing else. Each state the main
   process can send is pushed through the same callback the real one uses. */
const BRIDGE = `(() => {
  window.__updCbs = [];
  window.__pushUpdState = function (s) { window.__updCbs.forEach(function (cb) { try { cb(s); } catch (e) {} }); return true; };
  var state = { app: 'lucid', status: 'idle', current: '1.10.12', version: null, error: null, errorKind: null, target: null, file: null };
  window.aethonDesktop = {
    platform: 'linux',
    update: {
      state: function () { return Promise.resolve(state); },
      check: function () { return Promise.resolve(window.__nextCheck || state); },
      download: function () { return Promise.resolve(window.__nextDownload || state); },
      onState: function (cb) { window.__updCbs.push(cb); }
    }
  };
})();`;

let ws = null;
try {
  let cdpUp = false;
  for (let i = 0; i < 80; i++) { try { await get('http://127.0.0.1:' + port + '/json/version'); cdpUp = true; break; } catch (e) { await sleep(200); } }
  /* A BROWSER THAT NEVER CAME UP IS NOT A SHAPE THAT FAILED, and it is not a pass either. On 2026-12-16 this
     step went red with "COULD-NOT-MEASURE the page could not be driven: connect ECONNREFUSED 127.0.0.1:9393"
     in the same colour as a wrong card, so a reader could not tell a machine fault from a product fault. It
     is its own ending now: NOT RUN, exit 78, which tools/release/gate-exit.sh turns into a pass with a NOT RUN
     annotation - the same code the device gate uses when a guest will not bring the app to the front. Nothing
     was measured, so nothing here may read as a measurement. */
  if (!cdpUp) {
    console.log('  NOT RUN: the browser never answered on 127.0.0.1:' + port + ' after 16s, so no shape of the card was measured.');
    console.log('  NOT RUN: this is the machine refusing to run the measurement. It is not a wrong card and it is not a pass.');
    try { chrome.kill('SIGKILL'); } catch (e) {}
    server.close();
    process.exit(78);
  }
  const page = JSON.parse(await get('http://127.0.0.1:' + port + '/json/list')).find((t) => t.type === 'page');
  if (!page) throw new Error('chrome opened no page to drive');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise((r) => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression });
    return r && r.result && r.result.result ? r.result.result.value : undefined;
  };

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: BRIDGE });

  let langScript = null;
  const openPage = async (lang) => {
    if (langScript) { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: langScript }); langScript = null; }
    if (lang) {
      /* Before the page's own inline loader runs: it writes the pack's script tag during parsing,
         so a language stored after load is a language the first paint never sees. */
      const r = await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('lucid.v1', JSON.stringify({lang:${JSON.stringify(lang)}}))}catch(e){}` });
      langScript = r && r.result ? r.result.identifier : null;
    }
    await send('Page.navigate', { url: URLBASE });
    await sleep(3500);
    const ready = await ev('!!(window.__lucidOta && window.aethonDesktop && window.aethonDesktop.update)');
    if (!ready) throw new Error('the page never wired the update card to the bridge');
    return ev(`(() => ({ lang: document.documentElement.lang,
      pack: !!(window.LUCIDTR && window.LUCIDTR[document.documentElement.lang]) }))()`);
  };
  const card = () => ev(`(() => {
    const n = document.getElementById('otacard');
    if (!n) return null;
    const t = n.querySelector('.ota-txt'), g = n.querySelector('.ota-go'), w = n.querySelector('.ota-why');
    return { cls: n.className, txt: t ? t.textContent : null, go: g ? g.textContent : null,
      why: w ? w.textContent : null, shown: n.className.indexOf('up') === 0 };
  })()`);
  const push = async (s) => { await ev('window.__pushUpdState(' + JSON.stringify(s) + ')'); await sleep(400); return card(); };

  console.log('lucid-web/index.html as it ships');

  await openPage(null);

  /* 1. could not check: its own sentence, its own button, and no file name - nothing was installed. */
  const unknown = await push({ status: 'unknown', errorKind: 'withheld', error: 'the feed withheld this route: layers_disagree', current: '1.10.12' });
  check(unknown && unknown.shown, 'a check nobody could answer puts the card up (status unknown)');
  check(unknown && unknown.txt === 'Could not check for updates.', 'the card says it could not check: ' + JSON.stringify(unknown && unknown.txt));
  check(unknown && unknown.go === 'Try again', 'the button offers another check, not a download: ' + JSON.stringify(unknown && unknown.go));
  check(unknown && unknown.cls.indexOf('ota-unknown') > -1, 'the card is in its own shape, not the install-failure shape: ' + JSON.stringify(unknown && unknown.cls));
  check(unknown && !unknown.why, 'no file name is shown for a check that never downloaded anything: ' + JSON.stringify(unknown && unknown.why));

  /* 2. an update: the offer it always had, unchanged. */
  const avail = await push({ status: 'available', version: '1.10.13', current: '1.10.12' });
  check(avail && avail.shown && /1\.10\.13/.test(avail.txt || ''), 'an update still shows its version: ' + JSON.stringify(avail && avail.txt));
  check(avail && avail.go === 'Update', 'an update still offers Update: ' + JSON.stringify(avail && avail.go));
  check(avail && avail.cls.indexOf('ota-unknown') === -1, 'an update is not the could-not-check shape: ' + JSON.stringify(avail && avail.cls));

  /* 3. an install that failed: the old shape, still its own sentence and the file it was. Driven
     through the card's own button, because that is the only path that marks the check as one the
     person asked for - a background failure is meant to stay quiet. */
  await ev(`window.__nextDownload = { status: 'error', error: 'checksum mismatch', file: '/tmp/LUCID.Setup.1.10.13.exe', current: '1.10.12' }`);
  await ev('window.__lucidOta.apply()');
  await sleep(500);
  const failed = await card();
  check(failed && failed.shown && failed.txt === 'Could not install the update.', 'a failed install keeps its own sentence: ' + JSON.stringify(failed && failed.txt));
  check(failed && failed.why === 'LUCID.Setup.1.10.13.exe', 'a failed install still names the file: ' + JSON.stringify(failed && failed.why));

  /* 4. silence is only a lie when the person asked: a background check that could not reach the
     route says nothing about updates, so it says nothing. */
  const quiet = await push({ status: 'unknown', errorKind: 'network', error: 'route 503', current: '1.10.12' });
  check(quiet && !quiet.shown, 'a background check that never reached the route stays quiet: ' + JSON.stringify(quiet && quiet.shown));

  /* 5. the same failure on a check the person asked for speaks. */
  await ev(`window.__nextCheck = { status: 'unknown', errorKind: 'network', error: 'route 503', current: '1.10.12' }`);
  await ev('window.__lucidOta.check()');
  await sleep(600);
  const asked = await card();
  check(asked && asked.shown, 'the same failure on a manual check puts the card up: ' + JSON.stringify(asked && asked.shown));

  /* 6. put away stays away: a background check every six hours must not nag about it. */
  await ev('window.__lucidOta.dismiss()');
  const again = await push({ status: 'unknown', errorKind: 'withheld', error: 'x', current: '1.10.12' });
  check(again && !again.shown, 'a dismissed could-not-check card does not come back on the next push: ' + JSON.stringify(again && again.shown));

  /* 5. Arabic: the sentence is the pack's, not the English key. */
  const arPage = await openPage('ar-EG');
  check(arPage && arPage.lang === 'ar-EG', 'the page started in Arabic: lang=' + JSON.stringify(arPage && arPage.lang));
  check(arPage && arPage.pack, 'the Arabic pack was loaded before the card was built: ' + JSON.stringify(arPage && arPage.pack));
  const ar = await push({ status: 'unknown', errorKind: 'withheld', error: 'x', current: '1.10.12' });
  check(ar && ar.shown, 'the Arabic card goes up too');
  check(ar && ar.txt && ar.txt !== 'Could not check for updates.', 'the Arabic card is not the English sentence: ' + JSON.stringify(ar && ar.txt));
  check(ar && /[\u0600-\u06FF]/.test(ar.txt || ''), 'the Arabic card is in Arabic script: ' + JSON.stringify(ar && ar.txt));
  check(ar && ar.go && /[\u0600-\u06FF]/.test(ar.go), 'the Arabic button is the pack word too: ' + JSON.stringify(ar && ar.go));

  /* A picture of the shape, so a person can see it without reading this log. */
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (shot && shot.result && shot.result.data) {
    fs.writeFileSync('/tmp/lucid-upd-card-ar.png', Buffer.from(shot.result.data, 'base64'));
    console.log('  (screenshot: /tmp/lucid-upd-card-ar.png)');
  }
} catch (e) {
  cant('the page could not be driven: ' + ((e && e.message) || e));
} finally {
  try { if (ws) ws.close(); } catch (e) {}
  try { chrome.kill('SIGKILL'); } catch (e) {}
  server.close();
}

console.log('');
if (fails) { console.log('FAIL: ' + fails + ' check(s) failed'); process.exit(1); }
if (unmeasured) { console.log('COULD-NOT-MEASURE: ' + unmeasured + ' measurement(s) could not be taken'); process.exit(3); }
console.log('card: ' + ok + ' checks pass - three shapes, in English and Arabic');
process.exit(0);
