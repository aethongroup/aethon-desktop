import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu']});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
await p.goto('http://127.0.0.1:8899/?cb=sabout', {waitUntil: 'networkidle2'});
await p.evaluate(() => { localStorage.setItem('omni.lang','ar'); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); });
await p.reload({waitUntil: 'networkidle2'});
await wait(2300);
await p.addStyleTag({content: ':root{--sat:44px;--sab:34px;--sal:0px;--sar:0px}'});
await wait(300);
await p.evaluate(() => window.__omni.wm.openApp('about'));
await wait(1600);
const r = await p.evaluate(async () => {
  let sc = document.querySelector('.about-legal');
  while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight + 4 && ['auto','scroll'].includes(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
  const scroller = sc || document.scrollingElement;
  scroller.scrollTop = scroller.scrollHeight;
  await new Promise(r => setTimeout(r, 600));
  const links = document.querySelector('.about-legal').getBoundingClientRect();
  return {vh: window.innerHeight, sab: getComputedStyle(document.documentElement).getPropertyValue('--sab').trim(),
          linksTop: Math.round(links.top), linksBottom: Math.round(links.bottom),
          clearOfGestureBar: Math.round(window.innerHeight - links.bottom)};
});
console.log('ABOUT ' + JSON.stringify(r));
await p.screenshot({path: '/downloads/cortex-sa-about-bottom.png', clip: {x: 0, y: 844 - 260, width: 390, height: 260}});
await p.screenshot({path: '/downloads/cortex-sa-about-top.png', clip: {x: 0, y: 0, width: 390, height: 140}});
await b.close();
