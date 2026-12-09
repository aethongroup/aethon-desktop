import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader'] });
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const styles=[];
for (let run=0; run<3; run++) {
  const p = await b.newPage(); const e=[]; p.on('pageerror',x=>e.push(x.message)); p.on('requestfailed',r=>e.push('REQFAIL '+r.url()));
  await p.setViewport({width:390,height:800,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'domcontentloaded'});
  const shots=[];
  for (const ms of [250,600,1000,1500]) { await wait(ms - (shots.length? [250,600,1000,1500][shots.length-1]:0)); await p.screenshot({path:`/tmp/sp${run}-${ms}.png`}); }
  await wait(2200);
  const st = await p.evaluate(()=>({idx:localStorage.getItem('aethon_splash_i'), overlay:!![...document.body.children].find(c=>c.style.zIndex==='2147483000'), rootShown:!document.getElementById('root').hidden, icons:document.querySelectorAll('.app-icon').length}));
  console.log(run, JSON.stringify(st), JSON.stringify(e)); await p.close();
}
// tap skip
const p = await b.newPage(); await p.setViewport({width:390,height:800,isMobile:true,hasTouch:true}); await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'domcontentloaded'}); await wait(700); await p.touchscreen.tap(200,400); await wait(900);
console.log('after tap overlay', await p.evaluate(()=>!![...document.body.children].find(c=>c.style.zIndex==='2147483000')));
await b.close();
