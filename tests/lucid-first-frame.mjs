// First-frame measurement: what is on screen at the moment data-lucid-ready lands, and one frame later.
// Injected before any page script so the observer cannot miss the attribute being set.
import { spawn } from 'node:child_process';
import http from 'node:http';
const get = u => new Promise((res, rej) => { http.get(u, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(d)); }).on('error', rej); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL_ = process.argv[2];
const LANGS = process.argv.slice(3);
const HOOK = `
window.__frames = [];
(function(){
  var done = false;
  function snap(tag){
    try {
      var b = document.body ? document.body.innerText : '';
      window.__frames.push({ tag: tag, at: Math.round(performance.now()),
        arabic: (b.match(/[\\u0600-\\u06FF]/g) || []).length,
        latin: (b.match(/[A-Za-z]{2,}/g) || []).length,
        head: b.replace(/\\s+/g, ' ').slice(0, 70) });
    } catch (e) { window.__frames.push({ tag: tag, error: String(e) }); }
  }
  function watch(){
    var h = document.documentElement;
    if (h.hasAttribute('data-lucid-ready')) { snap('ready'); requestAnimationFrame(function(){ snap('ready+1frame'); }); return; }
    new MutationObserver(function(){
      if (h.hasAttribute('data-lucid-ready') && !done) { done = true; snap('ready'); requestAnimationFrame(function(){ snap('ready+1frame'); }); }
    }).observe(h, { attributes: true, attributeFilter: ['data-lucid-ready'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  try { localStorage.setItem('__probe', 'yes'); } catch (e) {}
})();`;
const port = 9500 + Math.floor(Math.random() * 80);
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=390,844',
  '--remote-debugging-port=' + port, '--user-data-dir=/tmp/cdp-frame-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { await get('http://127.0.0.1:' + port + '/json/version'); break; } catch (e) { await sleep(150); } }
const page = JSON.parse(await get('http://127.0.0.1:' + port + '/json/list')).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); let id = 0; const pending = new Map();
ws.addEventListener('message', e => { const r = JSON.parse(e.data); if (r.id && pending.has(r.id)) { pending.get(r.id)(r); pending.delete(r.id); } });
await new Promise(r => ws.addEventListener('open', r));
const send = (m, p = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result?.result?.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setLocaleOverride', { locale: 'en-US' });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; CPH2477) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', acceptLanguage: 'en-US,en;q=0.9', platform: 'Linux armv8l' });
const out = [];
for (const lang of LANGS) {
  const seed = await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('lucid.v1', JSON.stringify({lang:${JSON.stringify(lang)}}));localStorage.setItem('__seedcanary','${lang}');}catch(e){}` + HOOK });
  await send('Page.navigate', { url: URL_ }); await sleep(3200);
  const r = await ev(`JSON.stringify({ canary: localStorage.getItem('__seedcanary'), frames: window.__frames || [], dir: document.documentElement.dir, lang: document.documentElement.lang })`);
  out.push(JSON.parse(r));
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seed.result.identifier });
  await ev(`localStorage.clear(); 'ok'`);
}
console.log(JSON.stringify(out, null, 1));
chrome.kill();
