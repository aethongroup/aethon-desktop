import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 900, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ja'); localStorage.removeItem('omni.intro'); });
await p.goto('http://127.0.0.1:8765/', { waitUntil: 'networkidle2' }); await wait(2500);
await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(3000);
const d = await p.evaluate(() => {
  const w=[...document.querySelectorAll('.window')].pop();
  const box=w.querySelector('.fav-edit');
  const row=box.querySelector('.fav-row');
  const cs=e=>{const s=getComputedStyle(e);return {d:s.display,w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height),fw:s.flex,ov:s.overflow};};
  return {
    boxW: Math.round(box.getBoundingClientRect().width), boxDisplay: getComputedStyle(box).display,
    rowHTML: row.outerHTML.slice(0,200),
    row: cs(row), kids: [...row.children].map(k=>({tag:k.tagName, cls:k.className, ...cs(k)})),
    name: row.querySelector('.fav-name') ? cs(row.querySelector('.fav-name')) : null
  };
});
console.log(JSON.stringify(d,null,1));
await b.close();
