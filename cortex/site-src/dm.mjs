import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log("FAIL:", m); } };

for (const lang of ['en', 'ar']) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
  await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang) => {
    localStorage.setItem('aethon_splash_i', '0');
    localStorage.setItem('omni.lang', lang);
    localStorage.setItem('omni.homeScroll', '"pages"');
    localStorage.setItem('omni.pgCols', '3'); localStorage.setItem('omni.pgRows', '2');
    if (localStorage.getItem('omni.pinSites') === null) localStorage.setItem('omni.pinSites', JSON.stringify([{ url: 'https://example.com/', name: 'Example' }]));
  }, lang);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2200);
  const cdp = await p.createCDPSession();
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
  const drag = async (x0, y0, x1, y1, holdMs = 520) => {
    await touch('touchStart', x0, y0); await wait(holdMs);
    const steps = 12;
    for (let i = 1; i <= steps; i++) { await touch('touchMove', x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); await wait(28); }
    await wait(120); await touch('touchEnd', x1, y1); await wait(500);
  };
  const order = () => p.evaluate(() => [...document.querySelectorAll('.pg-track .app-icon')].map(b => b.dataset.app || (b.dataset.site ? 'site:' + b.dataset.site : b.dataset.sys)));
  const dockToks = () => p.evaluate(() => [...document.querySelectorAll('.os-dock .app-icon')].map(b => b.dataset.sys ? 'sys:' + b.dataset.sys : b.dataset.app));
  const center = async (sel, idx) => p.evaluate(([sel, idx]) => { const els = [...document.querySelectorAll(sel)]; const e = els[idx]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, [sel, idx]);
  const pageIdx = () => p.evaluate(() => { const t = document.querySelector('.pg-track'); return Math.round(Math.abs(t.scrollLeft) / (t.clientWidth || 1)); });

  const o0 = await order();
  ok(o0.length === 18, lang + ' 17 apps + 1 pin = ' + o0.length);
  ok(o0[o0.length - 1].startsWith('site:'), lang + ' pin last by default');

  // 1) reorder within grid: drag icon 1 onto icon 4
  const from = await center('.pg-track .app-icon', 1), to = await center('.pg-track .app-icon', 4);
  const movedTok = o0[1];
  await drag(from.x, from.y, to.x, to.y);
  const o1 = await order();
  ok(o1.indexOf(movedTok) !== 1, lang + ' grid reorder moved icon: ' + o1.indexOf(movedTok));
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('omni.iconOrder') || '[]'));
  ok(JSON.stringify(saved) === JSON.stringify(o1), lang + ' iconOrder persisted matches DOM');

  // 2) persists across reload
  await p.reload({ waitUntil: 'networkidle2' }); await wait(2200);
  const o2 = await order();
  ok(JSON.stringify(o2) === JSON.stringify(o1), lang + ' order survives reload');

  // 3) drag an app into the dock
  const g2 = await center('.pg-track .app-icon[data-app]', 2);
  const appTok = o2[2].startsWith('site:') ? o2[3] : o2[2];
  const dockC = await p.evaluate(() => { const r = document.querySelector('.os-dock').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await drag(g2.x, g2.y, dockC.x, dockC.y);
  const d1 = await dockToks();
  ok(d1.length === 5, lang + ' dock now 5 = ' + d1.length);
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('omni.dockItems') || '[]'))).length === 5, lang + ' dockItems persisted');
  await p.reload({ waitUntil: 'networkidle2' }); await wait(2200);
  ok((await dockToks()).length === 5, lang + ' dock survives reload');

  // 4) drag it back out of the dock onto a grid icon
  const dToks = await dockToks();
  const inDockApp = await center('.os-dock .app-icon[data-app]', 0);
  ok(!!inDockApp, lang + ' app icon present in dock');
  const g3 = await center('.pg-track .app-icon[data-app]', 3);
  await drag(inDockApp.x, inDockApp.y, g3.x, g3.y);
  const d2 = await dockToks();
  ok(d2.length === 4, lang + ' dock back to 4 = ' + d2.length);

  // 5) long-press without move -> sheet with menu
  const g0c = await center('.pg-track .app-icon', 0);
  await touch('touchStart', g0c.x, g0c.y); await wait(560); await touch('touchEnd', g0c.x, g0c.y); await wait(400);
  const sheetBtns = await p.evaluate(() => { const s = document.querySelector('.nt-sheet'); return s ? [...s.querySelectorAll('button')].map(x => x.dataset.a) : null; });
  ok(sheetBtns && sheetBtns.includes('dock') && sheetBtns.includes('tidy') && sheetBtns.includes('open'), lang + ' sheet options ' + JSON.stringify(sheetBtns));
  await p.evaluate(() => { const s = document.querySelector('.nt-sheet'); s && s.querySelector('[data-a=x]').click(); }); await wait(200);

  // 6) site pin sheet has Remove (pin is on the last page: page through via the dots)
  const goPage = async (k) => { await p.evaluate((k) => { const d = document.querySelectorAll('.pg-dots i')[k]; d && d.click(); }, k); await wait(700); };
  const nPages = await p.evaluate(() => document.querySelectorAll('.pg-page').length);
  for (let k = 1; k < nPages; k++) await goPage(k);
  console.log(lang, 'pages', nPages, 'curpage', await pageIdx(), 'pins', await p.evaluate(() => document.querySelectorAll('.pg-track .app-icon.site-pin').length), 'order', JSON.stringify(await order()));
  const pinC = await center('.pg-track .app-icon.site-pin', 0);
  ok(!!pinC, lang + ' site pin present');
  await touch('touchStart', pinC.x, pinC.y); await wait(560); await touch('touchEnd', pinC.x, pinC.y); await wait(400);
  const pinBtns = await p.evaluate(() => { const s = document.querySelector('.nt-sheet'); return s ? [...s.querySelectorAll('button')].map(x => x.dataset.a) : null; });
  ok(pinBtns && pinBtns.includes('remove'), lang + ' pin sheet has remove ' + JSON.stringify(pinBtns));
  await p.evaluate(() => document.querySelector('.nt-sheet [data-a=remove]').click()); await wait(600);
  ok((await order()).every(x => !x.startsWith('site:')), lang + ' pin removed');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('omni.pinSites') || '[]').length === 0), lang + ' pinSites empty');

  // 7) tidy up resets to default order
  await p.evaluate(() => { const cur = JSON.parse(localStorage.getItem('omni.iconOrder')); localStorage.setItem('omni.iconOrder', JSON.stringify([...cur].reverse())); });
  await p.reload({ waitUntil: 'networkidle2' }); await wait(2200);
  const g0d = await center('.pg-track .app-icon', 0);
  await touch('touchStart', g0d.x, g0d.y); await wait(560); await touch('touchEnd', g0d.x, g0d.y); await wait(400);
  await p.evaluate(() => document.querySelector('.nt-sheet [data-a=tidy]').click()); await wait(800);
  const tidySaved = await p.evaluate(() => localStorage.getItem('omni.iconOrder'));
  ok(tidySaved === null, lang + ' tidy clears iconOrder');
  const oDefault = await order();
  const wantTidy = JSON.stringify(o0.filter(x => !x.startsWith('site:')));
  if (JSON.stringify(oDefault) !== wantTidy) console.log(lang, 'TIDY got', JSON.stringify(oDefault), 'want', wantTidy);
  ok(JSON.stringify(oDefault) === wantTidy, lang + ' tidy restores default order');
  ok((await dockToks()).join() === 'sys:phone,sys:web,sys:msg,sys:camera', lang + ' tidy restores default dock');
  await goPage(0);

  // 8) edge dwell flips exactly one page at a time (next-page edge: right in LTR, left in RTL)
  const edgeX = lang === 'ar' ? 5 : 407;
  const ic = await center('.pg-track .app-icon', 0);
  await touch('touchStart', ic.x, ic.y); await wait(520);
  await touch('touchMove', edgeX - 1, 400); await wait(80); await touch('touchMove', edgeX, 400);
  const samples = []; for (let i = 0; i < 22; i++) { await wait(100); samples.push(await pageIdx()); }
  const firstMoved = samples.find(v => v > 0);
  ok(firstMoved === 1, lang + ' edge dwell first moves exactly one page: ' + JSON.stringify(samples));
  let jumped = false; for (let i = 1; i < samples.length; i++) if (Math.abs(samples[i] - samples[i - 1]) > 1) jumped = true;
  ok(!jumped, lang + ' never jumps more than one page per dwell: ' + JSON.stringify(samples));
  ok(Math.max(...samples) >= 1, lang + ' edge dwell does flip pages: ' + JSON.stringify(samples));
  await touch('touchEnd', edgeX, 400); await wait(400);

  // 9) fast fling never skips pages: back to page 0 then a hard swipe toward the next page
  await p.evaluate(() => { const t = document.querySelector('.pg-track'); t.scrollTo({ left: 0 }); }); await wait(500);
  const sx = lang === 'ar' ? 30 : 380, ex = lang === 'ar' ? 380 : 20;
  await touch('touchStart', sx, 500);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', sx + (ex - sx) * i / 6, 500); await wait(14); }
  await touch('touchEnd', ex, 500); await wait(1200);
  const pgF = await pageIdx();
  ok(pgF <= 1, lang + ' fling clamped to one page: ' + pgF);

  await p.screenshot({ path: `/tmp/dm-${lang}.png` });
  await p.close(); await ctx.close();
}
console.log('FAILS', JSON.stringify(fails));
await b.close();
