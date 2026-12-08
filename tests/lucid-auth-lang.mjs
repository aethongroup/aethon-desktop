/* The sign-in module's labels and direction follow the page's language, live, without a reload.
 *
 * Why this exists: aethon-auth.js used to pick its two-language table once, at load, from
 * documentElement.lang. A language chosen after that script loaded never reached the popup or the
 * modal, and the modal forced dir=ltr on every right-to-left language except Arabic. Both are silent:
 * the control is there, it just answers in the wrong language or lays out backwards.
 *
 * It runs against the live site with a headless browser, because the thing being measured is a
 * MutationObserver and a DOM repaint - neither exists in a stubbed page.
 *
 *   node tests/lucid-auth-lang.mjs                 (must pass)
 *   node tests/lucid-auth-lang.mjs --fault         (must fail: the repaint hook is removed first)
 *   node tests/lucid-auth-lang.mjs --url http://127.0.0.1:8788   (a local copy, for a planted fault)
 *
 * The planted fault proves the check can fail: with window.__PAUTH gone, nothing repaints the modal
 * when the page turns right-to-left, and the direction assertion has to notice.
 */
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const fault = args.includes('--fault');
const base = opt('url', 'https://lucid-aethon.pages.dev') + '/?cb=' + Date.now();
const PORT = 9333;

const chrome = spawn('google-chrome', ['--headless=new', '--remote-debugging-port=' + PORT, '--no-sandbox',
  '--disable-gpu', '--window-size=412,900', 'about:blank'], { stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-chrome.pid, 'SIGKILL'); } catch (e) {} };
process.on('exit', stop);

const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { await fetch('http://127.0.0.1:' + PORT + '/json/version'); break; } catch (e) { await sleep(250); } }

const target = await (await fetch('http://127.0.0.1:' + PORT + '/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false });
let id = 0; const pending = new Map();
ws.on('message', m => { const d = JSON.parse(m); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
await new Promise(r => ws.on('open', r));
const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) return 'ERR ' + String(r.result.exceptionDetails.exception?.description || '').slice(0, 160);
  return r.result?.result?.value;
};

await send('Page.navigate', { url: base });
await sleep(9000);

if (fault) { await ev('window.__PAUTH = null; 1'); }

const read = () => ev(`JSON.stringify({lang:document.documentElement.lang,
  dir:(document.querySelector('.aeth-m')||{}).dir,
  h2:(document.querySelector('.aeth-m h2')||{}).textContent})`);

const cases = [
  ['en', 'ltr', /^Welcome back$/, 'English interface: the dialog is English and left to right'],
  ['ar-EG', 'rtl', /مرحباً بعودتك/, 'Arabic turns the same dialog Arabic and right to left, with no reload'],
  ['he-IL', 'rtl', /ברוך שובך|Welcome back/, 'Hebrew is right to left too, which the old Arabic-only check missed'],
  ['en', 'ltr', /^Welcome back$/, 'and back to English'],
];
let fail = 0;
for (const [lang, dir, text, why] of cases) {
  await ev(`document.documentElement.setAttribute('lang','${lang}');` +
           `document.documentElement.setAttribute('dir','${dir}');` +
           `document.body.setAttribute('dir','${dir}'); 1`);
  await sleep(900);
  const raw = await read();
  let got = {}; try { got = JSON.parse(raw); } catch (e) {}
  const h2 = String(got.h2 || '').replace(/[\u2066-\u2069]/g, '').trim();
  const ok = got.dir === dir && text.test(h2);
  if (!ok) fail++;
  console.log((ok ? 'ok   ' : 'FAIL ') + lang.padEnd(6) + ' dir=' + got.dir + ' h2=' + JSON.stringify(h2.slice(0, 26)) + '  ' + why);
}
const built = await ev("(document.querySelector('meta[name=lucid-build]')||{}).content");
console.log('page build: ' + built);
if (fault) {
  console.log(fail > 0 ? 'self-check ok: with the repaint hook removed this test fails (' + fail + ' of ' + cases.length + ')' : 'self-check FAILED: the test passed with the hook removed, so it measures nothing');
  ws.close(); stop(); process.exit(fail > 0 ? 0 : 1);
}
console.log(fail ? 'FAIL auth-lang: ' + fail + ' of ' + cases.length : 'PASS auth-lang: ' + cases.length + ' cases');
ws.close(); stop(); process.exit(fail ? 1 : 0);
