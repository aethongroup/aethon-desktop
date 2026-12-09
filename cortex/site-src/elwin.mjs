import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
let b;
for (let i = 0; i < 40; i++) {
  try { b = await puppeteer.connect({browserURL: 'http://127.0.0.1:9334', defaultViewport: null}); break; }
  catch (e) { await wait(500); }
}
if (!b) { console.log('CDP connect failed'); process.exit(1); }
const pages = await b.pages();
const p = pages.find(x => x.url().includes('omniverse'));
if (!p) { console.log('no app page ' + JSON.stringify(pages.map(x => x.url()))); process.exit(2); }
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
await wait(2600);

const read = () => p.evaluate(() => {
  const el = document.querySelector('#upd-line');
  if (!el || !el.firstChild) return {text: null};
  const node = el.firstChild, t = el.textContent, range = document.createRange(), out = [];
  let u = 0;
  for (const c of [...t]) {
    range.setStart(node, u); range.setEnd(node, u + c.length);
    const r = range.getBoundingClientRect();
    if (c.trim()) out.push(c + '@' + Math.round(r.x));
    u += c.length;
  }
  const card = document.querySelector('#upd-card').getBoundingClientRect();
  return {text: t, coords: out.join(' '), cardW: Math.round(card.width), cardH: Math.round(card.height),
          dir: getComputedStyle(document.body).direction, overflow: el.scrollWidth > el.clientWidth};
});
const cardShot = async (name) => {
  await p.evaluate(() => { const c = document.querySelector('#upd-card'); if (c) c.scrollIntoView({block: 'center'}); });
  await new Promise(r => setTimeout(r, 350));
  const c = await p.evaluate(() => {
    const r = document.querySelector('#upd-card').getBoundingClientRect();
    return {x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 40), width: Math.min(window.innerWidth, r.width + 20), height: r.height + 50};
  });
  await p.screenshot({path: '/downloads/' + name, clip: c});
};
// read -> shot -> read again; report only when both reads agree (so the frame and the numbers match)
const readShotRead = async (name) => {
  for (let i = 0; i < 40; i++) {
    const a = await read();
    await cardShot(name);
    const c = await read();
    if (a.text && a.text === c.text) return {state: c, stable: true};
    await wait(150);
  }
  const last = await read();
  return {state: last, stable: false};
};

console.log('DEVROWS ' + JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.dev-row')].map(r => ({label: r.querySelector('span').textContent, value: r.querySelector('b').textContent})))));
const avail = await readShotRead('cortex-shell-ar-available.png');
console.log('AVAIL ' + JSON.stringify(avail));

await p.evaluate(() => { const btn = document.querySelector('#upd-get'); if (btn) btn.click(); });
// poll immediately for a downloading frame
for (let i = 0; i < 200; i++) {
  const t = await p.evaluate(() => { const el = document.querySelector('#upd-line'); return el ? el.textContent : ''; });
  const m = t && t.match(/(\d+)%/);
  if (m && +m[1] >= 25) break;
  await wait(80);
}
const dl = await readShotRead('cortex-shell-ar-downloading.png');
console.log('DL ' + JSON.stringify(dl));
await p.screenshot({path: '/downloads/cortex-shell-ar-full.png'});
// let the download finish so the real checksum + hand-off path runs
for (let i = 0; i < 400; i++) {
  const t = await p.evaluate(() => { const el = document.querySelector('#upd-line'); return el ? el.textContent : ''; });
  if (t && !/%/.test(t)) break;
  await wait(500);
}
await wait(1500);
const end = await readShotRead('cortex-shell-ar-end.png');
console.log('END ' + JSON.stringify(end));
b.disconnect();
