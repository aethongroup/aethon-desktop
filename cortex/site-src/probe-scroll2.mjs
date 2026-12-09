import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
const ICON = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="#1f6fd0"/></svg>').toString('base64');
await p.evaluateOnNewDocument((ICON) => {
  localStorage.clear();sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.homeScroll', '"pages"');
  window.OmniNative = { listApps: () => JSON.stringify([{ package: 'a', label: 'A app' }, { package: 'b', label: 'B app' }]), getIcon: () => ICON, launch() {}, appInfo() {}, uninstall() {}, isLauncher: () => false };
}, ICON);
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2500);
console.log(JSON.stringify(await p.evaluate(() => {
  const out = []; let el = document.querySelector('#home-native');
  while (el && el !== document.documentElement) { const cs = getComputedStyle(el); out.push({ sel: el.id || String(el.className).slice(0, 26), sh: el.scrollHeight, ch: el.clientHeight, oy: cs.overflowY }); el = el.parentElement; }
  return out;
})));
await p.evaluate(() => { const s = document.querySelector('#screen'); s.scrollTop = 5000; const h = document.querySelector('.home.os'); h.scrollTop = 5000; });
await wait(500);
console.log(JSON.stringify(await p.evaluate(() => {
  const t = document.querySelector('#home-native .app-icon'); const d = document.querySelector('.os-dock');
  const tr = t.getBoundingClientRect(), dr = d.getBoundingClientRect();
  return { tileTop: Math.round(tr.top), tileBottom: Math.round(tr.bottom), dockTop: Math.round(dr.top), screenScroll: document.querySelector('#screen').scrollTop, homeScroll: document.querySelector('.home.os').scrollTop, homeSh: document.querySelector('.home.os').scrollHeight, homeCh: document.querySelector('.home.os').clientHeight };
})));
await p.screenshot({ path: '/tmp/native-scrolled.png' });
await b.close();
