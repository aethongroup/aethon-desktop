import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
const ICON = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="#1f6fd0"/></svg>').toString('base64');
await p.evaluateOnNewDocument((ICON) => {
  localStorage.clear();sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni:pinned', JSON.stringify(['com.mediatek.bluetooth']));
  window.OmniNative = { listApps: () => JSON.stringify([{ package: 'com.mediatek.bluetooth', label: 'Bluetooth File Transfer', system: false }]), getIcon: () => ICON, launch() {}, appInfo() {}, uninstall() {}, isLauncher: () => false };
}, ICON);
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2500);
const probe = () => p.evaluate(() => ({
  native: typeof window.OmniNative,
  pins: !!document.querySelector('#home-pins'),
  nativeSec: !!document.querySelector('#home-native'),
  smNative: !!document.querySelector('#sm-native'),
  tiles: [...document.querySelectorAll('.app-icon.native')].map(t => (t.parentElement && (t.parentElement.id || t.parentElement.className)) || '?'),
  myApps: document.querySelector('#screen').innerHTML.includes('My apps'), pinsHtml: (document.querySelector('#home-pins')||{}).innerHTML ? document.querySelector('#home-pins').innerHTML.slice(0,160) : 'EMPTY', tileInPins: !!document.querySelector('#home-pins .app-icon.native'),
}));
console.log('fresh', JSON.stringify(await probe()));
await p.evaluate(() => document.dispatchEvent(new CustomEvent('omni:ui', { detail: { keep: false } }))); await wait(1200);
console.log('after ui', JSON.stringify(await probe()));
await b.close();
