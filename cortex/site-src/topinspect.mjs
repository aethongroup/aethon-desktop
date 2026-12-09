import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ja'); localStorage.removeItem('omni.intro'); });
await p.goto('https://cortex-datum.pages.dev/?cb=topinspect', { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
await p.evaluate(() => window.__omni.wm.openApp('settings'));
await wait(1500);
await p.evaluate(() => { const el = document.querySelector('#st-perms'); el.scrollIntoView({ block: 'center' }); });
await wait(900);
const out = await p.evaluate(() => {
  const r = [];
  const add = (el, tag) => { if (!el) return; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    r.push({ tag, cls: el.className && el.className.toString().slice(0,40), text: (el.textContent||'').trim().slice(0,40), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), pos: cs.position, z: cs.zIndex, bg: cs.backgroundColor, bf: cs.backdropFilter }); };
  for (const [x,y] of [[30,30],[60,18],[80,20],[120,18]]) { const el = document.elementFromPoint(x,y); add(el, 'at'+x+','+y); }
  add(document.querySelector('#st-desk'), 'pill');
  const win = [...document.querySelectorAll('.window')].pop();
  add(win && win.querySelector('.titlebar'), 'titlebar');
  const sc = win && win.querySelector('.w-body');
  add(sc, 'w-body');
  return r;
});
console.log(JSON.stringify(out, null, 1));
await b.close();
