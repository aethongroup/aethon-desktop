import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const fails=[]; const ok=(c,m)=>{ if(!c) fails.push(m); };
async function mk(init, w=412, h=860, extra) {
  const page = await browser.newPage(); page.errs=[]; page.on('pageerror',e=>page.errs.push(e.message));
  await page.setUserAgent(UA); await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  if (extra) await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.evaluateOnNewDocument((init) => { for (const [k,v] of Object.entries(init)) localStorage.setItem('omni.'+k, typeof v==='string'&&k==='lang'?v:JSON.stringify(v)); const n = Array.from({ length: 70 }, (_, i) => 'App ' + i); window.OmniNative = { listApps: () => JSON.stringify(n.map((x,i) => ({ package: 'com.x.a' + i, label: x, system: false }))), getIcon: () => '', isLauncher: () => true, setImmersive: () => {} }; }, init);
  await page.goto('http://localhost:8765/?launcher=1', { waitUntil: 'networkidle2' }); await wait(2800); return page;
}
const swipe = async (page, x1, x2) => { await page.touchscreen.touchStart(x1, 450); for (let i=1;i<=12;i++){ await page.touchscreen.touchMove(x1+(x2-x1)*i/12, 450); await wait(16);} await page.touchscreen.touchEnd(); await wait(900); };
const rest = page => page.evaluate(() => { const t=document.querySelector('.pg-track'); const wr=t.parentElement.getBoundingClientRect(); const f=Math.round(Math.abs(t.scrollLeft)/t.clientWidth); const vis=[...t.children].map((p,i)=>{const c=p.firstChild; const r=c.getBoundingClientRect(); if (+getComputedStyle(c).opacity<0.05) return -1; const ow=Math.min(r.right,wr.right)-Math.max(r.left,wr.left); return ow>2?i:-1}).filter(i=>i>=0); return {f, vis, on:[...document.querySelectorAll('.pg-dots i')].findIndex(d=>d.classList.contains('on')), pill:document.querySelector('.pg-dots b')?.textContent}; });
const SEC=process.argv[2]; const FX=(process.argv[3]||'slide,cube,fade,zoom,cards,wave').split(',');
if (SEC==='fx') for (const lang of ['en','ar']) for (const fx of FX) {
  const page = await mk({ lang, homeScroll:'pages', pageEffect:fx });
  const rtl = lang==='ar'; const fwd = rtl ? [80,330] : [330,80], back = rtl ? [330,80] : [80,330];
  let r0 = await rest(page); await swipe(page, ...fwd); let r1 = await rest(page); await swipe(page, ...fwd); let r2 = await rest(page); await swipe(page, ...back); let r3 = await rest(page);
  const tag=`${lang}/${fx}`;
  const V=(r)=>r.vis;ok(r0.f===0, tag+' start leak '+JSON.stringify(r0));
  ok(r1.f===1 && r1.vis.join()==='1', tag+' p1 leak '+JSON.stringify(r1));
  ok(r2.f===2 && r2.vis.join()==='2', tag+' p2 leak '+JSON.stringify(r2));
  ok(r3.f===1 && r3.vis.join()==='1', tag+' back leak '+JSON.stringify(r3));
  ok(r1.pill ? r1.pill.startsWith('2') : r1.on===1, tag+' dots '+JSON.stringify(r1));
  ok(page.errs.length===0, tag+' errs '+page.errs);
  await page.close();
}
if (SEC==='misc') for (const lang of (process.env.L||'en,ar').split(',')) for (const pw of ['same','perpage','custom','auto']) {
  const page = await mk({ lang, homeScroll:'pages', pageWall:pw, pageWallSec:5 });
  await swipe(page, ...(lang==='ar'?[80,330]:[330,80]));
  const bg1 = await page.evaluate(()=>document.getElementById('wp')?.style.background||'');
  await wait(1200);
  ok(page.errs.length===0, `wall ${lang}/${pw} errs ${page.errs}`);
  await page.close();
}
if (SEC==='misc') for (const [cols,rows,sz] of [[3,'auto','l'],[6,'auto','s'],[4,8,'m'],[5,4,'m']]) {
  const page = await mk({ lang:'ar', homeScroll:'pages', pgCols:cols, pgRows:rows, pgSize:sz });
  const info = await page.evaluate(()=>{const g=document.querySelector('.pg-page:nth-child(2) .os-grid'); const gr=g.getBoundingClientRect(), wr=document.querySelector('.pg-wrap').getBoundingClientRect(); return {cols:getComputedStyle(g).gridTemplateColumns.split(' ').length, rows:getComputedStyle(g).gridTemplateRows.split(' ').length, fits: gr.bottom<=wr.bottom+1, n:g.children.length}});
  ok(info.cols===cols && info.fits && (rows==='auto'||info.rows===rows), `grid ${cols}/${rows}/${sz} ${JSON.stringify(info)}`);
  ok(page.errs.length===0, `grid errs ${page.errs}`);
  console.log('grid', cols, rows, sz, JSON.stringify(info));
  await page.close();
}
if (SEC==='misc') for (const lang of ['en','ar']) for (const theme of ['glass','frost']) {
  const page = await mk({ lang, theme, homeScroll:'pages' });
  await page.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(900);
  for (const s of ['[data-pgz="l"]','[data-pgc="3"]','[data-pgr="6"]','[data-pe="cube"]','[data-pw="auto"]','[data-hsc="vertical"]','[data-hsc="pages"]']) { const e = await page.$(s); ok(!!e, `settings ${lang}/${theme} missing ${s}`); if (e) { await page.evaluate(s=>document.querySelector(s).click(), s); await wait(500);} }
  ok(page.errs.length===0, `settings errs ${lang}/${theme} ${page.errs}`);
  await page.screenshot({path:`/downloads/omniverse/full-set-${lang}-${theme}.png`});
  await page.close();
}
if (SEC==='misc') {
  const page = await browser.newPage(); await page.setUserAgent(UA); await page.setViewport({ width: 412, height: 860, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.evaluateOnNewDocument(()=>{ window.__tf=[]; const iv=setInterval(()=>{const e=document.querySelector('#boot .s3d'); if(e) window.__tf.push(getComputedStyle(e).transform); },50); setTimeout(()=>clearInterval(iv),1500); });
  await page.goto('http://localhost:8765/', { waitUntil: 'domcontentloaded' }); await wait(1800);
  const tf = await page.evaluate(()=>[...new Set(window.__tf)].length);
  ok(tf>8, 'splash reduced motion distinct transforms '+tf); console.log('splash distinct transforms', tf); await page.close();
}
console.log('FAILS', JSON.stringify(fails,null,1)); await browser.close();
