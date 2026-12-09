import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); await p.setViewport({width:360,height:780,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const e=[]; p.on('pageerror',x=>e.push(x.message));
const t0=Date.now(); p.goto('http://localhost:8765/');
let i=0; for (const ms of [120,350,650,1000,1400,1700]) { await new Promise(r=>setTimeout(r,Math.max(0,ms-(Date.now()-t0)))); await p.screenshot({path:`/downloads/omniverse/sp-${i++}.png`}); }
await new Promise(r=>setTimeout(r,1500));
console.log('boot gone', await p.evaluate(()=>!document.getElementById('boot')), e);
await b.close();
