import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const langs = process.argv.slice(2);
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu']});
for (const lang of langs) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
  await p.goto('http://127.0.0.1:8899/?cb=legal' + lang, {waitUntil: 'networkidle2', timeout: 45000});
  await p.evaluate(l => {
    localStorage.setItem('omni.lang', l);
    localStorage.setItem('aethon_splash_i', '0');
    localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1');
  }, lang);
  await p.reload({waitUntil: 'networkidle2'});
  await wait(2300);
  await p.evaluate(() => window.__omni.wm.openApp('about'));
  await wait(1800);
  const info = await p.evaluate(() => {
    const row = document.querySelector('.about-legal');
    if (!row) return {found: false};
    row.scrollIntoView({block: 'center'});
    const links = [...row.querySelectorAll('a')].map(a => {
      const r = a.getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(a);
      const rects = [...range.getClientRects()].map(x => Math.round(x.y));
      return {text: a.textContent, href: a.href, target: a.target, rel: a.rel, w: Math.round(r.width), h: Math.round(r.height),
              oneLine: new Set(rects).size === 1, x: Math.round(r.x)};
    });
    return {found: true, dir: getComputedStyle(document.body).direction, links, rowW: Math.round(row.getBoundingClientRect().width),
            overflow: row.scrollWidth > row.clientWidth + 1};
  });
  console.log(lang.toUpperCase() + ' ' + JSON.stringify(info));
  const clip = await p.evaluate(() => {
    const row = document.querySelector('.about-legal');
    const lock = row.previousElementSibling;
    const a = (lock ? lock.getBoundingClientRect() : row.getBoundingClientRect());
    const r = row.getBoundingClientRect();
    const y = Math.min(a.y, r.y) - 10, bottom = Math.max(a.bottom, r.bottom) + 12;
    return {x: Math.max(0, r.x - 12), y: Math.max(0, y), width: Math.min(360, r.width + 24), height: bottom - y};
  });
  await p.screenshot({path: `/downloads/cortex-legal-${lang}-360.png`, clip});
  // click the privacy link and see where it goes
  const [popup] = await Promise.all([
    new Promise(res => p.once('popup', res)),
    p.evaluate(() => document.querySelector('.about-legal a').click())
  ]);
  if (popup) {
    await popup.waitForNavigation({waitUntil: 'domcontentloaded', timeout: 20000}).catch(() => {});
    console.log(lang.toUpperCase() + ' POPUP ' + popup.url() + ' | title: ' + (await popup.title().catch(() => '')));
    await popup.close();
  } else {
    console.log(lang.toUpperCase() + ' POPUP none (no new tab)');
  }
  await p.close();
}
await b.close();
