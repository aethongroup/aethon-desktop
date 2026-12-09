import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL:', m); } else console.log('ok  ', m); };
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';

// A stand-in for the Android shell: two phone apps, one with artwork, one without (letter fallback).
const ICON = 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="#1f6fd0"/><path d="M24 12v24l8-6-8-6 8-6-8-6z" fill="#fff"/></svg>'
).toString('base64');

for (const [lang, theme, w, h] of [['en', 'emerald', 412, 860], ['ar', 'frost', 360, 800]]) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 140)));
  await p.setUserAgent(UA);
  await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang, theme, ICON) => {
    if (!sessionStorage.getItem('at-init')) { localStorage.clear();sessionStorage.setItem('omni.unlocked','1'); sessionStorage.setItem('at-init', '1'); }
    localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', lang);
    localStorage.setItem('omni.theme', JSON.stringify(theme)); localStorage.setItem('omni.homeScroll', '"pages"');
    window.__calls = [];
    window.OmniNative = {
      listApps: () => JSON.stringify([
        { package: 'com.mediatek.bluetooth', label: 'Bluetooth File Transfer', system: false },
        { package: 'com.example.plain', label: 'Plain App', system: false },
      ]),
      getIcon: (pkg) => (pkg === 'com.mediatek.bluetooth' ? ICON : ''),
      launch: (pkg) => window.__calls.push(['launch', pkg]),
      appInfo: (pkg) => window.__calls.push(['appInfo', pkg]),
      uninstall: (pkg) => window.__calls.push(['uninstall', pkg]),
      isLauncher: () => false,
      shareText: (t) => { window.__calls.push(['share', t]); return true; },
    };
  }, lang, theme, ICON);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2400);
  const tag = lang + '/' + theme + '/' + w;
  const T = (en, ar) => (lang === 'ar' ? ar : en);

  await p.$eval('.app-icon.native[data-pkg="com.mediatek.bluetooth"]', el => el.scrollIntoView({ block: 'center' }));
  await wait(700);

  // ---- 1. phone-app tiles carry no glass tile
  const tile = await p.evaluate(() => {
    const t = document.querySelector('.app-icon.native[data-pkg="com.mediatek.bluetooth"]');
    if (!t) return null;
    const it = t.querySelector('.itile'); const img = t.querySelector('img');
    const cs = getComputedStyle(it); const r = it.getBoundingClientRect();
    return { bg: cs.backgroundColor, bgImg: cs.backgroundImage, shadow: cs.boxShadow, clip: cs.clipPath,
      w: Math.round(r.width), h: Math.round(r.height), hasImg: !!img, imgW: img ? Math.round(img.getBoundingClientRect().width) : 0,
      label: (t.querySelector('.ai-name') || {}).textContent || '' };
  });
  ok(!!tile, tag + ' phone-app tile renders with the stub bridge');
  ok(tile && tile.bg === 'rgba(0, 0, 0, 0)' && tile.bgImg === 'none' && tile.shadow === 'none' && tile.clip === 'none',
    tag + ' no glass tile behind the phone app icon: ' + JSON.stringify(tile && { bg: tile.bg, bgImg: tile.bgImg, shadow: tile.shadow, clip: tile.clip }));
  ok(tile && tile.hasImg && tile.imgW >= tile.w - 2, tag + ' the app artwork fills the tile (' + (tile && tile.imgW) + '/' + (tile && tile.w) + ')');
  ok(tile && tile.label === 'Bluetooth File Transfer', tag + ' label still shows: ' + (tile && tile.label));

  // ---- 2. letter fallback keeps a readable backdrop
  const fb = await p.evaluate(() => {
    const t = document.querySelector('.app-icon.native[data-pkg="com.example.plain"]');
    const f = t && t.querySelector('.nt-fallback');
    if (!f) return null;
    const cs = getComputedStyle(f);
    return { text: f.textContent.trim(), bg: cs.backgroundColor, color: cs.color };
  });
  ok(fb && fb.text === 'P' && fb.bg !== 'rgba(0, 0, 0, 0)', tag + ' a phone app without artwork gets a readable letter tile: ' + JSON.stringify(fb));

  // ---- 3. long-press a phone app: launcher menu with the real intents
  const pt = await p.$eval('.app-icon.native[data-pkg="com.mediatek.bluetooth"]', el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await wait(700); await p.mouse.up(); await wait(400);
  const menu = await p.evaluate(() => { const m = document.querySelector('.icon-menu'); return m ? { acts: [...m.querySelectorAll('button')].map(b => b.dataset.a), labels: [...m.querySelectorAll('button')].map(b => b.innerText.trim()) } : null; });
  ok(!!menu, tag + ' long-press on a phone app opens the menu');
  ok(menu && ['open', 'info', 'pin', 'sysinfo', 'un'].every(a => menu.acts.includes(a)), tag + ' phone-app menu has App info, System app info, Uninstall, Add to home: ' + JSON.stringify(menu && menu.acts));
  await p.screenshot({ path: `/tmp/native-menu-${lang}.png` });

  await p.click('.icon-menu button[data-a="info"]'); await wait(400);
  const info = await p.evaluate(() => { const s = document.querySelector('.ai-sheet'); return s ? { name: s.querySelector('.ai-ht b').textContent.trim(), kind: s.querySelector('.ai-ht span').textContent.trim(), rows: [...s.querySelectorAll('.ai-rows dt')].map(d => d.textContent.trim()), acts: [...s.querySelectorAll('.ai-acts button')].map(b => b.textContent.trim()) } : null; });
  ok(info && info.name === 'Bluetooth File Transfer' && info.kind === T('Phone app', 'تطبيق الهاتف'), tag + ' phone-app info card: ' + JSON.stringify(info && [info.name, info.kind]));
  ok(info && info.rows.includes(T('Package', 'الحزمة')) && info.acts.includes(T('System app info', 'معلومات التطبيق في النظام')), tag + ' info card offers the real Android app info: ' + JSON.stringify(info && info.rows) + ' ' + JSON.stringify(info && info.acts));
  await p.screenshot({ path: `/tmp/native-info-${lang}.png` });
  await p.click('.ai-sheet .ai-acts button[data-a="sysinfo"]'); await wait(350);
  const calledInfo = await p.evaluate(() => JSON.stringify(window.__calls));
  ok(/\["appInfo","com.mediatek.bluetooth"\]/.test(calledInfo), tag + ' System app info calls the shell intent: ' + calledInfo);

  // ---- 4. uninstall goes through the shell
  await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await wait(700); await p.mouse.up(); await wait(350);
  await p.click('.icon-menu button[data-a="un"]'); await wait(350);
  ok(/\["uninstall","com.mediatek.bluetooth"\]/.test(await p.evaluate(() => JSON.stringify(window.__calls))), tag + ' Uninstall calls the shell intent');

  // ---- 5. a pinned phone app renders in My apps
  await p.evaluate(() => localStorage.setItem('omni:pinned', JSON.stringify(['com.mediatek.bluetooth'])));
  await p.reload({ waitUntil: 'networkidle2' }); await wait(2500);
  console.log('DBG', tag, JSON.stringify(await p.evaluate(() => ({ pinned: localStorage.getItem('omni:pinned'), pins: !!document.querySelector('#home-pins'), pinHtml: (document.querySelector('#home-pins') || {}).innerHTML ? 'YES' : 'EMPTY', tiles: [...document.querySelectorAll('.app-icon.native')].map(t => t.parentElement && (t.parentElement.id || t.parentElement.className)) }))));
  await p.$eval('#home-pins .app-icon.native, .app-icon.native', el => el.scrollIntoView({ block: 'center' })); await wait(700);
  const pinTile = await p.evaluate(() => {
    const t = document.querySelector('#home-pins .app-icon.native[data-pkg="com.mediatek.bluetooth"]');
    if (!t) return null;
    const it = t.querySelector('.itile'); const cs = getComputedStyle(it);
    return { bg: cs.backgroundColor, bgImg: cs.backgroundImage, shadow: cs.boxShadow, label: (t.querySelector('.ai-name') || {}).textContent || '', img: !!t.querySelector('img') };
  });
  ok(!!pinTile, tag + ' a pinned phone app renders in My apps');
  ok(pinTile && pinTile.bg === 'rgba(0, 0, 0, 0)' && pinTile.bgImg === 'none' && pinTile.shadow === 'none' && pinTile.img, tag + ' the pinned tile has no glass either: ' + JSON.stringify(pinTile));
  const dup = await p.evaluate(() => document.querySelectorAll('.pg-page .app-icon.native').length);
  ok(dup === 0, tag + ' pages mode does not duplicate the phone apps into the pages: ' + dup);

  // ---- 6. a pinned phone app still shows clean, with no glass
  const clean = await p.evaluate(() => {
    const t = document.querySelector('.app-icon.native[data-pkg="com.mediatek.bluetooth"]');
    const it = t && t.querySelector('.itile'); if (!it) return null;
    const cs = getComputedStyle(it); return { bg: cs.backgroundColor, bgImg: cs.backgroundImage, shadow: cs.boxShadow };
  });
  ok(clean && clean.bg === 'rgba(0, 0, 0, 0)' && clean.bgImg === 'none' && clean.shadow === 'none', tag + ' still clean after pinning: ' + JSON.stringify(clean));
  await p.screenshot({ path: `/tmp/native-home-${lang}.png` });
  ok(errs.length === 0, tag + ' no page errors: ' + JSON.stringify(errs.slice(0, 3)));
  await p.close(); await ctx.close();
}
console.log('FAILS', JSON.stringify(fails));
await b.close();
