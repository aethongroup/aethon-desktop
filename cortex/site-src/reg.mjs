import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const out = [];
async function run(name, { lang='en', theme='', scroll='vertical', effect='slide', w=384, h=853, mobile=true }, fn) {
  const page = await browser.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message));
  if (mobile) await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
  await page.evaluateOnNewDocument((lang,theme,scroll,effect) => { localStorage.setItem('omni.lang',lang); if(theme) localStorage.setItem('omni.theme',JSON.stringify(theme)); localStorage.setItem('omni.homeScroll',JSON.stringify(scroll)); localStorage.setItem('omni.pageEffect',JSON.stringify(effect)); }, lang, theme, scroll, effect);
  await page.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(3000);
  let r; try { r = await fn(page); } catch (e) { r = 'THROW ' + e.message; }
  out.push(name + ': ' + JSON.stringify(r) + ' errs=' + JSON.stringify(errs));
  await page.screenshot({ path: `/downloads/omniverse/reg-${name}.png` }); await page.close();
}
const tapApp = async (page, id) => { await page.evaluate(id => window.__omni.wm.openApp(id), id); await wait(700); return page.evaluate(() => document.querySelectorAll('.window').length); };
for (const lang of ['en','ar']) for (const theme of ['', 'frost']) for (const scroll of ['vertical','pages']) {
  await run(`${lang}-${theme||'dark'}-${scroll}`, { lang, theme, scroll, effect: 'cube' }, async page => {
    const r = {};
    r.icons = await page.evaluate(() => document.querySelectorAll('.home .app-icon').length);
    // type in search
    await page.tap('#hs-input'); await page.keyboard.type('note'); await wait(400);
    r.results = await page.evaluate(() => document.querySelectorAll('#hs-results > *').length);
    await page.evaluate(() => { const i=document.querySelector('#hs-input'); i.value=''; i.dispatchEvent(new Event('input')); });
    // tap a real icon
    const b = await page.$('.home .app-icon[data-app="calc"], .home .app-icon[data-app]'); await b.tap(); await wait(900);
    r.wins = await page.evaluate(() => document.querySelectorAll('.window').length);
    r.overflowX = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    return r;
  });
}
await run('desktop', { w:1366, h:768, mobile:false }, async page => ({ ui: await page.evaluate(()=>document.body.dataset.ui), icons: await page.evaluate(()=>document.querySelectorAll('.app-icon, .dk-app').length) }));
console.log(out.join('\n')); await browser.close();
