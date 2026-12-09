import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu']});

async function shot(name, w, h, insets, opts = {}) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width: w, height: h, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
  await p.goto('http://127.0.0.1:8899/?cb=sa' + name, {waitUntil: 'networkidle2', timeout: 45000});
  await p.evaluate(() => {
    localStorage.setItem('omni.lang', 'en'); localStorage.setItem('aethon_splash_i', '0');
    localStorage.setItem('omni.welcome', '1'); sessionStorage.setItem('omni.unlocked', '1');
  });
  await p.reload({waitUntil: 'networkidle2'});
  await wait(2300);
  // The device feeds these through env(); the harness sets the same variables to a notched phone's
  // numbers so the layout can be judged in a picture.
  await p.addStyleTag({content: `:root{--sat:${insets.top}px;--sab:${insets.bottom}px;--sal:${insets.left}px;--sar:${insets.right}px}`});
  await wait(400);
  if (opts.openApp) {
    await p.evaluate(a => window.__omni.wm.openApp(a), opts.openApp);
    await wait(1400);
  }
  const m = await p.evaluate(() => {
    const vh = window.innerHeight, vw = window.innerWidth;
    const cs = n => { const e = document.querySelector(n); return e ? getComputedStyle(e) : null; };
    const scr = cs('#screen');
    const topbar = document.querySelector('#topbar');
    const dock = document.querySelector('.os-dock');
    const tb = topbar ? getComputedStyle(topbar) : null;
    // first painted child inside the screen (skip hidden)
    let firstY = null;
    const host = document.querySelector('#screen');
    if (host) for (const el of host.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) { firstY = Math.round(r.top); break; }
    }
    const dr = dock ? dock.getBoundingClientRect() : null;
    return {
      ui: document.body.dataset.ui, vw, vh,
      screenPad: scr ? [scr.paddingTop, scr.paddingRight, scr.paddingBottom, scr.paddingLeft] : null,
      topbar: tb ? {h: Math.round(topbar.getBoundingClientRect().height), padTop: tb.paddingTop, y: Math.round(topbar.getBoundingClientRect().top)} : null,
      firstContentY: firstY,
      dock: dr ? {top: Math.round(dr.top), bottom: Math.round(dr.bottom)} : null,
      dockClear: dr ? Math.round(vh - dr.bottom) : null
    };
  });
  console.log('SA ' + name + ' ' + JSON.stringify(m));
  await p.screenshot({path: `/downloads/cortex-sa-${name}-top.png`, clip: {x: 0, y: 0, width: w, height: Math.min(h, 150)}});
  await p.screenshot({path: `/downloads/cortex-sa-${name}-bottom.png`, clip: {x: 0, y: Math.max(0, h - 170), width: w, height: Math.min(h, 170)}});
  await p.close();
}

await shot('portrait-insets', 390, 844, {top: 44, bottom: 34, left: 0, right: 0});
await shot('portrait-flat', 390, 844, {top: 0, bottom: 0, left: 0, right: 0});
await shot('landscape-insets', 844, 390, {top: 0, bottom: 21, left: 44, right: 44});
await shot('about-insets', 390, 844, {top: 44, bottom: 34, left: 0, right: 0}, {openApp: 'about'});
await b.close();
