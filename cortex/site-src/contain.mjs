// Viewport containment: every visible element's box must sit inside the viewport. This is the class
// that produced the dock covering the last row and the search pill running off the right edge.
import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE = process.env.BASE || 'http://localhost:8899';
const lang = process.env.LANG_UI || 'ar';
const W = +(process.env.W || 390), H = +(process.env.H || 844);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.evaluateOnNewDocument(l => {
  localStorage.setItem('omni.lang', l); localStorage.setItem('omni.welcome', '1');
  sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
}, lang);
await p.goto(BASE + '/?lang=' + lang + '&cb=' + Date.now(), { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);

const res = await p.evaluate(() => {
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  const outside = [], overlapped = [];
  const desc = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '');
  for (const el of document.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const overR = Math.round(r.right - vw), overL = Math.round(-r.left);
    if (overR > 1 || overL > 1) outside.push({ el: desc(el), overR, overL, w: Math.round(r.width), x: Math.round(r.left) });
  }
  // does the dock sit over grid content, and is the last row reachable?
  const dock = document.querySelector('.os-dock');
  const grid = document.querySelector('.os-grid');
  const scroller = document.querySelector('.pg-track') || document.querySelector('#screen');
  let dockInfo = null;
  if (dock && grid && scroller) {
    const dr = dock.getBoundingClientRect(), gr = grid.getBoundingClientRect();
    const sr = scroller.getBoundingClientRect();
    const padB = parseFloat(getComputedStyle(grid).paddingBottom || 0) + parseFloat(getComputedStyle(scroller).paddingBottom || 0);
    const tiles = [...grid.querySelectorAll('.app-icon')];
    const last = tiles[tiles.length - 1];
    const lr = last ? last.getBoundingClientRect() : null;
    dockInfo = {
      dockTop: Math.round(dr.top), dockH: Math.round(dr.height), dockBottom: Math.round(dr.bottom),
      gridBottom: Math.round(gr.bottom), scrollerBottom: Math.round(sr.bottom), gridPadBottom: padB,
      lastTileTop: lr ? Math.round(lr.top) : null, lastTileBottom: lr ? Math.round(lr.bottom) : null,
      lastTileUnderDock: lr ? Math.round(lr.bottom - dr.top) : null,
      scrollable: scroller.scrollHeight > scroller.clientHeight,
      scrollMax: scroller.scrollHeight - scroller.clientHeight,
      name: last ? last.textContent.trim().slice(0, 20) : '',
    };
  }
  return { vw, vh, outside: outside.slice(0, 18), dockInfo };
});
console.log(JSON.stringify(res, null, 1));
await p.screenshot({ path: `/tmp/contain-${lang}-${W}.png` });
await b.close();
