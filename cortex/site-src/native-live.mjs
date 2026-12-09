import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL:', m); } else console.log('ok  ', m); };
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';
const ICON = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="#1f6fd0"/><path d="M24 12v24l8-6-8-6 8-6-8-6z" fill="#fff"/></svg>').toString('base64');
for (const [lang, theme, w, h] of [['en', 'emerald', 412, 860], ['ar', 'frost', 360, 800]]) {
  const ctx = await b.createBrowserContext(); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 120)));
  await p.setUserAgent(UA); await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang, theme, ICON) => {
    localStorage.clear();sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', lang);
    localStorage.setItem('omni.theme', JSON.stringify(theme)); localStorage.setItem('omni.homeScroll', '"pages"');
    window.OmniNative = { listApps: () => JSON.stringify([{ package: 'com.mediatek.bluetooth', label: 'Bluetooth File Transfer' }, { package: 'com.example.plain', label: 'Plain App' }]), getIcon: (k) => (k === 'com.mediatek.bluetooth' ? ICON : ''), launch() {}, appInfo() {}, uninstall() {}, isLauncher: () => false };
  }, lang, theme, ICON);
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' }); await wait(3200);
  const tag = lang + '/' + w;
  const t = await p.evaluate(() => {
    const el = document.querySelector('.app-icon.native[data-pkg="com.mediatek.bluetooth"]');
    if (!el) return null;
    const it = el.querySelector('.itile'); const cs = getComputedStyle(it); const img = el.querySelector('img');
    return { bg: cs.backgroundColor, bgImg: cs.backgroundImage, shadow: cs.boxShadow, img: !!img, imgW: img ? Math.round(img.getBoundingClientRect().width) : 0, w: Math.round(it.getBoundingClientRect().width) };
  });
  ok(!!t, tag + ' live: phone-app tile renders');
  ok(t && t.bg === 'rgba(0, 0, 0, 0)' && t.bgImg === 'none' && t.shadow === 'none', tag + ' live: no glass tile behind the icon ' + JSON.stringify(t && { bg: t.bg, bgImg: t.bgImg, shadow: t.shadow }));
  ok(t && t.img && t.imgW >= t.w - 2, tag + ' live: the artwork fills the tile');
  await p.screenshot({ path: `/tmp/live-native-${lang}.png` });
  ok(errs.length === 0, tag + ' live: no page errors ' + JSON.stringify(errs.slice(0, 2)));
  await p.close(); await ctx.close();
}
console.log('FAILS', JSON.stringify(fails)); await b.close();
