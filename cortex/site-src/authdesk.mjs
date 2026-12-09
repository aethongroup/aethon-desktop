import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
let b;
for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({browserURL: 'http://127.0.0.1:9337', defaultViewport: null}); break; } catch (e) { await wait(500); } }
if (!b) { console.log('CDP connect failed'); process.exit(1); }
const pages = await b.pages();
const p = pages.find(x => x.url().includes('omniverse'));
if (!p) { console.log('no app page'); process.exit(2); }
await p.evaluate(() => { localStorage.removeItem('aethon_auth_v1'); });
await p.reload({waitUntil: 'networkidle2'});
await wait(2600);
const out = await p.evaluate(async () => {
  const r = {};
  r.hasAuth = typeof window.AethonAuth === 'object';
  r.bridge = !!(window.aethonDesktop && window.aethonDesktop.fetch);
  const t0 = Date.now();
  r.checkNoToken = { value: await window.AethonAuth.check(), ms: Date.now() - t0 };
  const t1 = Date.now();
  r.finishBogus = { value: await window.AethonAuth.finish('a'.repeat(64)), ms: Date.now() - t1 };
  const body = JSON.stringify({ code: 'a'.repeat(64) });
  const cut = x => ({status: x.status, text: String(x.text).slice(0, 120), len: String(x.text).length});
  r.exchangeNew = cut(await window.aethonDesktop.fetch('https://datumhq.pages.dev/api/auth/handoff/exchange', 'POST', '', body));
  r.exchangeOld = cut(await window.aethonDesktop.fetch('https://aethongroup.pages.dev/api/auth/handoff/exchange', 'POST', '', body));
  r.meNew = cut(await window.aethonDesktop.fetch('https://datumhq.pages.dev/api/auth/me', 'GET', '', ''));
  return r;
});
console.log('DESKTOP ' + JSON.stringify(out));
await b.disconnect();
