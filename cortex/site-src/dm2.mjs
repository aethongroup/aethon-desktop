import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL:', m); } else console.log('ok  ', m); };

const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';

async function mk(lang, opts = {}) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: opts.w || 412, height: opts.h || 860, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang, noEFP) => {
    // WebView-sim: a browser whose hit-testing over fixed, blurred layers comes back empty
    if (noEFP) { Document.prototype.elementFromPoint = function () { return null; }; Document.prototype.elementsFromPoint = function () { return []; }; }
    localStorage.setItem('aethon_splash_i', '0');
    localStorage.setItem('omni.lang', lang);
    localStorage.setItem('omni.homeScroll', '"pages"');
    localStorage.setItem('omni.pgCols', '3'); localStorage.setItem('omni.pgRows', '2');
    if (localStorage.getItem('omni.pinSites') === null) localStorage.setItem('omni.pinSites', JSON.stringify([{ url: 'https://example.com/', name: 'Example' }]));
  }, lang, !!opts.noEFP);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2200);
  const cdp = await p.createCDPSession();
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: (type === 'touchEnd' || type === 'touchCancel') ? [] : [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
  const drag = async (x0, y0, x1, y1, o = {}) => {
    const steps = o.steps || 12, hold = o.hold || 520;
    await touch('touchStart', x0, y0); await wait(hold);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); await wait(28); }
    await wait(140);
    if (o.mid) await o.mid();
    if (o.cancel) await touch('touchCancel', x1, y1); else await touch('touchEnd', x1, y1);
    await wait(600);
  };
  const grid = () => p.evaluate(() => [...document.querySelectorAll('.pg-track .app-icon')].map(x => x.dataset.app || (x.dataset.site ? 'site:' + x.dataset.site : 'sys:' + x.dataset.sys)));
  const dockToks = () => p.evaluate(() => [...document.querySelectorAll('.os-dock .app-icon')].map(x => x.dataset.sys ? 'sys:' + x.dataset.sys : x.dataset.app));
  const dockRect = () => p.evaluate(() => { const r = document.querySelector('.os-dock').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height }; });
  const center = (sel, idx) => p.evaluate(([sel, idx]) => { const e = [...document.querySelectorAll(sel)][idx]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, [sel, idx]);
  const gridIconCenter = (idx) => center('.pg-track .app-icon', idx);
  return { ctx, p, cdp, touch, drag, grid, dockToks, dockRect, center, gridIconCenter };
}

