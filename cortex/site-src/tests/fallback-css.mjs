/* The shell without its stylesheet.
   app.css is one file fetched over the network, and a fetch can fail: offline, a captive portal, a proxy
   that eats it, a cache that serves a truncated body. When it does, the page must still be legible and
   usable rather than a column of unstyled text on white. That has to be carried by an inline critical
   block in the head, because a second stylesheet fails for the same reason the first one did.
   This test loads the page with /app.css aborted and asserts what a person would see, at two widths:
   a phone must not be handed a desktop window frame, and a desktop must keep its bar.
   Usage: node tests/fallback-css.mjs [url]   (default: the local build served on 8793) */
import puppeteer from 'puppeteer-core';

const url = process.argv[2] || 'http://127.0.0.1:8793/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=1'] });
let blocked = 0;

async function probe(vp) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; CPH2591) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36');
  await p.setViewport(vp);
  await p.setRequestInterception(true);
  p.on('request', (r) => { if (/\/app\.css(\?|$)/.test(r.url())) { blocked++; r.abort(); } else r.continue(); });
  // domcontentloaded, not networkidle2: a PWA keeps a service worker and long-lived connections open, so it
  // never goes idle and networkidle2 is a timeout waiting to happen (it killed two runs on 2026-12-08).
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.evaluate(() => document.getElementById('cortexopen')?.remove());
  await wait(3500);
  const seen = await p.evaluate(() => {
    const bg = getComputedStyle(document.body).backgroundColor;
    const fg = getComputedStyle(document.body).color;
    const lum = (c) => { const m = c.match(/\d+/g) || [0, 0, 0]; return (0.2126 * +m[0] + 0.7152 * +m[1] + 0.0722 * +m[2]) / 255; };
    const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) }; };
    const chrome = (sel) => { const e = document.querySelector(sel); if (!e) return { present: false, hidden: true };
      const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
      return { present: true, display: cs.display, h: Math.round(r.height), hidden: cs.display === 'none' || r.height === 0 }; };
    const icons = [...document.querySelectorAll('.app-icon')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 20; });
    // Every tile is measured against its own box, with the longest label in the set: a fallback that spills
    // "Developer Accounts" past the tile edge is the state a person actually sees when the sheet fails.
    const spill = icons.map((e) => {
      const t = e.getBoundingClientRect();
      const lab = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ')
        || e.textContent.trim();
      const range = document.createRange(); range.selectNodeContents(e);
      const r = range.getBoundingClientRect();
      return { lab, overW: +(r.width - (t.width - 4)).toFixed(1), overH: +(r.height - (t.height - 4)).toFixed(1) };
    }).filter((x) => x.overW > 0.5 || x.overH > 0.5);
    return { bg, fg, bgLum: +lum(bg).toFixed(3), fgLum: +lum(fg).toFixed(3),
      search: box('#hs-input'), grid: box('.app-grid'), icons: icons.length, spill,
      topbar: chrome('#topbar'), taskbar: chrome('#taskbar'), ui: document.body.dataset.ui || null,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
  });
  await p.close();
  return seen;
}

const phone = await probe({ width: 360, height: 740, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const desk = await probe({ width: 1280, height: 800, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

const fail = [];
if (phone.bgLum > 0.25) fail.push('the page background is ' + phone.bg + ', which is light: a missing stylesheet left a white page');
if (phone.fgLum < 0.55) fail.push('the text colour is ' + phone.fg + ', which is not readable on a dark page');
if (!phone.search || phone.search.w < 100 || phone.search.h < 24) fail.push('the search box is not laid out: ' + JSON.stringify(phone.search));
if (!phone.grid || phone.grid.h < 100) fail.push('the app grid has no height: ' + JSON.stringify(phone.grid));
if (phone.icons < 8) fail.push('only ' + phone.icons + ' app tiles are laid out');
if (phone.overflowX) fail.push('the page scrolls sideways without its stylesheet');
if (phone.spill.length) fail.push(phone.spill.length + ' tile(s) let their label run past the tile edge: ' + phone.spill.map((x) => x.lab + ' by ' + Math.max(x.overW, x.overH) + 'px').join(', '));
if (!phone.topbar.hidden) fail.push('at 360 the fallback still draws the desktop top bar (' + JSON.stringify(phone.topbar) + ', ui=' + phone.ui + ')');
if (!phone.taskbar.hidden) fail.push('at 360 the fallback still draws the taskbar (' + JSON.stringify(phone.taskbar) + ')');
if (desk.topbar.hidden) fail.push('at 1280 the fallback has no top bar (' + JSON.stringify(desk.topbar) + ', ui=' + desk.ui + '): the hiding rule went too far');
console.log('phone 360: ' + JSON.stringify(phone));
console.log('desktop 1280: ' + JSON.stringify({ ui: desk.ui, topbar: desk.topbar, taskbar: desk.taskbar, overflowX: desk.overflowX }));
console.log('fallback: blocked ' + blocked + ' app.css request(s)');
console.log(fail.length ? 'FAIL: ' + fail.join('; ') : 'PASS: legible at both widths, no desktop chrome on the phone, top bar kept on the desktop');
await b.close();
process.exit(fail.length ? 1 : 0);
