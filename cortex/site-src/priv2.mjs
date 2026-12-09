import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const out = {};

// A) sign-in flow: what does it call?
{
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  const reqs = [];
  p.on('request', r => { const u = r.url(); if (!u.includes('cortex-datum.pages.dev') && !u.startsWith('data:')) reqs.push(r.method() + ' ' + u); });
  await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','en'); });
  await p.goto('https://cortex-datum.pages.dev/?cb=sign1', { waitUntil: 'networkidle2', timeout: 45000 });
  await wait(2500);
  await p.evaluate(() => window.__omni.wm.openApp('settings'));
  await wait(2000);
  const clicked = await p.evaluate(() => { const el = document.getElementById('st-signin'); if (el) { el.click(); return true; } return false; });
  await wait(3500);
  out.signinClicked = clicked;
  out.signinRequests = [...new Set(reqs)];
  out.afterSigninText = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200));
  await p.close();
}

// B) does a screen drawn AFTER a language switch come out translated?
{
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','en'); localStorage.removeItem('omni.intro'); });
  await p.goto('https://cortex-datum.pages.dev/?cb=i18n1', { waitUntil: 'networkidle2', timeout: 45000 });
  await wait(2500);
  // switch language through the app's own path
  const switched = await p.evaluate(async () => {
    try { await window.__omni.setLang('de'); } catch (e) { return 'setLang missing: ' + e.message; }
    return 'ok';
  });
  await wait(1500);
  // a screen drawn after the switch: Settings, which was never opened in this page
  await p.evaluate(() => window.__omni.wm.openApp('settings'));
  await wait(2500);
  out.afterSwitch = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ').slice(0,160) : 'no window'; });
  out.htmlLang = await p.evaluate(() => document.documentElement.lang);
  // reload with the language already set
  await p.reload({ waitUntil: 'networkidle2' });
  await wait(2500);
  await p.evaluate(() => window.__omni.wm.openApp('settings'));
  await wait(2200);
  out.afterReload = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ').slice(0,160) : 'no window'; });
  await p.close();
}

// C) language set before first paint
{
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','de'); localStorage.removeItem('omni.intro'); });
  await p.goto('https://cortex-datum.pages.dev/?cb=i18n2', { waitUntil: 'networkidle2', timeout: 45000 });
  await wait(2500);
  await p.evaluate(() => window.__omni.wm.openApp('settings'));
  await wait(2200);
  out.beforePaint = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ').slice(0,160) : 'no window'; });
  await p.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
