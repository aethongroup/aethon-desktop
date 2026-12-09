import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
let b;
for (let i = 0; i < 40; i++) {
  try { b = await puppeteer.connect({browserURL: 'http://127.0.0.1:9333', defaultViewport: null}); break; }
  catch (e) { await wait(500); }
}
if (!b) { console.log('CDP connect failed'); process.exit(1); }
const pages = await b.pages();
console.log('PAGES ' + JSON.stringify(pages.map(p => p.url())));
const p = pages.find(x => x.url().includes('omniverse'));
if (!p) process.exit(2);
await p.evaluate(() => {
  localStorage.setItem('omni.lang', 'ar');
  localStorage.setItem('aethon_splash_i', '0');
  localStorage.setItem('omni.welcome', '1');
  sessionStorage.setItem('omni.unlocked', '1');
});
await p.reload({waitUntil: 'networkidle2'});
await wait(2600);
console.log('BRIDGE ' + JSON.stringify(await p.evaluate(() => ({
  desktop: !!window.aethonDesktop,
  keys: window.aethonDesktop ? Object.keys(window.aethonDesktop) : []
}))));
await p.evaluate(() => window.__omni.wm.openApp('about'));
await wait(2500);
const read = () => p.evaluate(() => {
  const el = document.querySelector('#upd-line');
  if (!el || !el.firstChild) return {text: null};
  const node = el.firstChild, t = el.textContent, range = document.createRange(), out = [];
  let u = 0;
  for (const c of [...t]) {
    range.setStart(node, u); range.setEnd(node, u + c.length);
    const b = range.getBoundingClientRect();
    if (c.trim()) out.push(c + '@' + Math.round(b.x));
    u += c.length;
  }
  const card = document.querySelector('#upd-card').getBoundingClientRect();
  return {text: t, coords: out.join(' '), cardW: Math.round(card.width), cardH: Math.round(card.height),
          dir: getComputedStyle(document.body).direction, overflow: el.scrollWidth > el.clientWidth};
});
const cardShot = async (name) => {
  const c = await p.evaluate(() => {
    const r = document.querySelector('#upd-card').getBoundingClientRect();
    return {x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 34), width: Math.min(window.innerWidth, r.width + 20), height: r.height + 44};
  });
  await p.screenshot({path: '/downloads/' + name, clip: c});
};
console.log('AVAIL ' + JSON.stringify(await read()));
await cardShot('cortex-shell-ar-available.png');
await p.evaluate(() => { const btn = document.querySelector('#upd-get'); if (btn) btn.click(); });
await wait(4000);
console.log('DL ' + JSON.stringify(await read()));
await cardShot('cortex-shell-ar-downloading.png');
await p.screenshot({path: '/downloads/cortex-shell-ar-full.png'});
b.disconnect();
