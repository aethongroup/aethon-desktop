import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const url = process.argv[2];
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu']});
const p = await b.newPage();
const logs = [];
p.on('console', m => logs.push(m.type() + ': ' + m.text().slice(0, 160)));
p.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 160)));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
await p.goto(url, {waitUntil: 'networkidle2', timeout: 60000});
await p.evaluate(() => { localStorage.setItem('omni.lang', 'en'); localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.welcome', '1'); sessionStorage.setItem('omni.unlocked', '1'); });
await p.reload({waitUntil: 'networkidle2'});
await wait(2600);
const out = await p.evaluate(async () => {
  const r = {};
  r.hasAuth = typeof window.AethonAuth === 'object';
  // 1. plain GET from the page's own fetch, exactly the call the app makes
  try {
    const res = await fetch('https://datumhq.pages.dev/api/auth/me', { method: 'GET' });
    r.get = { status: res.status, body: await res.text() };
  } catch (e) { r.get = { error: String(e).slice(0, 120) }; }
  // 2. bogus exchange, the POST that the 301 used to kill
  try {
    const res = await fetch('https://datumhq.pages.dev/api/auth/handoff/exchange', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'a'.repeat(64) }) });
    r.post = { status: res.status, body: await res.text() };
  } catch (e) { r.post = { error: String(e).slice(0, 120) }; }
  // 3. the library's own paths
  const t0 = Date.now();
  try { r.checkNoToken = { value: await window.AethonAuth.check(), ms: Date.now() - t0 }; } catch (e) { r.checkNoToken = { error: String(e).slice(0, 120) }; }
  const t1 = Date.now();
  try { r.finishBogus = { value: await window.AethonAuth.finish('a'.repeat(64)), ms: Date.now() - t1 }; } catch (e) { r.finishBogus = { error: String(e).slice(0, 120) }; }
  // 4. a stored fake token: /me must answer 401 and the library must clear it cleanly
  localStorage.setItem('aethon_auth_v1', JSON.stringify({ token: 'fake-token-for-test', email: 'x@example.com' }));
  return r;
});
console.log('RESULT ' + JSON.stringify(out));
// reload so the fake token is read at boot, then check() must clear it
await p.reload({waitUntil: 'networkidle2'});
await wait(2200);
const after = await p.evaluate(async () => {
  const t = Date.now();
  const v = await window.AethonAuth.check();
  const stored = localStorage.getItem('aethon_auth_v1');
  return { value: v, ms: Date.now() - t, signedIn: window.AethonAuth.signedIn, stored };
});
console.log('FAKETOKEN ' + JSON.stringify(after));
console.log('LOGS ' + JSON.stringify(logs.filter(l => /error|csp|refused|blocked/i.test(l)).slice(0, 6)));
await b.close();
