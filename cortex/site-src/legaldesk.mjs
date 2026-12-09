import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
let b;
for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({browserURL: 'http://127.0.0.1:9336', defaultViewport: null}); break; } catch (e) { await wait(500); } }
if (!b) { console.log('CDP connect failed'); process.exit(1); }
const pages = await b.pages();
const p = pages.find(x => x.url().includes('omniverse'));
if (!p) { console.log('no app page'); process.exit(2); }
await p.evaluate(() => { localStorage.setItem('omni.lang','ar'); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); });
await p.reload({waitUntil: 'networkidle2'});
await wait(2600);
await p.evaluate(() => window.__omni.wm.openApp('about'));
await wait(2200);
console.log('DESK ' + JSON.stringify(await p.evaluate(() => {
  const row = document.querySelector('.about-legal');
  if (!row) return {found: false};
  return {found: true, links: [...row.querySelectorAll('a')].map(a => ({text: a.textContent, href: a.href, target: a.target}))};
})));
const clip = await p.evaluate(() => { const r = document.querySelector('.about-legal').getBoundingClientRect(); return {x: Math.max(0, r.x-12), y: Math.max(0, r.y-40), width: Math.min(window.innerWidth, r.width+24), height: r.height+52}; });
await p.screenshot({path: '/downloads/cortex-legal-desk-ar.png', clip});
b.disconnect();