// ---------------------------------------------------------------- pass A: normal
for (const lang of ['en', 'ar']) {
  for (const noEFP of [false, true]) {
    const tag = lang + (noEFP ? ' [webview-sim: no hit-test]' : '');
    const t = await mk(lang, { noEFP });
    const p = t.p;
    const d0 = await t.dockToks();
    ok(d0.join() === 'sys:phone,sys:web,sys:msg,sys:camera', tag + ' starts with 4 system icons ' + d0.length);
    const g0 = await t.grid();
    ok(g0.length === 18, tag + ' grid starts with 18 (17 apps + 1 pin) = ' + g0.length);

    // 1) drag a grid icon onto the dock, dropping in the GAP between two dock icons
    const dr = await t.dockRect();
    const dIcons = await p.evaluate(() => [...document.querySelectorAll('.os-dock .app-icon')].map(x => { const r = x.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
    const gapX = (dIcons[0].r + dIcons[1].l) / 2;
    const gapY = (dr.top + dr.bottom) / 2;
    const from1 = await t.gridIconCenter(0);
    const addTok = g0[0];
    let sawHi = false;
    await t.drag(from1.x, from1.y, gapX, gapY, { mid: async () => { sawHi = await p.evaluate(() => document.querySelector('.os-dock').classList.contains('im-over')); } });
    const d1 = await t.dockToks();
    ok(sawHi, tag + ' dock highlights while the icon is held over it');
    ok(d1.length === 5 && d1.includes(addTok), tag + ' drop in the dock gap adds it: ' + JSON.stringify(d1));
    ok(await p.evaluate(() => !document.querySelector('.os-dock').classList.contains('im-over')), tag + ' highlight cleared after release');
    const g1 = await t.grid();
    ok(g1.length === 17 && !g1.includes(addTok), tag + ' icon left the grid');
    ok(g1.length + (d1.length - 4) === 18, tag + ' no icon lost (grid+dock apps = 18)');

    // 2) dock is at capacity on this width: a second drop must be refused, not silently dropped
    const capNow = await p.evaluate(() => Math.max(4, Math.min(6, Math.floor((window.innerWidth - 34) / 64))));
    const from2 = await t.gridIconCenter(0);
    await t.drag(from2.x, from2.y, dr.left + 4, (dr.top + dr.bottom) / 2);
    const d2 = await t.dockToks();
    const toastTxt = await p.evaluate(() => { const els = [...document.querySelectorAll('body > div')].filter(d => d.style.position === 'fixed' && d.style.zIndex === '9999').map(d => d.textContent || ''); return els.join('|'); });
    ok(d2.length === capNow, tag + ' full dock refuses a 6th (cap ' + capNow + '): ' + d2.length);
    ok(toastTxt.length > 0, tag + ' shows a dock-full notice: ' + JSON.stringify(toastTxt.slice(0, 40)));
    ok((await t.grid()).length + (d2.length - 4) === 18, tag + ' refused icon stays on the grid');

    // 3) survives reload
    await p.reload({ waitUntil: 'networkidle2' }); await wait(2200);
    const d3 = await t.dockToks();
    ok(d3.join() === d2.join(), tag + ' dock survives reload: ' + JSON.stringify(d3));

    // 4) drag it out of the dock onto an EMPTY grid spot -> dock loses it
    const inDock = await t.center('.os-dock .app-icon[data-app]', 0);
    ok(!!inDock, tag + ' app icon is in the dock after reload');
    const emptySpot = await p.evaluate(() => { const pg = document.querySelector('.pg-page'); const r = pg.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 24 }; });
    await t.drag(inDock.x, inDock.y, emptySpot.x, emptySpot.y);
    const d4 = await t.dockToks();
    ok(d4.length === 4, tag + ' drag out to empty grid space removes it: ' + d4.length);
    const g4 = await t.grid();
    ok(g4.includes(addTok), tag + ' the app is back on the grid');
    ok(g4.length + (d4.length - 4) === 18, tag + ' no icon lost after drag-out');

    // 5) pointercancel while over the dock still adds (WebView gesture capture)
    const from5 = await t.gridIconCenter(0);
    const tok5 = (await t.grid())[0];
    await t.drag(from5.x, from5.y, (dr.left + dr.right) / 2, (dr.top + dr.bottom) / 2, { cancel: true });
    const d5 = await t.dockToks();
    ok(d5.length === 5 && d5.includes(tok5), tag + ' drop still commits when the touch is cancelled over the dock: ' + JSON.stringify(d5));

    await p.screenshot({ path: `/tmp/dm2-${lang}${noEFP ? '-noefp' : ''}.png` });
    await p.close(); await t.ctx.close();
  }
}

// ---------------------------------------------------------------- pass B: bottom-edge drop + capacity on a wide phone
for (const lang of ['en']) {
  const t = await mk(lang, { w: 576, h: 900 });
  const p = t.p;
  const dr = await t.dockRect();
  const g0 = await t.grid();
  const a1 = g0[0], a2 = g0[1], a3 = g0[2];
  // drop right at the very bottom edge of the screen, inside the dock's horizontal span
  const from1 = await t.gridIconCenter(0);
  await t.drag(from1.x, from1.y, (dr.left + dr.right) / 2, 900 - 2);
  let d = await t.dockToks();
  ok(d.length === 5 && d.includes(a1), 'wide: bottom-edge drop adds: ' + JSON.stringify(d));
  // drop on the dock's own padding (left of the first icon, RTL-safe: use right side in ar only)
  const from2 = await t.gridIconCenter(0);
  await t.drag(from2.x, from2.y, dr.left + 3, (dr.top + dr.bottom) / 2);
  d = await t.dockToks();
  ok(d.length === 6 && d.includes(a2), 'wide: padding drop adds up to 6: ' + JSON.stringify(d));
  // now full
  const from3 = await t.gridIconCenter(0);
  await t.drag(from3.x, from3.y, (dr.left + dr.right) / 2, (dr.top + dr.bottom) / 2);
  d = await t.dockToks();
  ok(d.length === 6 && !d.includes(a3), 'wide: 7th refused at cap 6');
  // dock must not overflow the screen
  const ov = await p.evaluate(() => { const r = document.querySelector('.os-dock').getBoundingClientRect(); const kids = [...document.querySelectorAll('.os-dock .app-icon')].map(x => x.getBoundingClientRect()); const maxR = Math.max(...kids.map(k => k.right)), minL = Math.min(...kids.map(k => k.left)); return { box: [r.left, r.right], kids: [minL, maxR], vw: window.innerWidth }; });
  ok(ov.kids[1] <= ov.vw + 1 && ov.kids[0] >= -1, 'wide: dock icons stay on screen ' + JSON.stringify(ov));
  await p.screenshot({ path: '/tmp/dm2-wide.png' });
  await p.close(); await t.ctx.close();
}

console.log('FAILS', JSON.stringify(fails));
await b.close();
