import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL:', m); } else console.log('ok  ', m); };
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';

for (const [lang, theme, w, h] of [['en', 'emerald', 412, 860], ['ar', 'frost', 360, 640]]) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 140)));
  await p.setUserAgent(UA);
  await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang, theme) => {
    localStorage.clear();sessionStorage.setItem('omni.unlocked','1');
    localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', lang);
    localStorage.setItem('omni.theme', JSON.stringify(theme)); localStorage.setItem('omni.homeScroll', '"pages"');
    window.__copied = '';
    try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true }); } catch {}
    try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch {}
  }, lang, theme);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2200);
  const tag = lang + '/' + theme + '/' + w;
  const T = (en, ar) => (lang === 'ar' ? ar : en);

  const longPress = async (sel, ms = 520) => {
    const pt = await p.$eval(sel, el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await wait(ms); await p.mouse.up(); await wait(340);
  };
  const menuInfo = () => p.evaluate(() => {
    const m = document.querySelector('.icon-menu');
    if (!m) return null;
    const r = m.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: window.innerWidth, vh: window.innerHeight,
      labels: [...m.querySelectorAll('button')].map(b => b.innerText.trim()),
      acts: [...m.querySelectorAll('button')].map(b => b.dataset.a),
      minH: Math.min(...[...m.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().height))),
      sep: m.querySelectorAll('.im-sep').length, scrim: !!document.querySelector('.im-scrim') };
  });
  const clickA = async (a) => { await p.click(`.icon-menu button[data-a="${a}"]`); await wait(420); };
  const menuOpen = () => p.evaluate(() => !!document.querySelector('.icon-menu'));

  // ---- 1. long-press a grid icon
  await longPress('.pg-track .app-icon[data-app="files"], .os-grid .app-icon[data-app="files"]');
  let mi = await menuInfo();
  ok(!!mi, tag + ' long-press on a home icon opens the menu');
  ok(mi && mi.scrim, tag + ' menu has a tap-away layer');
  ok(mi && mi.labels[0] === T('Open', 'فتح') && mi.acts[0] === 'open', tag + ' first row is Open: ' + JSON.stringify(mi && mi.labels));
  ok(mi && mi.acts.includes('info') && mi.acts.includes('share') && mi.acts.includes('hide'), tag + ' menu has App info, Share and Remove from home: ' + JSON.stringify(mi && mi.acts));
  ok(mi && mi.acts.includes('dock') && mi.acts.includes('tidy'), tag + ' menu has Add to dock and Tidy up home: ' + JSON.stringify(mi && mi.acts));
  ok(mi && mi.w <= 240 && mi.minH >= 36, tag + ' rows are compact but tappable (w=' + (mi && mi.w) + ', minH=' + (mi && mi.minH) + ')');
  ok(mi && mi.x >= 8 && mi.y >= 8 && mi.x + mi.w <= mi.vw - 8 && mi.y + mi.h <= mi.vh - 8, tag + ' menu stays inside the screen: ' + JSON.stringify(mi));
  await p.screenshot({ path: `/tmp/menu-${lang}.png` });

  // ---- 2. App info
  await clickA('info');
  const ai = await p.evaluate(() => {
    const s = document.querySelector('.ai-sheet');
    if (!s) return null;
    const r = s.getBoundingClientRect();
    return { name: s.querySelector('.ai-ht b').textContent.trim(), kind: s.querySelector('.ai-ht span').textContent.trim(),
      rows: [...s.querySelectorAll('.ai-rows dt')].map(d => d.textContent.trim()),
      vals: [...s.querySelectorAll('.ai-rows dd')].map(d => d.textContent.trim()),
      acts: [...s.querySelectorAll('.ai-acts button')].map(b => b.textContent.trim()),
      inScreen: r.left >= 0 && r.right <= window.innerWidth + 1 && r.top >= 0 && r.bottom <= window.innerHeight + 1 };
  });
  ok(!!ai, tag + ' App info opens');
  ok(ai && ai.name.length > 2 && ai.kind.length > 2, tag + ' App info shows name and kind: ' + JSON.stringify([ai && ai.name, ai && ai.kind]));
  ok(ai && ai.rows.length >= 2 && /v5\d\d/.test(ai.vals.join(' ')), tag + ' App info lists version and data: ' + JSON.stringify(ai && ai.rows) + ' ' + JSON.stringify(ai && ai.vals));
  ok(ai && ai.inScreen, tag + ' App info card fits the screen');
  ok(ai && ai.acts.some(x => x === T('Open', 'فتح')) && ai.acts.some(x => x === T('Share', 'مشاركة')), tag + ' App info has Open and Share: ' + JSON.stringify(ai && ai.acts));
  await p.screenshot({ path: `/tmp/appinfo-${lang}.png` });
  // close the info card
  await p.click('.ai-sheet .ai-x'); await wait(300);
  ok(!(await p.evaluate(() => !!document.querySelector('.ai-sheet'))), tag + ' App info closes with the X');

  // ---- 3. Share copies the deep link
  await longPress('.pg-track .app-icon[data-app="files"], .os-grid .app-icon[data-app="files"]');
  await clickA('share'); await wait(300);
  const copied = await p.evaluate(() => window.__copied);
  ok(/#\/app\/files$/.test(copied || ''), tag + ' Share produces the app link: ' + copied);
  const toastTxt = await p.evaluate(() => { const t = document.querySelector('.im-toast'); return t ? t.textContent : ''; });
  ok(toastTxt === T('Link copied', 'تم نسخ الرابط'), tag + ' Share says the link was copied: ' + toastTxt);

  // ---- 4. tap-away closes
  await longPress('.pg-track .app-icon[data-app="files"], .os-grid .app-icon[data-app="files"]');
  ok(await menuOpen(), tag + ' menu reopens');
  await p.mouse.click(w / 2, h - 6); await wait(300);
  ok(!(await menuOpen()), tag + ' tapping away closes the menu');

  // ---- 5. dock icon menu: no share, no remove from home
  await longPress('.os-dock .app-icon[data-sys="phone"]');
  const dm = await menuInfo();
  ok(!!dm && dm.acts.includes('undock') && !dm.acts.includes('share') && !dm.acts.includes('hide'), tag + ' dock menu offers Remove from dock only: ' + JSON.stringify(dm && dm.acts));
  ok(dm && dm.y + dm.h <= dm.vh - 8 && dm.y >= 8, tag + ' dock menu stays on screen: ' + JSON.stringify(dm && { y: dm.y, h: dm.h, vh: dm.vh }));
  await p.screenshot({ path: `/tmp/menu-dock-${lang}.png` });
  await p.mouse.click(w / 2, 40); await wait(250);

  // ---- 6. add to dock
  await longPress('.pg-track .app-icon[data-app="market"], .os-grid .app-icon[data-app="market"]');
  await clickA('dock'); await wait(400);
  const dockHas = await p.evaluate(() => [...document.querySelectorAll('.os-dock .app-icon')].some(b => b.dataset.app === 'market'));
  ok(dockHas, tag + ' Add to dock puts the icon in the dock');

  // ---- 6b. dock icon goes back to the grid through Remove from dock
  await longPress('.os-dock .app-icon[data-app="market"]');
  await clickA('undock'); await wait(500);
  const backOnGrid = await p.evaluate(() => !!document.querySelector('.pg-track .app-icon[data-app="market"], .os-grid .app-icon[data-app="market"]'));
  ok(backOnGrid, tag + ' Remove from dock puts the icon back on the grid');

  // ---- 7. remove from home + restore from Settings
  await longPress('.pg-track .app-icon[data-app="market"], .os-grid .app-icon[data-app="market"]');
  await clickA('hide'); await wait(600);
  const gone = await p.evaluate(() => !document.querySelector('.app-icon[data-app="market"]'));
  ok(gone, tag + ' Remove from home takes the icon off the home screen');
  await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(900);
  const restore = await p.evaluate(() => {
    const b = document.querySelector('[data-showapp="market"]');
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    return b.textContent.trim();
  });
  ok(!!restore, tag + ' Settings lists the hidden app with a restore chip: ' + restore);
  await p.evaluate(() => document.querySelector('[data-showapp="market"]').click()); await wait(700);
  const back = await p.evaluate(() => !!document.querySelector('.app-icon[data-app="market"]'));
  ok(back, tag + ' Restore puts the icon back on the home screen');
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(500);

  // ---- 8. drag still reorders and does not open the menu
  const before = await p.evaluate(() => (JSON.parse(localStorage.getItem('omni.iconOrder') || 'null') || []).slice(0, 3));
  const from = await p.$eval('.pg-track .app-icon[data-app="browser"], .os-grid .app-icon[data-app="browser"]', el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const to = await p.$eval('.pg-track .app-icon[data-app="world"], .os-grid .app-icon[data-app="world"]', el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.move(from.x, from.y); await p.mouse.down(); await wait(480);
  for (let i = 1; i <= 6; i++) { await p.mouse.move(from.x + (to.x - from.x) * i / 6, from.y + (to.y - from.y) * i / 6); await wait(60); }
  await wait(120); await p.mouse.up(); await wait(500);
  const after = await p.evaluate(() => (JSON.parse(localStorage.getItem('omni.iconOrder') || 'null') || []).slice(0, 3));
  const dragged = JSON.stringify(before) !== JSON.stringify(after);
  ok(dragged && !(await menuOpen()), tag + ' drag still reorders icons and opens no menu: ' + JSON.stringify(before) + ' -> ' + JSON.stringify(after));

  // ---- 9. no leftovers
  const leftovers = await p.evaluate(() => ({ lift: document.querySelectorAll('.im-lift').length, scrim: document.querySelectorAll('.im-scrim').length, menu: document.querySelectorAll('.icon-menu').length, over: document.documentElement.scrollWidth > window.innerWidth + 2 }));
  ok(leftovers.lift === 0 && leftovers.scrim === 0 && leftovers.menu === 0, tag + ' no leftover menu, scrim or lifted icon: ' + JSON.stringify(leftovers));
  ok(!leftovers.over, tag + ' no sideways page overflow');
  ok(errs.length === 0, tag + ' no page errors: ' + JSON.stringify(errs.slice(0, 3)));
  await p.close(); await ctx.close();
}
console.log('FAILS', JSON.stringify(fails));
await b.close();
