import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','en'); localStorage.removeItem('omni.intro'); });
await p.goto('https://cortex-datum.pages.dev/?cb=sw1', { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2500);
await p.evaluate(() => window.__omni.wm.openApp('settings'));
await wait(2000);
const before = await p.evaluate(() => ({ lang: document.documentElement.lang, store: localStorage.getItem('omni.lang'), head: [...document.querySelectorAll('.window')].pop().innerText.replace(/\s+/g,' ').slice(0,60) }));
await p.evaluate(() => document.getElementById('st-lang').click());
await wait(1200);
const modal = await p.evaluate(() => { const m = document.getElementById('lang-modal'); return m && !m.hidden ? m.innerText.replace(/\s+/g,' ').slice(0,80) : 'no modal'; });
// pick German through the modal's own control
const picked = await p.evaluate(() => {
  const m = document.getElementById('lang-modal');
  if (!m) return 'no modal';
  const rows = [...m.querySelectorAll('[data-lang],option,button,li,a')];
  const de = rows.find(x => (x.getAttribute('data-lang') === 'de') || /Deutsch/.test(x.textContent));
  if (!de) return 'no german control; first rows: ' + rows.slice(0,6).map(x=>x.textContent.trim().slice(0,12)).join('|');
  de.click(); return 'clicked ' + (de.getAttribute('data-lang') || de.textContent.trim().slice(0,12));
});
await wait(2500);
const after = await p.evaluate(() => ({ lang: document.documentElement.lang, store: localStorage.getItem('omni.lang'), head: [...document.querySelectorAll('.window')].pop().innerText.replace(/\s+/g,' ').slice(0,60) }));
// a screen drawn after the switch, never opened in this page
await p.evaluate(() => window.__omni.wm.openApp('files'));
await wait(2000);
const fresh = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ').slice(0,90) : 'none'; });
console.log(JSON.stringify({ before, modal, picked, after, fresh }, null, 1));
await b.close();
